import os
import re
import io
import sys
import json
import time
import queue
import ctypes
import ctypes.wintypes as wintypes
import socket
import shutil
import base64
import asyncio
import zipfile
import threading
import http.server
import socketserver
import psutil
import webview

PORT = 8998
ROOT_DIR = os.path.dirname(os.path.abspath(__file__))
DIRECTORY = os.path.join(ROOT_DIR, "src")
VOICES_DIR = os.path.join(DIRECTORY, "sounds", "voices")
IMPORTED_DIR = os.path.join(DIRECTORY, "sounds", "imported")
MANIFEST_PATH = os.path.join(IMPORTED_DIR, "manifest.json")
ICON_PATH = os.path.join(ROOT_DIR, "src-tauri", "icons", "icon.ico")

ALLOWED_AUDIO_EXTS = (".ogg", ".wav", ".mp3", ".flac", ".m4a")
MAX_IMPORT_BYTES = 50 * 1024 * 1024  # 50 MB limit

os.makedirs(VOICES_DIR, exist_ok=True)
os.makedirs(IMPORTED_DIR, exist_ok=True)


# ============================================================================
# Thread-Safe SSE Event Broker for Real-Time OS Hook & App Monitor Delivery
# ============================================================================
class EventBroker:
    def __init__(self):
        self._lock = threading.Lock()
        self._subscribers = []

    def subscribe(self) -> queue.Queue:
        q = queue.Queue(maxsize=256)
        with self._lock:
            self._subscribers.append(q)
        return q

    def unsubscribe(self, q: queue.Queue):
        with self._lock:
            if q in self._subscribers:
                self._subscribers.remove(q)

    def broadcast(self, event_name: str, payload: dict):
        with self._lock:
            subs = list(self._subscribers)
        for q in subs:
            try:
                q.put_nowait((event_name, payload))
            except queue.Full:
                pass


EVENT_BROKER = EventBroker()
APP_STATE = {
    "window": None,
    "minimize_to_tray": True,
    "force_quit": False,
    "active_app": {"processName": "", "isFullscreen": False},
    "hook_active": False,
}


# ============================================================================
# Pack Management & Mechvibes ZIP Importer Helpers
# ============================================================================
def slugify(value: str) -> str:
    """Sanitize a pack name into a safe filesystem directory slug."""
    cleaned = re.sub(r"[^a-zA-Z0-9_-]+", "_", value.strip().lower()).strip("_")
    return cleaned[:48] or f"pack_{int(time.time())}"


def scan_imported_packs() -> list:
    """Scan imported soundpacks directory, update manifest.json, and return pack list."""
    packs = []
    if not os.path.isdir(IMPORTED_DIR):
        return packs

    for entry in sorted(os.listdir(IMPORTED_DIR)):
        pack_dir = os.path.join(IMPORTED_DIR, entry)
        config_path = os.path.join(pack_dir, "config.json")
        if not os.path.isdir(pack_dir) or not os.path.isfile(config_path):
            continue
        try:
            with open(config_path, "r", encoding="utf-8") as f:
                cfg = json.load(f)
            packs.append({
                "id": f"imported:{entry}",
                "slug": entry,
                "name": cfg.get("name") or entry,
                "key_define_type": cfg.get("key_define_type", "single"),
                "sound": cfg.get("sound", ""),
                "defines": cfg.get("defines", {}),
                "baseUrl": f"sounds/imported/{entry}",
            })
        except Exception as exc:
            print(f"Skipping invalid pack {entry}: {exc}")

    try:
        with open(MANIFEST_PATH, "w", encoding="utf-8") as f:
            json.dump({"packs": packs}, f, indent=2)
    except Exception as exc:
        print(f"Failed writing manifest.json: {exc}")

    return packs


def extract_mechvibes_zip(zip_bytes: bytes, fallback_name: str) -> dict:
    """Validate and safely extract a Mechvibes .zip soundpack into IMPORTED_DIR."""
    if len(zip_bytes) > MAX_IMPORT_BYTES:
        raise ValueError("ZIP file exceeds 50 MB limit.")

    with zipfile.ZipFile(io.BytesIO(zip_bytes), "r") as zf:
        members = [m for m in zf.infolist() if not m.is_dir() and "__MACOSX" not in m.filename]
        config_member = None
        for m in members:
            norm = m.filename.replace("\\", "/")
            if norm.endswith("/config.json") or norm == "config.json":
                config_member = m
                break

        if not config_member:
            raise ValueError("Missing config.json inside the ZIP. Please upload a valid Mechvibes soundpack.")

        raw_cfg = zf.read(config_member).decode("utf-8")
        cfg = json.loads(raw_cfg)
        if not isinstance(cfg.get("defines"), dict):
            raise ValueError("Invalid Mechvibes config.json: missing 'defines' mapping.")

        cfg_norm = config_member.filename.replace("\\", "/")
        prefix = cfg_norm[:-len("config.json")]

        pack_name = cfg.get("name") or os.path.splitext(fallback_name)[0]
        slug = slugify(pack_name)
        target_dir = os.path.join(IMPORTED_DIR, slug)

        real_base = os.path.realpath(IMPORTED_DIR)
        real_target = os.path.realpath(target_dir)
        if not real_target.startswith(real_base + os.sep):
            raise ValueError("Invalid pack directory name.")

        if os.path.exists(target_dir):
            shutil.rmtree(target_dir)
        os.makedirs(target_dir, exist_ok=True)

        extracted_files = 0
        for m in members:
            norm = m.filename.replace("\\", "/")
            if prefix and not norm.startswith(prefix):
                continue
            rel = norm[len(prefix):].lstrip("/")
            if not rel or ".." in rel.split("/"):
                continue

            lower = rel.lower()
            if lower != "config.json" and not lower.endswith(ALLOWED_AUDIO_EXTS):
                continue

            dest_path = os.path.realpath(os.path.join(target_dir, rel))
            if not dest_path.startswith(real_target + os.sep):
                continue

            os.makedirs(os.path.dirname(dest_path), exist_ok=True)
            with zf.open(m, "r") as src_f, open(dest_path, "wb") as dst_f:
                shutil.copyfileobj(src_f, dst_f)
            extracted_files += 1

        if extracted_files < 2:
            shutil.rmtree(target_dir, ignore_errors=True)
            raise ValueError("Soundpack ZIP did not contain valid audio files alongside config.json.")

    packs = scan_imported_packs()
    for p in packs:
        if p["slug"] == slug:
            return p
    raise ValueError("Pack extracted but failed manifest validation.")


scan_imported_packs()


# ============================================================================
# Windows Global Keyboard Hook, Active App Monitor & Native System Tray
# ============================================================================
VK_SPECIAL_MAP = {
    0x08: ("Backspace", "Backspace"),
    0x09: ("Tab", "Tab"),
    0x1B: ("Escape", "Escape"),
    0x20: ("Space", " "),
    0x14: ("CapsLock", "CapsLock"),
    0x10: ("ShiftLeft", "Shift"),
    0xA0: ("ShiftLeft", "Shift"),
    0xA1: ("ShiftRight", "Shift"),
    0x11: ("ControlLeft", "Control"),
    0xA2: ("ControlLeft", "Control"),
    0xA3: ("ControlRight", "Control"),
    0x12: ("AltLeft", "Alt"),
    0xA4: ("AltLeft", "Alt"),
    0xA5: ("AltRight", "Alt"),
    0x5B: ("MetaLeft", "Meta"),
    0x5C: ("MetaRight", "Meta"),
    0xBA: ("Semicolon", ";"),
    0xBB: ("Equal", "="),
    0xBC: ("Comma", ","),
    0xBD: ("Minus", "-"),
    0xBE: ("Period", "."),
    0xBF: ("Slash", "/"),
    0xC0: ("Backquote", "`"),
    0xDB: ("BracketLeft", "["),
    0xDC: ("Backslash", "\\"),
    0xDD: ("BracketRight", "]"),
    0xDE: ("Quote", "'"),
    0x25: ("ArrowLeft", "ArrowLeft"),
    0x26: ("ArrowUp", "ArrowUp"),
    0x27: ("ArrowRight", "ArrowRight"),
    0x28: ("ArrowDown", "ArrowDown"),
}


def map_vk_to_code(vk: int, flags: int):
    if 0x41 <= vk <= 0x5A:
        ch = chr(vk)
        return (f"Key{ch}", ch.lower())
    if 0x30 <= vk <= 0x39:
        ch = chr(vk)
        return (f"Digit{ch}", ch)
    if 0x70 <= vk <= 0x7B:
        f_num = vk - 0x6F
        return (f"F{f_num}", f"F{f_num}")
    if vk == 0x0D:
        return ("NumpadEnter" if (flags & 0x01) else "Enter", "Enter")
    return VK_SPECIAL_MAP.get(vk)


class KBDLLHOOKSTRUCT(ctypes.Structure):
    _fields_ = [
        ("vkCode", wintypes.DWORD),
        ("scanCode", wintypes.DWORD),
        ("flags", wintypes.DWORD),
        ("time", wintypes.DWORD),
        ("dwExtraInfo", ctypes.c_size_t),
    ]


class MONITORINFO(ctypes.Structure):
    _fields_ = [
        ("cbSize", wintypes.DWORD),
        ("rcMonitor", wintypes.RECT),
        ("rcWork", wintypes.RECT),
        ("dwFlags", wintypes.DWORD),
    ]


def query_foreground_app_info() -> dict:
    """Return active foreground process executable name and whether it covers full monitor."""
    if sys.platform != "win32":
        return {"processName": "", "isFullscreen": False}

    user32 = ctypes.windll.user32
    hwnd = user32.GetForegroundWindow()
    if not hwnd:
        return {"processName": "", "isFullscreen": False}

    pid = wintypes.DWORD(0)
    user32.GetWindowThreadProcessId(hwnd, ctypes.byref(pid))
    proc_name = ""
    if pid.value:
        try:
            proc_name = psutil.Process(pid.value).name()
        except Exception:
            proc_name = ""

    is_fullscreen = False
    lower = proc_name.lower()
    ignored = {"", "explorer.exe", "shellexperiencehost.exe", "searchhost.exe", "python.exe", "pythonw.exe"}
    if lower not in ignored:
        win_rect = wintypes.RECT()
        if user32.GetWindowRect(hwnd, ctypes.byref(win_rect)):
            hmon = user32.MonitorFromWindow(hwnd, 2)  # MONITOR_DEFAULTTONEAREST
            if hmon:
                mi = MONITORINFO()
                mi.cbSize = ctypes.sizeof(MONITORINFO)
                if user32.GetMonitorInfoW(hmon, ctypes.byref(mi)):
                    w = win_rect.right - win_rect.left
                    h = win_rect.bottom - win_rect.top
                    mw = mi.rcMonitor.right - mi.rcMonitor.left
                    mh = mi.rcMonitor.bottom - mi.rcMonitor.top
                    if w >= mw and h >= mh and mw > 0 and mh > 0:
                        is_fullscreen = True

    return {"processName": proc_name, "isFullscreen": is_fullscreen}


_HOOK_PROC_REF = None
_TRAY_WNDPROC_REF = None


def start_keyboard_hook_thread():
    """Install low-level Windows keyboard hook (WH_KEYBOARD_LL) for global sound & Ctrl+Shift+M."""
    if sys.platform != "win32":
        return

    global _HOOK_PROC_REF
    user32 = ctypes.windll.user32
    HOOKPROC = ctypes.WINFUNCTYPE(ctypes.c_ssize_t, ctypes.c_int, ctypes.c_size_t, ctypes.c_ssize_t)
    user32.SetWindowsHookExW.argtypes = [ctypes.c_int, HOOKPROC, ctypes.c_void_p, wintypes.DWORD]
    user32.SetWindowsHookExW.restype = ctypes.c_void_p
    user32.CallNextHookEx.argtypes = [ctypes.c_void_p, ctypes.c_int, ctypes.c_size_t, ctypes.c_ssize_t]
    user32.CallNextHookEx.restype = ctypes.c_ssize_t
    user32.GetAsyncKeyState.argtypes = [ctypes.c_int]
    user32.GetAsyncKeyState.restype = ctypes.c_short

    hotkey_held = [False]

    def hook_callback(nCode, wParam, lParam):
        if nCode >= 0 and lParam:
            kb = ctypes.cast(lParam, ctypes.POINTER(KBDLLHOOKSTRUCT)).contents
            is_down = wParam in (0x0100, 0x0104)  # WM_KEYDOWN / WM_SYSKEYDOWN
            is_up = wParam in (0x0101, 0x0105)    # WM_KEYUP / WM_SYSKEYUP

            # Global Hotkey: Ctrl + Shift + M -> Toggle Mute
            if kb.vkCode == 0x4D:
                if is_down:
                    ctrl = (user32.GetAsyncKeyState(0x11) & 0x8000) != 0
                    shift = (user32.GetAsyncKeyState(0x10) & 0x8000) != 0
                    if ctrl and shift and not hotkey_held[0]:
                        hotkey_held[0] = True
                        EVENT_BROKER.broadcast("global-toggle-mute", {})
                elif is_up:
                    hotkey_held[0] = False

            mapped = map_vk_to_code(kb.vkCode, kb.flags)
            if mapped:
                code_str, key_str = mapped
                if is_down:
                    EVENT_BROKER.broadcast("os-key-down", {"code": code_str, "key": key_str})
                elif is_up:
                    EVENT_BROKER.broadcast("os-key-up", {"code": code_str, "key": key_str})

        return user32.CallNextHookEx(None, nCode, wParam, lParam)

    _HOOK_PROC_REF = HOOKPROC(hook_callback)

    def runner():
        hhook = user32.SetWindowsHookExW(13, _HOOK_PROC_REF, None, 0)
        if not hhook:
            print("Warning: Failed to install WH_KEYBOARD_LL hook.")
            return
        APP_STATE["hook_active"] = True
        msg = wintypes.MSG()
        while user32.GetMessageW(ctypes.byref(msg), None, 0, 0) > 0:
            user32.TranslateMessage(ctypes.byref(msg))
            user32.DispatchMessageW(ctypes.byref(msg))

    threading.Thread(target=runner, daemon=True).start()


def start_app_monitor_thread():
    """Poll active foreground app and fullscreen state every 750ms."""
    def monitor():
        last = {"processName": "", "isFullscreen": False}
        while True:
            cur = query_foreground_app_info()
            if cur != last:
                last = cur
                APP_STATE["active_app"] = cur
                EVENT_BROKER.broadcast("active-app-changed", cur)
            time.sleep(0.75)

    threading.Thread(target=monitor, daemon=True).start()


def show_main_window():
    win = APP_STATE.get("window")
    if win is not None:
        try:
            win.show()
            win.restore()
        except Exception:
            pass


def hide_main_window():
    win = APP_STATE.get("window")
    if win is not None:
        try:
            win.hide()
        except Exception:
            pass


def set_mini_mode_window(enabled: bool):
    win = APP_STATE.get("window")
    if win is not None:
        try:
            if enabled:
                win.resize(460, 148)
                win.on_top = True
            else:
                win.on_top = False
                win.resize(1140, 820)
        except Exception:
            pass


def start_system_tray_thread():
    """Create a native Windows taskbar System Tray icon & menu using pure ctypes."""
    if sys.platform != "win32":
        return

    global _TRAY_WNDPROC_REF
    user32 = ctypes.windll.user32
    shell32 = ctypes.windll.shell32
    kernel32 = ctypes.windll.kernel32

    WM_USER = 0x0400
    WM_TRAY = WM_USER + 20
    WM_COMMAND = 0x0111
    WM_RBUTTONUP = 0x0205
    WM_LBUTTONUP = 0x0202
    WM_LBUTTONDBLCLK = 0x0203
    NIM_ADD = 0x00000000
    NIM_DELETE = 0x00000002
    NIF_MESSAGE = 0x00000001
    NIF_ICON = 0x00000002
    NIF_TIP = 0x00000004
    TPM_RIGHTBUTTON = 0x0002
    TPM_RETURNCMD = 0x0100
    MF_STRING = 0x0000

    ID_SHOW = 1001
    ID_MUTE = 1002
    ID_QUIT = 1003
    ID_MINI = 1004

    WNDPROC = ctypes.WINFUNCTYPE(ctypes.c_ssize_t, wintypes.HWND, wintypes.UINT, ctypes.c_size_t, ctypes.c_ssize_t)

    class WNDCLASSEXW(ctypes.Structure):
        _fields_ = [
            ("cbSize", wintypes.UINT),
            ("style", wintypes.UINT),
            ("lpfnWndProc", WNDPROC),
            ("cbClsExtra", ctypes.c_int),
            ("cbWndExtra", ctypes.c_int),
            ("hInstance", wintypes.HINSTANCE),
            ("hIcon", wintypes.HICON),
            ("hCursor", wintypes.HANDLE),
            ("hbrBackground", wintypes.HBRUSH),
            ("lpszMenuName", wintypes.LPCWSTR),
            ("lpszClassName", wintypes.LPCWSTR),
            ("hIconSm", wintypes.HICON),
        ]

    class NOTIFYICONDATAW(ctypes.Structure):
        _fields_ = [
            ("cbSize", wintypes.DWORD),
            ("hWnd", wintypes.HWND),
            ("uID", wintypes.UINT),
            ("uFlags", wintypes.UINT),
            ("uCallbackMessage", wintypes.UINT),
            ("hIcon", wintypes.HICON),
            ("szTip", ctypes.c_wchar * 128),
        ]

    user32.DefWindowProcW.argtypes = [wintypes.HWND, wintypes.UINT, ctypes.c_size_t, ctypes.c_ssize_t]
    user32.DefWindowProcW.restype = ctypes.c_ssize_t

    nid_holder = [None]

    def wnd_proc(hwnd, msg, wparam, lparam):
        if msg == WM_TRAY:
            if lparam in (WM_LBUTTONUP, WM_LBUTTONDBLCLK):
                show_main_window()
            elif lparam == WM_RBUTTONUP:
                hmenu = user32.CreatePopupMenu()
                user32.AppendMenuW(hmenu, MF_STRING, ID_SHOW, "Show KeyVibes")
                user32.AppendMenuW(hmenu, MF_STRING, ID_MINI, "Toggle Mini Key-Cast HUD")
                user32.AppendMenuW(hmenu, MF_STRING, ID_MUTE, "Toggle Mute (Ctrl+Shift+M)")
                user32.AppendMenuW(hmenu, MF_STRING, ID_QUIT, "Quit KeyVibes")
                pt = wintypes.POINT()
                user32.GetCursorPos(ctypes.byref(pt))
                user32.SetForegroundWindow(hwnd)
                cmd = user32.TrackPopupMenu(hmenu, TPM_RIGHTBUTTON | TPM_RETURNCMD, pt.x, pt.y, 0, hwnd, None)
                user32.DestroyMenu(hmenu)
                if cmd == ID_SHOW:
                    show_main_window()
                elif cmd == ID_MINI:
                    EVENT_BROKER.broadcast("toggle-mini-mode", {})
                elif cmd == ID_MUTE:
                    EVENT_BROKER.broadcast("global-toggle-mute", {})
                elif cmd == ID_QUIT:
                    APP_STATE["force_quit"] = True
                    if nid_holder[0] is not None:
                        shell32.Shell_NotifyIconW(NIM_DELETE, ctypes.byref(nid_holder[0]))
                    win = APP_STATE.get("window")
                    if win is not None:
                        try:
                            win.destroy()
                        except Exception:
                            pass
                    os._exit(0)
            return 0
        return user32.DefWindowProcW(hwnd, msg, wparam, lparam)

    _TRAY_WNDPROC_REF = WNDPROC(wnd_proc)

    def tray_runner():
        hinst = kernel32.GetModuleHandleW(None)
        cls_name = "KeyVibesTrayWindow"
        wc = WNDCLASSEXW()
        wc.cbSize = ctypes.sizeof(WNDCLASSEXW)
        wc.lpfnWndProc = _TRAY_WNDPROC_REF
        wc.hInstance = hinst
        wc.lpszClassName = cls_name
        user32.RegisterClassExW(ctypes.byref(wc))

        hwnd = user32.CreateWindowExW(0, cls_name, "KeyVibesTray", 0, 0, 0, 0, 0, None, None, hinst, None)
        if not hwnd:
            return

        hicon = 0
        if os.path.isfile(ICON_PATH):
            hicon = user32.LoadImageW(None, ICON_PATH, 1, 0, 0, 0x00000010 | 0x00000040)
        if not hicon:
            hicon = user32.LoadIconW(None, ctypes.c_void_p(32512))  # IDI_APPLICATION

        nid = NOTIFYICONDATAW()
        nid.cbSize = ctypes.sizeof(NOTIFYICONDATAW)
        nid.hWnd = hwnd
        nid.uID = 1
        nid.uFlags = NIF_MESSAGE | NIF_ICON | NIF_TIP
        nid.uCallbackMessage = WM_TRAY
        nid.hIcon = hicon
        nid.szTip = "KeyVibes - Keyboard Sound Engine"
        nid_holder[0] = nid
        shell32.Shell_NotifyIconW(NIM_ADD, ctypes.byref(nid))

        msg = wintypes.MSG()
        while user32.GetMessageW(ctypes.byref(msg), None, 0, 0) > 0:
            user32.TranslateMessage(ctypes.byref(msg))
            user32.DispatchMessageW(ctypes.byref(msg))

    threading.Thread(target=tray_runner, daemon=True).start()


# ============================================================================
# HTTP Server + SSE Event Stream + API Endpoints
# ============================================================================
class CustomHandler(http.server.SimpleHTTPRequestHandler):
    extensions_map = {
        **http.server.SimpleHTTPRequestHandler.extensions_map,
        ".ogg": "audio/ogg",
        ".mp3": "audio/mpeg",
        ".wav": "audio/wav",
        ".flac": "audio/flac",
        ".m4a": "audio/mp4",
    }

    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=DIRECTORY, **kwargs)

    def log_message(self, format, *args):
        pass  # Suppress noisy HTTP logs

    def send_json(self, status_code: int, payload: dict):
        body = json.dumps(payload).encode("utf-8")
        self.send_response(status_code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def read_json_body(self) -> dict:
        content_length = int(self.headers.get("Content-Length", 0))
        raw = self.rfile.read(content_length)
        return json.loads(raw.decode("utf-8"))

    def do_OPTIONS(self):
        self.send_response(200)
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
        self.end_headers()

    def do_GET(self):
        if self.path == "/api/packs":
            packs = scan_imported_packs()
            self.send_json(200, {"status": "ok", "packs": packs})
            return

        if self.path == "/api/active-app":
            self.send_json(200, {
                "status": "ok",
                "activeApp": APP_STATE["active_app"],
                "globalHook": APP_STATE["hook_active"],
            })
            return

        if self.path == "/api/events":
            self._handle_sse()
            return

        super().do_GET()

    def _handle_sse(self):
        try:
            self.connection.setsockopt(socket.IPPROTO_TCP, socket.TCP_NODELAY, 1)
        except Exception:
            pass

        self.send_response(200)
        self.send_header("Content-Type", "text/event-stream")
        self.send_header("Cache-Control", "no-cache")
        self.send_header("Connection", "keep-alive")
        self.send_header("Access-Control-Allow-Origin", "*")
        self.end_headers()

        q = EVENT_BROKER.subscribe()
        try:
            init_msg = f"event: connected\ndata: {json.dumps({'globalHook': APP_STATE['hook_active']})}\n\n"
            self.wfile.write(init_msg.encode("utf-8"))
            self.wfile.flush()

            while True:
                try:
                    event_name, payload = q.get(timeout=15)
                    msg = f"event: {event_name}\ndata: {json.dumps(payload)}\n\n"
                    self.wfile.write(msg.encode("utf-8"))
                    self.wfile.flush()
                except queue.Empty:
                    self.wfile.write(b": keepalive\n\n")
                    self.wfile.flush()
        except Exception:
            pass
        finally:
            EVENT_BROKER.unsubscribe(q)

    def do_POST(self):
        if self.path == "/api/tts":
            self._handle_tts()
            return
        if self.path == "/api/import-pack":
            self._handle_import_pack()
            return
        if self.path == "/api/delete-pack":
            self._handle_delete_pack()
            return
        if self.path == "/api/window/hide":
            hide_main_window()
            self.send_json(200, {"status": "ok"})
            return
        if self.path == "/api/window/tray-setting":
            try:
                data = self.read_json_body()
                APP_STATE["minimize_to_tray"] = bool(data.get("minimizeToTray", True))
                self.send_json(200, {"status": "ok"})
            except Exception as e:
                self.send_json(400, {"status": "error", "message": str(e)})
            return
        if self.path == "/api/window/mini-mode":
            try:
                data = self.read_json_body()
                set_mini_mode_window(bool(data.get("enabled", False)))
                self.send_json(200, {"status": "ok"})
            except Exception as e:
                self.send_json(400, {"status": "error", "message": str(e)})
            return

        self.send_response(404)
        self.end_headers()

    def _handle_tts(self):
        try:
            import edge_tts
            req_data = self.read_json_body()
            text = req_data.get("text", "Click!").strip() or "Key!"
            voice = req_data.get("voice", "en-US-GuyNeural")

            clean_name = "".join(c for c in text if c.isalnum())[:12]
            filename = f"tts_{int(time.time()*1000)}_{clean_name}.mp3"
            out_path = os.path.join(VOICES_DIR, filename)

            async def gen_voice():
                communicate = edge_tts.Communicate(text, voice)
                await communicate.save(out_path)

            asyncio.run(gen_voice())

            self.send_json(200, {
                "status": "ok",
                "url": f"sounds/voices/{filename}",
                "name": f'"{text}" ({voice.split("-")[2].replace("Neural", "")})'
            })
        except Exception as e:
            self.send_json(500, {"status": "error", "message": str(e)})

    def _handle_import_pack(self):
        try:
            req_data = self.read_json_body()
            filename = req_data.get("filename", "custom_pack.zip")
            data_b64 = req_data.get("data_base64", "")
            if not data_b64:
                raise ValueError("No ZIP data provided.")

            zip_bytes = base64.b64decode(data_b64)
            pack = extract_mechvibes_zip(zip_bytes, filename)
            self.send_json(200, {"status": "ok", "pack": pack})
        except Exception as e:
            self.send_json(400, {"status": "error", "message": str(e)})

    def _handle_delete_pack(self):
        try:
            req_data = self.read_json_body()
            slug = req_data.get("slug", "")
            if not slug or not re.match(r"^[a-zA-Z0-9_-]+$", slug):
                raise ValueError("Invalid pack slug.")

            target_dir = os.path.realpath(os.path.join(IMPORTED_DIR, slug))
            real_base = os.path.realpath(IMPORTED_DIR)
            if target_dir.startswith(real_base + os.sep) and os.path.isdir(target_dir):
                shutil.rmtree(target_dir)

            packs = scan_imported_packs()
            self.send_json(200, {"status": "ok", "packs": packs})
        except Exception as e:
            self.send_json(400, {"status": "error", "message": str(e)})


class ThreadingHTTPServer(socketserver.ThreadingMixIn, socketserver.TCPServer):
    daemon_threads = True
    allow_reuse_address = True


def start_server():
    with ThreadingHTTPServer(("127.0.0.1", PORT), CustomHandler) as httpd:
        print(f"KeyVibes Server active on http://127.0.0.1:{PORT}")
        httpd.serve_forever()


if __name__ == "__main__":
    start_keyboard_hook_thread()
    start_app_monitor_thread()
    start_system_tray_thread()

    t = threading.Thread(target=start_server, daemon=True)
    t.start()

    window = webview.create_window(
        title="KeyVibes - Metallic & Voice Keyboard",
        url=f"http://127.0.0.1:{PORT}/index.html",
        width=1140,
        height=850,
        resizable=True,
        min_size=(900, 650)
    )
    APP_STATE["window"] = window

    def on_closing():
        if APP_STATE["minimize_to_tray"] and not APP_STATE["force_quit"]:
            window.hide()
            return False  # Cancel close; keep running in tray
        return True

    window.events.closing += on_closing
    webview.start()
