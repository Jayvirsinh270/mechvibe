use serde::Serialize;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{mpsc, Mutex, OnceLock};
use std::thread;
use std::time::Duration;
use tauri::{
    menu::{Menu, MenuItem},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    AppHandle, Emitter, LogicalSize, Manager, Size, WindowEvent,
};

#[cfg(target_os = "windows")]
use windows_sys::Win32::{
    Foundation::{CloseHandle, HWND, LPARAM, LRESULT, RECT, WPARAM},
    Graphics::Gdi::{GetMonitorInfoW, MonitorFromWindow, MONITORINFO, MONITOR_DEFAULTTONEAREST},
    System::Threading::{OpenProcess, QueryFullProcessImageNameW, PROCESS_QUERY_LIMITED_INFORMATION},
    UI::Input::KeyboardAndMouse::GetAsyncKeyState,
    UI::WindowsAndMessaging::{
        CallNextHookEx, DispatchMessageW, GetForegroundWindow, GetMessageW, GetWindowRect,
        GetWindowThreadProcessId, SetWindowsHookExW, TranslateMessage, KBDLLHOOKSTRUCT,
        LLKHF_EXTENDED, MSG, WH_KEYBOARD_LL, WM_KEYDOWN, WM_KEYUP, WM_SYSKEYDOWN, WM_SYSKEYUP,
    },
};

static MINIMIZE_TO_TRAY: AtomicBool = AtomicBool::new(true);
static HOTKEY_M_HELD: AtomicBool = AtomicBool::new(false);

#[derive(Clone, Serialize)]
struct KeyEventPayload {
    code: String,
    key: String,
}

#[derive(Clone, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
struct ActiveAppPayload {
    process_name: String,
    is_fullscreen: bool,
}

enum HookMsg {
    KeyDown(KeyEventPayload),
    KeyUp(KeyEventPayload),
    ToggleMute,
}

static HOOK_SENDER: OnceLock<mpsc::Sender<HookMsg>> = OnceLock::new();
static CURRENT_ACTIVE_APP: OnceLock<Mutex<ActiveAppPayload>> = OnceLock::new();

#[tauri::command]
fn hide_to_tray(window: tauri::Window) {
    let _ = window.hide();
}

#[tauri::command]
fn set_minimize_to_tray(enabled: bool) {
    MINIMIZE_TO_TRAY.store(enabled, Ordering::Relaxed);
}

#[tauri::command]
fn set_mini_mode(window: tauri::Window, enabled: bool) {
    if enabled {
        let _ = window.set_always_on_top(true);
        let _ = window.set_size(Size::Logical(LogicalSize::new(460.0, 148.0)));
    } else {
        let _ = window.set_always_on_top(false);
        let _ = window.set_size(Size::Logical(LogicalSize::new(1140.0, 820.0)));
    }
}

#[tauri::command]
fn is_global_hook_active() -> bool {
    cfg!(target_os = "windows")
}

#[tauri::command]
fn get_active_app() -> ActiveAppPayload {
    CURRENT_ACTIVE_APP
        .get_or_init(|| {
            Mutex::new(ActiveAppPayload {
                process_name: String::new(),
                is_fullscreen: false,
            })
        })
        .lock()
        .map(|g| g.clone())
        .unwrap_or(ActiveAppPayload {
            process_name: String::new(),
            is_fullscreen: false,
        })
}

#[cfg(target_os = "windows")]
fn map_vk_to_code(vk: u32, flags: u32) -> Option<(String, String)> {
    let extended = (flags & LLKHF_EXTENDED) != 0;
    match vk {
        0x41..=0x5A => {
            let ch = (vk as u8) as char;
            Some((format!("Key{}", ch), ch.to_ascii_lowercase().to_string()))
        }
        0x30..=0x39 => {
            let ch = (vk as u8) as char;
            Some((format!("Digit{}", ch), ch.to_string()))
        }
        0x70..=0x7B => {
            let num = vk - 0x6F;
            Some((format!("F{}", num), format!("F{}", num)))
        }
        0x08 => Some(("Backspace".into(), "Backspace".into())),
        0x09 => Some(("Tab".into(), "Tab".into())),
        0x0D => {
            if extended {
                Some(("NumpadEnter".into(), "Enter".into()))
            } else {
                Some(("Enter".into(), "Enter".into()))
            }
        }
        0x1B => Some(("Escape".into(), "Escape".into())),
        0x20 => Some(("Space".into(), " ".into())),
        0x14 => Some(("CapsLock".into(), "CapsLock".into())),
        0x10 | 0xA0 => Some(("ShiftLeft".into(), "Shift".into())),
        0xA1 => Some(("ShiftRight".into(), "Shift".into())),
        0x11 | 0xA2 => Some(("ControlLeft".into(), "Control".into())),
        0xA3 => Some(("ControlRight".into(), "Control".into())),
        0x12 | 0xA4 => Some(("AltLeft".into(), "Alt".into())),
        0xA5 => Some(("AltRight".into(), "Alt".into())),
        0x5B => Some(("MetaLeft".into(), "Meta".into())),
        0x5C => Some(("MetaRight".into(), "Meta".into())),
        0xBA => Some(("Semicolon".into(), ";".into())),
        0xBB => Some(("Equal".into(), "=".into())),
        0xBC => Some(("Comma".into(), ",".into())),
        0xBD => Some(("Minus".into(), "-".into())),
        0xBE => Some(("Period".into(), ".".into())),
        0xBF => Some(("Slash".into(), "/".into())),
        0xC0 => Some(("Backquote".into(), "`".into())),
        0xDB => Some(("BracketLeft".into(), "[".into())),
        0xDC => Some(("Backslash".into(), "\\".into())),
        0xDD => Some(("BracketRight".into(), "]".into())),
        0xDE => Some(("Quote".into(), "'".into())),
        0x25 => Some(("ArrowLeft".into(), "ArrowLeft".into())),
        0x26 => Some(("ArrowUp".into(), "ArrowUp".into())),
        0x27 => Some(("ArrowRight".into(), "ArrowRight".into())),
        0x28 => Some(("ArrowDown".into(), "ArrowDown".into())),
        _ => None,
    }
}

#[cfg(target_os = "windows")]
unsafe extern "system" fn low_level_keyboard_proc(
    code: i32,
    wparam: WPARAM,
    lparam: LPARAM,
) -> LRESULT {
    unsafe {
        if code >= 0 && lparam != 0 {
            let kb = &*(lparam as *const KBDLLHOOKSTRUCT);
            let msg = wparam as u32;
            let is_down = msg == WM_KEYDOWN || msg == WM_SYSKEYDOWN;
            let is_up = msg == WM_KEYUP || msg == WM_SYSKEYUP;

            // Global Hotkey: Ctrl + Shift + M -> Toggle Mute
            if kb.vkCode == 0x4D {
                if is_down {
                    let ctrl_down = (GetAsyncKeyState(0x11) as u16 & 0x8000) != 0;
                    let shift_down = (GetAsyncKeyState(0x10) as u16 & 0x8000) != 0;
                    if ctrl_down && shift_down {
                        if !HOTKEY_M_HELD.swap(true, Ordering::Relaxed) {
                            if let Some(tx) = HOOK_SENDER.get() {
                                let _ = tx.send(HookMsg::ToggleMute);
                            }
                        }
                    }
                } else if is_up {
                    HOTKEY_M_HELD.store(false, Ordering::Relaxed);
                }
            }

            if let Some((key_code, key_label)) = map_vk_to_code(kb.vkCode, kb.flags) {
                if let Some(tx) = HOOK_SENDER.get() {
                    if is_down {
                        let _ = tx.send(HookMsg::KeyDown(KeyEventPayload {
                            code: key_code,
                            key: key_label,
                        }));
                    } else if is_up {
                        let _ = tx.send(HookMsg::KeyUp(KeyEventPayload {
                            code: key_code,
                            key: key_label,
                        }));
                    }
                }
            }
        }
        CallNextHookEx(std::ptr::null_mut(), code, wparam, lparam)
    }
}

#[cfg(target_os = "windows")]
unsafe fn query_foreground_app() -> ActiveAppPayload {
    unsafe {
        let hwnd: HWND = GetForegroundWindow();
        if hwnd.is_null() {
            return ActiveAppPayload {
                process_name: String::new(),
                is_fullscreen: false,
            };
        }

        let mut pid: u32 = 0;
        GetWindowThreadProcessId(hwnd, &mut pid);
        let mut process_name = String::new();

        if pid != 0 {
            let handle = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, 0, pid);
            if !handle.is_null() {
                let mut buf = [0u16; 512];
                let mut size = buf.len() as u32;
                if QueryFullProcessImageNameW(handle, 0, buf.as_mut_ptr(), &mut size) != 0 {
                    let full = String::from_utf16_lossy(&buf[..size as usize]);
                    if let Some(fname) = full.rsplit('\\').next() {
                        process_name = fname.to_string();
                    }
                }
                CloseHandle(handle);
            }
        }

        // Check fullscreen status relative to the window's monitor (ignoring shell/desktop)
        let mut is_fullscreen = false;
        let lower = process_name.to_ascii_lowercase();
        if !lower.is_empty()
            && lower != "explorer.exe"
            && lower != "shellexperiencehost.exe"
            && lower != "searchhost.exe"
            && lower != "tauri-app.exe"
            && lower != "keyvibes.exe"
        {
            let mut win_rect: RECT = std::mem::zeroed();
            if GetWindowRect(hwnd, &mut win_rect) != 0 {
                let hmon = MonitorFromWindow(hwnd, MONITOR_DEFAULTTONEAREST);
                if !hmon.is_null() {
                    let mut mi: MONITORINFO = std::mem::zeroed();
                    mi.cbSize = std::mem::size_of::<MONITORINFO>() as u32;
                    if GetMonitorInfoW(hmon, &mut mi) != 0 {
                        let w = win_rect.right - win_rect.left;
                        let h = win_rect.bottom - win_rect.top;
                        let mw = mi.rcMonitor.right - mi.rcMonitor.left;
                        let mh = mi.rcMonitor.bottom - mi.rcMonitor.top;
                        if w >= mw && h >= mh && mw > 0 && mh > 0 {
                            is_fullscreen = true;
                        }
                    }
                }
            }
        }

        ActiveAppPayload {
            process_name,
            is_fullscreen,
        }
    }
}

#[cfg(target_os = "windows")]
fn start_windows_background_services(app: AppHandle) {
    let (tx, rx) = mpsc::channel::<HookMsg>();
    let _ = HOOK_SENDER.set(tx);

    // 1. Event emitter thread (decoupled from Win32 hook so hook returns instantly)
    let app_emit = app.clone();
    thread::spawn(move || {
        while let Ok(msg) = rx.recv() {
            match msg {
                HookMsg::KeyDown(p) => {
                    let _ = app_emit.emit("os-key-down", p);
                }
                HookMsg::KeyUp(p) => {
                    let _ = app_emit.emit("os-key-up", p);
                }
                HookMsg::ToggleMute => {
                    let _ = app_emit.emit("global-toggle-mute", ());
                }
            }
        }
    });

    // 2. Low-level Win32 keyboard hook message pump thread
    thread::spawn(move || unsafe {
        let hook = SetWindowsHookExW(WH_KEYBOARD_LL, Some(low_level_keyboard_proc), std::ptr::null_mut(), 0);
        if hook.is_null() {
            return;
        }
        let mut msg: MSG = std::mem::zeroed();
        while GetMessageW(&mut msg, std::ptr::null_mut(), 0, 0) > 0 {
            TranslateMessage(&msg);
            DispatchMessageW(&msg);
        }
    });

    // 3. Foreground App & Fullscreen Game Monitor thread
    let app_watch = app.clone();
    thread::spawn(move || {
        let mut last_state = ActiveAppPayload {
            process_name: String::new(),
            is_fullscreen: false,
        };
        loop {
            let current = unsafe { query_foreground_app() };
            if current != last_state {
                last_state = current.clone();
                if let Ok(mut guard) = CURRENT_ACTIVE_APP
                    .get_or_init(|| Mutex::new(current.clone()))
                    .lock()
                {
                    *guard = current.clone();
                }
                let _ = app_watch.emit("active-app-changed", current);
            }
            thread::sleep(Duration::from_millis(750));
        }
    });
}

fn toggle_main_window(app: &AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        let is_visible = window.is_visible().unwrap_or(false);
        if is_visible {
            let _ = window.hide();
        } else {
            let _ = window.show();
            let _ = window.unminimize();
            let _ = window.set_focus();
        }
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .setup(|app| {
            // Setup System Tray
            let show_i = MenuItem::with_id(app, "show", "Show / Hide KeyVibes", true, None::<&str>)?;
            let mini_i = MenuItem::with_id(app, "mini", "Toggle Mini Key-Cast HUD", true, None::<&str>)?;
            let mute_i = MenuItem::with_id(app, "mute", "Toggle Mute (Ctrl+Shift+M)", true, None::<&str>)?;
            let quit_i = MenuItem::with_id(app, "quit", "Quit KeyVibes", true, None::<&str>)?;
            let menu = Menu::with_items(app, &[&show_i, &mini_i, &mute_i, &quit_i])?;

            let mut tray_builder = TrayIconBuilder::new()
                .menu(&menu)
                .tooltip("KeyVibes — Keyboard Sound & Voice Studio")
                .show_menu_on_left_click(false)
                .on_menu_event(|app, event| match event.id.as_ref() {
                    "show" => toggle_main_window(app),
                    "mini" => {
                        let _ = app.emit("toggle-mini-mode", ());
                    }
                    "mute" => {
                        let _ = app.emit("global-toggle-mute", ());
                    }
                    "quit" => {
                        app.exit(0);
                    }
                    _ => {}
                })
                .on_tray_icon_event(|tray, event| {
                    if let TrayIconEvent::Click {
                        button: MouseButton::Left,
                        button_state: MouseButtonState::Up,
                        ..
                    } = event
                    {
                        let app = tray.app_handle();
                        if let Some(window) = app.get_webview_window("main") {
                            let _ = window.show();
                            let _ = window.unminimize();
                            let _ = window.set_focus();
                        }
                    }
                });

            if let Some(icon) = app.default_window_icon() {
                tray_builder = tray_builder.icon(icon.clone());
            }
            tray_builder.build(app)?;

            #[cfg(target_os = "windows")]
            start_windows_background_services(app.handle().clone());

            Ok(())
        })
        .on_window_event(|window, event| {
            if let WindowEvent::CloseRequested { api, .. } = event {
                if MINIMIZE_TO_TRAY.load(Ordering::Relaxed) {
                    api.prevent_close();
                    let _ = window.hide();
                }
            }
        })
        .invoke_handler(tauri::generate_handler![
            hide_to_tray,
            set_minimize_to_tray,
            set_mini_mode,
            is_global_hook_active,
            get_active_app
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
