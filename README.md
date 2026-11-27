<div align="center">

# ⚡ KeyVibes — Mechanical Keyboard Sound & Voice Studio

**Ultra-low-latency desktop keyboard sound studio with 3D spatial acoustics, real-time Switch Modding Lab, built-in AI/Mic Voice Studio, Smart Shortcut triggers, and Mini Key-Cast HUD.**

[![Tauri v2](https://img.shields.io/badge/Tauri-v2-24C8DB?style=for-the-badge&logo=tauri&logoColor=white)](https://tauri.app)
[![Rust](https://img.shields.io/badge/Rust-Win32%20Global%20Hook-000000?style=for-the-badge&logo=rust&logoColor=white)](https://www.rust-lang.org)
[![Windows](https://img.shields.io/badge/Windows-10%20%2F%2011-0078D6?style=for-the-badge&logo=windows&logoColor=white)](https://github.com/Jayvirsinh270/mechvibe/releases)
[![License: MIT](https://img.shields.io/badge/License-MIT-00ff88?style=for-the-badge)](LICENSE)

<br/>

![KeyVibes Desktop Studio Preview](docs/preview.png)

</div>

---

## Why KeyVibes? (KeyVibes vs. Alternatives)

| Feature | KeyVibes | Mechvibes | Soundplant |
| :--- | :---: | :---: | :---: |
| **Realistic Switch Packs** (Holy Panda, Cream, Black Ink, Model M, Box Navy, Topre) | ✅ | ✅ | ❌ |
| **Dual-Action Audio** (Downstroke + Spring Upstroke) & Row Acoustics (`R0–R4`) | ✅ | Partial | ❌ |
| **3D Binaural Stereo Panning** (Left-to-right ear stage) | ✅ | ❌ | ❌ |
| **🎛️ Live Switch Lab DSP** (Real-time Thock, Krytox Lube & Desk Reverb) | ✅ | ❌ | ❌ |
| **🎙️ Built-in Voice Studio** (AI Neural TTS + In-App Mic Recorder per key) | ✅ | ❌ | Audio files only |
| **⚡ Smart Shortcut & Word Triggers** (`Ctrl+S`, `Ctrl+C/V`, `gg`, `boom`) | ✅ | ❌ | ❌ |
| **🎥 Pop-Out Floating Mini Key-Cast HUD** (Always-on-top + Live Spectrum) | ✅ | ❌ | ❌ |
| **🎮 Game Auto-Mute & Per-App Switch Rules** (`Code.exe`, `winword.exe`) | ✅ | ❌ | ❌ |
| **📦 Mechvibes `.zip` Community Pack Importer** (v1 & v2) | ✅ | ✅ | ❌ |

---

## ✨ Features

### 1. Acoustic Realism & Switch Library
- **6 Studio Mechanical Switch Packs:** *Holy Panda*, *NovelKeys Cream*, *Gateron Ink Black*, *IBM Model M (Buckling Spring)*, *Kailh Box Navy*, and *Topre (Electrostatic Dome)* with row-sculpted `R0–R4` samples and stabilized `Space` / `Enter` / `Backspace` press & release pairs.
- **Creative & Musical Themes:** *Vintage Typewriter (with brass carriage bell ding on `Enter`)*, *8-Bit Retro Arcade*, *Lo-Fi Musical Piano (C Major Pentatonic)*, *ASMR Water Droplets*, and 3 *Metallic* profiles.
- **3D Spatial Stereo & Human Micro-Jitter:** Automatically pans audio left-to-right across headphones based on physical key location with subtle strike variations.

### 2. 🎛️ Live Switch Modding Lab (Real-Time DSP)
Sculpt any switch pack on the fly via Web Audio biquad & convolution filters:
- **Thock / Sub-Bass (`180 Hz` Low-Shelf)**
- **Krytox Lube Smoothness (`2.5 kHz – 20 kHz` Low-Pass)**
- **Click / Spring Presence (`3.8 kHz` Peaking)**
- **Desk Mat & Case Reverb** (procedurally synthesized room impulse response)
- Instant presets: *Stock Factory*, *Krytox Lubed + Tape Mod*, *Deep Marble Thock*, *Aluminum Desk Echo*.

### 3. 🎙️ Voice Studio & ⚡ Smart Triggers
- **AI Neural Voice Maker:** Type any phrase (`"Jump!"`, `"Execute!"`, `"Boom!"`), pick from 5 neural voices (`edge-tts`), preview, and bind to any key.
- **In-App Microphone Recorder:** Record 0.5–5s voice clips right inside the modal and bind directly to a key.
- **Smart Shortcut Chimes & Word Reactions:** Pleasant subtle audio feedback on `Ctrl+S`, `Ctrl+C`, `Ctrl+V`, `Ctrl+Z`, and `CapsLock`, plus customizable local word triggers (`boom`, `gg`, etc.).

### 4. 🎨 3D Keycap Skins, Live Spectrum & Mini Key-Cast HUD
- **4 Board Skins:** *Cyberpunk Obsidian*, *1984 Retro Beige*, *Sakura Pastel*, and *Crystal Neon RGB* with tactile key depression and RGB neighbor shockwave ripples.
- **60fps Live DSP Visualizer** & **WPM Combo Overdrive** (`Flow State`, `Hyper Drive`, `Godspeed`).
- **Floating Mini HUD:** Always-on-top translucent pill showing live spectrum bars, last 5 keystrokes/shortcuts, and WPM.

### 5. Background Power Utility
- **Global Windows Keyboard Hook (`WH_KEYBOARD_LL`)** + **`Ctrl + Shift + M`** global mute hotkey.
- **Windows System Tray** with minimize/close-to-tray support.
- **Game Auto-Mute & Per-App Auto-Switch Rules** (`Code.exe`, `winword.exe`, fullscreen games).

---

## 🚀 Quick Start

### Download Installer (Recommended)
Grab the latest `KeyVibes_0.1.0_x64-setup.exe` or `.msi` from **[GitHub Releases](https://github.com/Jayvirsinh270/mechvibe/releases)**.

### Run or Build From Source

#### Option A: Tauri Native Desktop App (Rust + WebView2)
Prerequisites: [Rust](https://rustup.rs), Node.js, and Microsoft Visual Studio C++ Build Tools.
```bash
npm install
npm run tauri dev
```
Build optimized Release `.exe` / `.msi` installers:
```bash
npm run tauri build
```

#### Option B: Python Companion Runner (`pywebview` + AI TTS)
Required for local `/api/tts` neural voice generation & disk-extracted `.zip` packs:
```bash
python run_desktop.py
```

---

## Credits & License
- Licensed under the **[MIT License](LICENSE)** — Copyright © 2026 [Jayvirsinh270](https://github.com/Jayvirsinh270).
- Mechanical switch samples (`holypanda`, `cream`, `blackink`, `buckling`, `boxnavy`, `topre`) sourced from MIT-licensed **kbsim** / **rustyvibes-v2** / **Mechvibes** soundpacks.
