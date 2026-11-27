# KeyVibes — Metallic, Mechanical & Custom Voice Keyboard Studio

A modern desktop keyboard sound studio built with **Tauri (Rust + Win32 API)** and a **Python desktop companion (`pywebview`)**, featuring ultra-low-latency Web Audio synthesis, authentic mechanical switch packs, an in-app Voice Studio, and background Windows integration.

---

## Features

### 1. Acoustic Realism & Switch Library
- **6 Realistic Mechanical Switch Packs** (with row-based keycap height acoustics `R0–R4` and dedicated stabilized `Space` / `Enter` / `Backspace` press & release sounds):
  - Holy Panda (Tactile Thock)
  - NovelKeys Cream (Creamy Linear)
  - Gateron Ink Black (Deep Lubed Linear)
  - IBM Model M (Buckling Spring)
  - Kailh Box Navy (Crisp Click-Bar)
  - Topre (Electrostatic Dome)
- **Synthesized Metallic & Creative Modes:**
  - Industrial Metallic, Heavy Anvil, Cyber Click
  - Vintage Typewriter (with carriage-return brass bell ding on `Enter`)
  - 8-Bit Retro Arcade
  - Lo-Fi Musical Piano (C Major Pentatonic scale across the keyboard)
  - ASMR Water Droplets
- **Acoustic Physics Engine:**
  - Dual-Action downstroke + upstroke audio
  - 3D Binaural Spatial Stereo panning based on physical key position
  - Organic pitch & volume micro-jitter

### 2. Built-in Voice Studio (Per-Key Custom Voices)
- **AI Neural Voice Maker:** Type any phrase and generate neural voice clips via `edge-tts` (`run_desktop.py`).
- **In-App Microphone Recorder:** Record your own voice clip directly inside the app and bind it to any key.
- **Custom File Upload & Presets:** Load `.wav` or `.mp3` files per key with custom volume offsets.

### 3. Mechvibes Community Soundpack Importer (`.zip`)
- Drag & drop or browse Mechvibes v1 (`libuiohook` scancodes) and v2 (`KeyboardEvent.code`) `.zip` packs (both single-sprite `.ogg/.wav` and multi-file packs).
- Supports disk persistence via `run_desktop.py` and client-side `IndexedDB` + native ZIP extraction in standalone Tauri builds.

### 4. Background Windows Power Features
- **Global Keyboard Hook (`WH_KEYBOARD_LL`)**: Plays sounds across all apps even when minimized.
- **Global Mute Hotkey**: `Ctrl + Shift + M` toggles mute anywhere in Windows.
- **Windows System Tray**: Hide/close to tray with left-click restore and tray menu.
- **Game Auto-Mute & Per-App Smart Profiles**: Automatically mutes during fullscreen/game processes or switches soundpacks per `.exe` (e.g., `Code.exe`, `winword.exe`).
- **Live WPM & Combo Overdrive FX**: Real-time typing speed tracker, peak WPM, and keyboard glow tiers (`Flow State`, `Hyper Drive`, `Godspeed`).

---

## Running Locally

### Option 1: Tauri Desktop App (Rust + WebView2)
Prerequisites: Rust (`rustup`), Node.js, and Microsoft C++ Build Tools.
```bash
npm install
npm run tauri dev
```
Build Windows `.exe` / `.msi` installers:
```bash
npm run tauri build
```

### Option 2: Python Desktop Runner (`pywebview` + AI TTS + Tray)
```bash
python run_desktop.py
```

---

## Credits
- Realistic mechanical switch recordings (`holypanda`, `cream`, `blackink`, `buckling`, `boxnavy`, `topre`) sourced from MIT-licensed **kbsim** / **rustyvibes-v2** / **Mechvibes** soundpack assets.
