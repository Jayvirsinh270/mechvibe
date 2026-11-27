// KeyVibes - Modern Keyboard Sound & Custom Voice Engine
// Realistic Switches, Creative Themes (Typewriter/Arcade/Musical/Bubble) & Mechvibes ZIP Importer

const REALISTIC_PACKS = ["holypanda", "cream", "blackink", "buckling", "boxnavy", "topre"];
const CREATIVE_THEMES = ["typewriter", "arcade", "musical", "bubble"];

// Official libuiohook scancodes used by Mechvibes v1 soundpacks
const MECHVIBES_SCANCODES = {
  Escape: ["1"],
  Digit1: ["2"], Digit2: ["3"], Digit3: ["4"], Digit4: ["5"], Digit5: ["6"],
  Digit6: ["7"], Digit7: ["8"], Digit8: ["9"], Digit9: ["10"], Digit0: ["11"],
  Minus: ["12", "13"], Equal: ["13", "12"], Backspace: ["14"], Tab: ["15"],
  KeyQ: ["16"], KeyW: ["17"], KeyE: ["18"], KeyR: ["19"], KeyT: ["20"],
  KeyY: ["21"], KeyU: ["22"], KeyI: ["23"], KeyO: ["24"], KeyP: ["25"],
  BracketLeft: ["26", "27"], BracketRight: ["27", "26"], Enter: ["28"], ControlLeft: ["29"],
  KeyA: ["30"], KeyS: ["31"], KeyD: ["32"], KeyF: ["33"], KeyG: ["34"],
  KeyH: ["35"], KeyJ: ["36"], KeyK: ["37"], KeyL: ["38"], Semicolon: ["39", "40"],
  Quote: ["40", "39"], Backquote: ["41", "2"], ShiftLeft: ["42", "54"], Backslash: ["43", "28"],
  KeyZ: ["44"], KeyX: ["45"], KeyC: ["46"], KeyV: ["47"], KeyB: ["48"],
  KeyN: ["49"], KeyM: ["50"], Comma: ["51", "52"], Period: ["52", "51"],
  Slash: ["53", "52"], ShiftRight: ["54", "42"], AltLeft: ["56", "3640"],
  Space: ["57"], CapsLock: ["58", "15"],
  F1: ["59"], F2: ["60"], F3: ["61"], F4: ["62"], F5: ["63"], F6: ["64"],
  F7: ["65"], F8: ["66"], F9: ["67"], F10: ["68"], F11: ["87"], F12: ["88"],
  NumpadEnter: ["3612", "28"], ControlRight: ["3613", "29"], AltRight: ["3640", "56"],
  MetaLeft: ["3675", "3676"], MetaRight: ["3676", "3675"],
  ArrowLeft: ["57419", "75"], ArrowRight: ["57421", "77"],
  ArrowUp: ["57416", "72"], ArrowDown: ["57424", "80"],
};

// C Major Pentatonic semitone offsets relative to C4 for Musical Piano mode
const MUSICAL_KEY_SEMITONES = {
  KeyZ: 0, KeyX: 2, KeyC: 4, KeyV: 7, KeyB: 9, KeyN: 12, KeyM: 14, Comma: 16, Period: 19, Slash: 21,
  KeyA: 2, KeyS: 4, KeyD: 7, KeyF: 9, KeyG: 12, KeyH: 14, KeyJ: 16, KeyK: 19, KeyL: 21, Semicolon: 24, Quote: 26,
  KeyQ: 7, KeyW: 9, KeyE: 12, KeyR: 14, KeyT: 16, KeyY: 19, KeyU: 21, KeyI: 24, KeyO: 26, KeyP: 28, BracketLeft: 31, BracketRight: 33,
  Digit1: 12, Digit2: 14, Digit3: 16, Digit4: 19, Digit5: 21, Digit6: 24, Digit7: 26, Digit8: 28, Digit9: 31, Digit0: 33, Minus: 36, Equal: 38,
  Backspace: -5, Tab: 12, CapsLock: 7, ShiftLeft: 0, ShiftRight: 12,
};

const KNOWN_GAME_PROCESSES = [
  "valorant", "cs2", "csgo", "fortnite", "gta5", "eldenring", "minecraft",
  "javaw", "robloxplayerbeta", "r5apex", "overwatch", "league of legends",
  "dota2", "cyberpunk2077", "bg3", "pubg", "rocketleague", "genshinimpact",
  "starrail", "palworld", "helldivers2", "witcher3", "cod", "warzone"
];

// State Management
const state = {
  activeProfile: "holypanda",
  userBaseProfile: "holypanda",
  masterVolume: 0.85,
  isMuted: false,
  autoMutedByApp: false,
  totalKeystrokes: 0,
  activeKey: null,
  keyMappings: {}, // e.g. { "Space": { bufferId: "...", volume: 1.0, name: "Space!" } }
  audioBuffers: {},
  importedPacks: {}, // Map of "imported:<slug>" -> pack metadata & loaded buffers
  selectedKeyElement: null,
  pendingCustomAudio: null,

  // Acoustic Realism Settings
  enableDualAction: true,   // Play downstroke on press + upstroke on release
  enableSpatialPan: true,   // 3D stereo panning left-to-right across keyboard
  enableJitter: true,       // Organic human micro-variations in pitch/volume

  // Desktop UX & Background Power Settings
  enableGameAutoMute: true,
  enableComboFx: true,
  enableCloseToTray: true,
  appRules: [],             // e.g. [{ process: "winword.exe", action: "typewriter" }]
  activeApp: { processName: "", isFullscreen: false },
  globalHookActive: false,

  // Active Key States (Prevents repeat stutter when holding a key)
  activePressedKeys: new Set(),

  // Real-time WPM & Combo Overdrive tracker
  keystrokeTimestamps: [],
  comboStreak: 0,
  peakWpm: 0,
};

// Web Audio Context for zero-latency in-memory playback (< 3ms)
let audioCtx = null;

function getAudioContext() {
  if (!audioCtx) {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    audioCtx = new AudioContextClass();
  }
  if (audioCtx.state === "suspended") {
    audioCtx.resume();
  }
  return audioCtx;
}

// Load Sound File into Memory Buffer
async function loadSoundToBuffer(id, url) {
  try {
    const ctx = getAudioContext();
    const response = await fetch(url);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const arrayBuffer = await response.arrayBuffer();
    const audioBuffer = await ctx.decodeAudioData(arrayBuffer);
    state.audioBuffers[id] = audioBuffer;
  } catch (err) {
    console.warn(`Failed to pre-load sound ${id} from ${url}:`, err);
  }
}

// Pre-load All Realistic Mechanical Switch Packs, Creative Themes & Metallic Sounds
async function initSounds() {
  const promises = [];

  // 1. Load All 6 Realistic Switch Packs (Holy Panda, Cream, Black Ink, Buckling Spring, Box Navy, Topre)
  for (const pack of REALISTIC_PACKS) {
    promises.push(loadSoundToBuffer(`${pack}_press_space`, `sounds/packs/${pack}/press/SPACE.mp3`));
    promises.push(loadSoundToBuffer(`${pack}_press_enter`, `sounds/packs/${pack}/press/ENTER.mp3`));
    promises.push(loadSoundToBuffer(`${pack}_press_backspace`, `sounds/packs/${pack}/press/BACKSPACE.mp3`));
    for (let r = 0; r <= 4; r++) {
      promises.push(loadSoundToBuffer(`${pack}_press_r${r}`, `sounds/packs/${pack}/press/GENERIC_R${r}.mp3`));
    }
    promises.push(loadSoundToBuffer(`${pack}_release_space`, `sounds/packs/${pack}/release/SPACE.mp3`));
    promises.push(loadSoundToBuffer(`${pack}_release_enter`, `sounds/packs/${pack}/release/ENTER.mp3`));
    promises.push(loadSoundToBuffer(`${pack}_release_backspace`, `sounds/packs/${pack}/release/BACKSPACE.mp3`));
    promises.push(loadSoundToBuffer(`${pack}_release_generic`, `sounds/packs/${pack}/release/GENERIC.mp3`));
  }

  // 2. Load Creative & Musical Themes (Typewriter, 8-Bit Arcade, Lo-Fi Musical, ASMR Bubble)
  for (const theme of ["typewriter", "arcade", "bubble"]) {
    promises.push(loadSoundToBuffer(`${theme}_click_down`, `sounds/themes/${theme}/click_down.wav`));
    promises.push(loadSoundToBuffer(`${theme}_click_up`, `sounds/themes/${theme}/click_up.wav`));
    promises.push(loadSoundToBuffer(`${theme}_space_down`, `sounds/themes/${theme}/space_down.wav`));
    promises.push(loadSoundToBuffer(`${theme}_backspace_down`, `sounds/themes/${theme}/backspace_down.wav`));
    promises.push(loadSoundToBuffer(`${theme}_enter_down`, `sounds/themes/${theme}/enter_down.wav`));
  }
  promises.push(loadSoundToBuffer("musical_note_c4", "sounds/themes/musical/note_c4.wav"));
  promises.push(loadSoundToBuffer("musical_bass_c3", "sounds/themes/musical/bass_c3.wav"));
  promises.push(loadSoundToBuffer("musical_chord_cmaj7", "sounds/themes/musical/chord_cmaj7.wav"));
  promises.push(loadSoundToBuffer("musical_note_up", "sounds/themes/musical/note_up.wav"));

  // 3. Load Metallic Acoustic Pairs
  promises.push(loadSoundToBuffer("metallic_click_down", "sounds/metallic/click_down.wav"));
  promises.push(loadSoundToBuffer("metallic_click_up", "sounds/metallic/click_up.wav"));
  promises.push(loadSoundToBuffer("metallic_space_down", "sounds/metallic/space_down.wav"));
  promises.push(loadSoundToBuffer("metallic_space_up", "sounds/metallic/space_up.wav"));
  promises.push(loadSoundToBuffer("metallic_enter_down", "sounds/metallic/enter_down.wav"));
  promises.push(loadSoundToBuffer("metallic_enter_up", "sounds/metallic/enter_up.wav"));
  promises.push(loadSoundToBuffer("metallic_backspace_down", "sounds/metallic/backspace_down.wav"));
  promises.push(loadSoundToBuffer("metallic_backspace_up", "sounds/metallic/backspace_up.wav"));
  promises.push(loadSoundToBuffer("metallic_modifier_down", "sounds/metallic/modifier_down.wav"));
  promises.push(loadSoundToBuffer("metallic_modifier_up", "sounds/metallic/modifier_up.wav"));

  // 4. Voice Samples
  promises.push(loadSoundToBuffer("voice_space", "sounds/voices/space_voice.wav"));
  promises.push(loadSoundToBuffer("voice_boom", "sounds/voices/boom.wav"));

  await Promise.all(promises);
  console.log("All realistic switch packs, creative themes, and acoustic buffers ready!");
}

// Calculate 3D Spatial Stereo Panning based on physical key position
function calculateSpatialPan(keyElement) {
  if (!state.enableSpatialPan || !keyElement) return 0.0;

  const keyboardEl = document.getElementById("visual-keyboard");
  if (!keyboardEl) return 0.0;

  const kbRect = keyboardEl.getBoundingClientRect();
  const keyRect = keyElement.getBoundingClientRect();

  if (kbRect.width === 0) return 0.0;

  const keyCenterX = keyRect.left + keyRect.width / 2;
  const kbCenterX = kbRect.left + kbRect.width / 2;
  const relativeX = (keyCenterX - kbCenterX) / (kbRect.width / 2);

  return Math.max(-0.85, Math.min(0.85, relativeX * 0.85));
}

// Determine Keyboard Row (R0 to R4) for Height Profile Realism
function getKeyRow(code) {
  if (code.startsWith("Digit") || code === "Backquote" || code === "Minus" || code === "Equal") return "r0";
  if (["KeyQ", "KeyW", "KeyE", "KeyR", "KeyT", "KeyY", "KeyU", "KeyI", "KeyO", "KeyP", "BracketLeft", "BracketRight", "Backslash", "Tab"].includes(code)) return "r1";
  if (["KeyA", "KeyS", "KeyD", "KeyF", "KeyG", "KeyH", "KeyJ", "KeyK", "KeyL", "Semicolon", "Quote", "CapsLock"].includes(code)) return "r2";
  if (["KeyZ", "KeyX", "KeyC", "KeyV", "KeyB", "KeyN", "KeyM", "Comma", "Period", "Slash", "ShiftLeft", "ShiftRight"].includes(code)) return "r3";
  return "r4";
}

// Play Sound Instantly from Memory with Spatial Panning, Jitter & Optional Sprite Slice
function playSoundBuffer(bufferId, volumeMultiplier = 1.0, pitchShift = 1.0, panX = 0.0, sliceOpts = null, skipJitter = false) {
  if (state.isMuted || state.autoMutedByApp || state.masterVolume <= 0) return;

  const buffer = state.audioBuffers[bufferId] || state.audioBuffers["holypanda_press_r2"] || state.audioBuffers["metallic_click_down"];
  if (!buffer) return;

  const ctx = getAudioContext();
  const source = ctx.createBufferSource();
  source.buffer = buffer;

  let finalPitch = pitchShift;
  let finalVolMultiplier = volumeMultiplier;

  if (state.enableJitter && !skipJitter) {
    const pitchJitter = 1.0 + (Math.random() - 0.5) * 0.05;
    finalPitch *= pitchJitter;
    const volJitter = 1.0 + (Math.random() - 0.5) * 0.07;
    finalVolMultiplier *= volJitter;
  }

  source.playbackRate.value = finalPitch;

  const gainNode = ctx.createGain();
  gainNode.gain.value = Math.max(0.0, Math.min(1.5, state.masterVolume * finalVolMultiplier));
  source.connect(gainNode);

  if (state.enableSpatialPan && ctx.createStereoPanner && panX !== 0.0) {
    const panner = ctx.createStereoPanner();
    panner.pan.value = Math.max(-1.0, Math.min(1.0, panX));
    gainNode.connect(panner);
    panner.connect(ctx.destination);
  } else {
    gainNode.connect(ctx.destination);
  }

  if (sliceOpts && typeof sliceOpts.offsetSec === "number" && typeof sliceOpts.durationSec === "number") {
    const safeOffset = Math.max(0, Math.min(sliceOpts.offsetSec, Math.max(0, buffer.duration - 0.01)));
    const safeDuration = Math.max(0.01, Math.min(sliceOpts.durationSec, buffer.duration - safeOffset));
    source.start(0, safeOffset, safeDuration);
  } else {
    source.start(0);
  }
}

// Play Sound from an Imported Mechvibes Community Soundpack
function playImportedPackSound(packId, code, isUpstroke, panX) {
  const pack = state.importedPacks[packId];
  if (!pack || !pack.defines) return false;

  const candidates = [code, ...(MECHVIBES_SCANCODES[code] || [])];
  let matchedDef = null;
  let matchedKey = null;

  for (const cand of candidates) {
    const lookup = isUpstroke ? `${cand}-up` : cand;
    if (pack.defines[lookup]) {
      matchedDef = pack.defines[lookup];
      matchedKey = lookup;
      break;
    }
  }

  // Downstroke fallback to 'KeyA' ("30") or first valid entry
  if (!matchedDef && !isUpstroke) {
    if (pack.defines["30"]) {
      matchedDef = pack.defines["30"];
      matchedKey = "30";
    } else {
      for (const [k, v] of Object.entries(pack.defines)) {
        if (!k.endsWith("-up") && v) {
          matchedDef = v;
          matchedKey = k;
          break;
        }
      }
    }
  }

  if (!matchedDef) return false;

  if (pack.key_define_type === "single" && Array.isArray(matchedDef) && matchedDef.length >= 2) {
    const [startMs, durMs] = matchedDef;
    playSoundBuffer(pack.spriteBufferId, isUpstroke ? 0.75 : 1.0, 1.0, panX, {
      offsetSec: startMs / 1000.0,
      durationSec: durMs / 1000.0,
    });
    return true;
  }

  if (typeof matchedDef === "string") {
    const bufId = `${pack.id}_file_${matchedKey}`;
    playSoundBuffer(bufId, isUpstroke ? 0.75 : 1.0, 1.0, panX);
    return true;
  }

  return false;
}

// Get Sound ID & Pitch for Built-in Themes (Realistic, Creative, Metallic)
function resolveBuiltInAction(code, isUpstroke = false) {
  // 1. Realistic Mechvibes / kbsim Switch Packs
  if (REALISTIC_PACKS.includes(state.activeProfile)) {
    const pack = state.activeProfile;
    const action = isUpstroke ? "release" : "press";
    let soundId = `${pack}_press_${getKeyRow(code)}`;
    if (isUpstroke) soundId = `${pack}_release_generic`;
    if (code === "Space") soundId = `${pack}_${action}_space`;
    else if (code === "Enter" || code === "NumpadEnter") soundId = `${pack}_${action}_enter`;
    else if (code === "Backspace") soundId = `${pack}_${action}_backspace`;
    return { soundId, pitch: isUpstroke ? 1.05 : 1.0, vol: isUpstroke ? 0.7 : 1.0, skipJitter: false };
  }

  // 2. Lo-Fi Musical Piano (Pentatonic Scale)
  if (state.activeProfile === "musical") {
    if (isUpstroke) {
      return { soundId: "musical_note_up", pitch: 1.0, vol: 0.35, skipJitter: true };
    }
    if (code === "Space") {
      return { soundId: "musical_bass_c3", pitch: 1.0, vol: 0.95, skipJitter: true };
    }
    if (code === "Enter" || code === "NumpadEnter") {
      return { soundId: "musical_chord_cmaj7", pitch: 1.0, vol: 1.0, skipJitter: true };
    }
    const semitones = MUSICAL_KEY_SEMITONES[code] ?? 0;
    const pitchRatio = Math.pow(2, semitones / 12);
    return { soundId: "musical_note_c4", pitch: pitchRatio, vol: 0.9, skipJitter: true };
  }

  // 3. Creative Themes: Vintage Typewriter, 8-Bit Arcade, ASMR Bubble
  if (CREATIVE_THEMES.includes(state.activeProfile)) {
    const t = state.activeProfile;
    if (isUpstroke) {
      // Avoid clipping the Typewriter Enter bell or Arcade coin ding on quick release
      if (code === "Enter" || code === "NumpadEnter") return null;
      return { soundId: `${t}_click_up`, pitch: 1.02, vol: 0.65, skipJitter: false };
    }
    if (code === "Space") return { soundId: `${t}_space_down`, pitch: 1.0, vol: 1.0, skipJitter: false };
    if (code === "Enter" || code === "NumpadEnter") return { soundId: `${t}_enter_down`, pitch: 1.0, vol: 1.0, skipJitter: t === "typewriter" || t === "arcade" };
    if (code === "Backspace") return { soundId: `${t}_backspace_down`, pitch: 1.0, vol: 1.0, skipJitter: false };

    // Subtle row-based droplet variation in Bubble mode
    let pitch = 1.0;
    if (t === "bubble") {
      const rowShifts = { r0: 1.15, r1: 1.06, r2: 1.0, r3: 0.94, r4: 0.88 };
      pitch = rowShifts[getKeyRow(code)] || 1.0;
    }
    return { soundId: `${t}_click_down`, pitch, vol: 1.0, skipJitter: false };
  }

  // 4. Metallic Profiles Fallback
  const suffix = isUpstroke ? "_up" : "_down";
  let soundId = `metallic_click${suffix}`;
  if (code === "Space") soundId = `metallic_space${suffix}`;
  else if (code === "Enter" || code === "NumpadEnter") soundId = `metallic_enter${suffix}`;
  else if (code === "Backspace") soundId = `metallic_backspace${suffix}`;
  else if (code.startsWith("Shift") || code.startsWith("Control") || code.startsWith("Alt") || code.startsWith("Meta")) {
    soundId = `metallic_modifier${suffix}`;
  }

  let pitch = isUpstroke ? 1.05 : 1.0;
  if (state.activeProfile === "heavy_anvil") pitch = isUpstroke ? 0.72 : 0.65;
  else if (state.activeProfile === "cyber_click") pitch = isUpstroke ? 1.55 : 1.45;

  return { soundId, pitch, vol: isUpstroke ? 0.7 : 1.0, skipJitter: false };
}

// Trigger Downstroke (Key Press)
function handleKeyDown(code, key) {
  if (state.activePressedKeys.has(code)) return;
  state.activePressedKeys.add(code);

  state.totalKeystrokes++;
  document.getElementById("stat-total-keys").textContent = state.totalKeystrokes;
  document.getElementById("stat-current-key").textContent = (key === " " ? "SPACE" : key.toUpperCase()) || code;

  updateTypingSpeed();

  const keyEl = document.querySelector(`.key[data-code="${code}"]`);
  if (keyEl) {
    keyEl.classList.add("pressed");
  }

  const pan = calculateSpatialPan(keyEl);
  updatePanDisplay(pan);

  // 1. Check if user set a custom voice/sound for this key
  if (state.keyMappings[code]) {
    const mapping = state.keyMappings[code];
    playSoundBuffer(mapping.bufferId, mapping.volume || 1.0, 1.0, pan);
    return;
  }

  // 2. Check if an Imported Community Mechvibes Pack is active
  if (state.activeProfile.startsWith("imported:")) {
    if (playImportedPackSound(state.activeProfile, code, false, pan)) return;
  }

  // 3. Play Built-in Theme Downstroke Sound
  const spec = resolveBuiltInAction(code, false);
  if (spec) {
    playSoundBuffer(spec.soundId, spec.vol, spec.pitch, pan, null, spec.skipJitter);
  }
}

// Trigger Upstroke (Key Release)
function handleKeyUp(code, key) {
  if (!state.activePressedKeys.has(code)) return;
  state.activePressedKeys.delete(code);

  const keyEl = document.querySelector(`.key[data-code="${code}"]`);
  if (keyEl) {
    keyEl.classList.remove("pressed");
  }

  if (state.enableDualAction) {
    if (state.keyMappings[code]) return;

    const pan = calculateSpatialPan(keyEl);

    if (state.activeProfile.startsWith("imported:")) {
      playImportedPackSound(state.activeProfile, code, true, pan);
      return;
    }

    const spec = resolveBuiltInAction(code, true);
    if (spec) {
      playSoundBuffer(spec.soundId, spec.vol, spec.pitch, pan, null, spec.skipJitter);
    }
  }
}

// Update 3D Stereo Pan Display Card
function updatePanDisplay(pan) {
  const panEl = document.getElementById("stat-stereo-pan");
  if (!panEl) return;

  if (!state.enableSpatialPan || Math.abs(pan) < 0.15) {
    panEl.textContent = "Center ⏺";
    panEl.style.color = "var(--text-primary)";
  } else if (pan < -0.15) {
    const pct = Math.round(Math.abs(pan) * 100);
    panEl.textContent = `Left ◀ ${pct}%`;
    panEl.style.color = "var(--accent-cyan)";
  } else {
    const pct = Math.round(pan * 100);
    panEl.textContent = `Right ▶ ${pct}%`;
    panEl.style.color = "var(--accent-cyan)";
  }
}

// Real-time WPM (Words Per Minute) & Combo Overdrive Calculator
function updateComboVisuals(wpm) {
  const wrapper = document.getElementById("keyboard-wrapper");
  const tierLabel = document.getElementById("combo-tier-label");
  const streakEl = document.getElementById("combo-streak-count");
  if (streakEl) streakEl.textContent = `${state.comboStreak}x`;
  if (!wrapper || !tierLabel) return;

  wrapper.classList.remove("tier-flow", "tier-hyper", "tier-godspeed");

  if (!state.enableComboFx || wpm === 0) {
    tierLabel.textContent = state.comboStreak > 0 ? "✨ Typing" : "⚡ Ready";
    return;
  }

  if (wpm >= 90) {
    wrapper.classList.add("tier-godspeed");
    tierLabel.textContent = "🚀 GODSPEED";
  } else if (wpm >= 60) {
    wrapper.classList.add("tier-hyper");
    tierLabel.textContent = "⚡ HYPER DRIVE";
  } else if (wpm >= 35) {
    wrapper.classList.add("tier-flow");
    tierLabel.textContent = "🔥 FLOW STATE";
  } else {
    tierLabel.textContent = "✨ Typing";
  }
}

function updateTypingSpeed() {
  const now = Date.now();
  state.keystrokeTimestamps.push(now);
  state.comboStreak++;

  const cutoff = now - 4000;
  while (state.keystrokeTimestamps.length > 0 && state.keystrokeTimestamps[0] < cutoff) {
    state.keystrokeTimestamps.shift();
  }

  const count = state.keystrokeTimestamps.length;
  const wpm = Math.round((count / 4.0) * 12);

  if (wpm > state.peakWpm) {
    state.peakWpm = wpm;
    const peakEl = document.getElementById("stat-peak-wpm");
    if (peakEl) peakEl.textContent = `Best: ${state.peakWpm}`;
  }

  const speedEl = document.getElementById("stat-typing-speed");
  if (speedEl) {
    speedEl.textContent = `${wpm} WPM`;
  }
  updateComboVisuals(wpm);
}

// Decay typing speed & combo streak smoothly when idle
setInterval(() => {
  if (state.keystrokeTimestamps.length > 0) {
    const now = Date.now();
    const cutoff = now - 3500;
    while (state.keystrokeTimestamps.length > 0 && state.keystrokeTimestamps[0] < cutoff) {
      state.keystrokeTimestamps.shift();
    }
    if (state.keystrokeTimestamps.length === 0) {
      state.comboStreak = 0;
      const speedEl = document.getElementById("stat-typing-speed");
      if (speedEl) speedEl.textContent = "0 WPM";
      updateComboVisuals(0);
    }
  }
}, 1000);

// LocalStorage Persistence
function saveSettings() {
  localStorage.setItem("keyvibes_settings", JSON.stringify({
    profile: state.userBaseProfile,
    volume: state.masterVolume,
    isMuted: state.isMuted,
    keyMappings: state.keyMappings,
    enableDualAction: state.enableDualAction,
    enableSpatialPan: state.enableSpatialPan,
    enableJitter: state.enableJitter,
    enableGameAutoMute: state.enableGameAutoMute,
    enableComboFx: state.enableComboFx,
    enableCloseToTray: state.enableCloseToTray,
    appRules: state.appRules,
    peakWpm: state.peakWpm,
  }));
  updateMappingCount();
}

function loadSettings() {
  const saved = localStorage.getItem("keyvibes_settings");
  if (!saved) return;
  try {
    const data = JSON.parse(saved);
    if (data.profile) {
      state.activeProfile = data.profile;
      state.userBaseProfile = data.profile;
    }
    if (data.volume !== undefined) state.masterVolume = data.volume;
    if (data.isMuted !== undefined) state.isMuted = data.isMuted;
    if (data.keyMappings) state.keyMappings = data.keyMappings;
    if (data.enableDualAction !== undefined) state.enableDualAction = data.enableDualAction;
    if (data.enableSpatialPan !== undefined) state.enableSpatialPan = data.enableSpatialPan;
    if (data.enableJitter !== undefined) state.enableJitter = data.enableJitter;
    if (data.enableGameAutoMute !== undefined) state.enableGameAutoMute = data.enableGameAutoMute;
    if (data.enableComboFx !== undefined) state.enableComboFx = data.enableComboFx;
    if (data.enableCloseToTray !== undefined) state.enableCloseToTray = data.enableCloseToTray;
    if (Array.isArray(data.appRules)) state.appRules = data.appRules;
    if (typeof data.peakWpm === "number") {
      state.peakWpm = data.peakWpm;
      const peakEl = document.getElementById("stat-peak-wpm");
      if (peakEl) peakEl.textContent = `Best: ${state.peakWpm}`;
    }

    const profileSel = document.getElementById("profile-select");
    if ([...profileSel.options].some(o => o.value === state.activeProfile)) {
      profileSel.value = state.activeProfile;
    }
    document.getElementById("master-volume").value = Math.round(state.masterVolume * 100);
    document.getElementById("volume-label").textContent = `${Math.round(state.masterVolume * 100)}%`;

    document.getElementById("toggle-dual-action").checked = state.enableDualAction;
    document.getElementById("toggle-spatial-pan").checked = state.enableSpatialPan;
    document.getElementById("toggle-jitter").checked = state.enableJitter;
    const gameAutoEl = document.getElementById("toggle-game-automute");
    if (gameAutoEl) gameAutoEl.checked = state.enableGameAutoMute;
    const comboFxEl = document.getElementById("toggle-combo-fx");
    if (comboFxEl) comboFxEl.checked = state.enableComboFx;
    const closeTrayEl = document.getElementById("toggle-close-tray");
    if (closeTrayEl) closeTrayEl.checked = state.enableCloseToTray;

    if (state.isMuted) {
      document.getElementById("btn-mute").classList.add("muted");
      document.getElementById("btn-mute").querySelector(".btn-text").textContent = "Unmute";
    }

    refreshKeyboardBadges();
  } catch (e) {
    console.error("Failed to load settings:", e);
  }
}

function updateMappingCount() {
  const count = Object.keys(state.keyMappings).length;
  const customStatEl = document.getElementById("stat-custom-keys");
  if (customStatEl) {
    customStatEl.textContent = `${count} key${count === 1 ? '' : 's'}`;
  }
}

function refreshKeyboardBadges() {
  document.querySelectorAll(".key").forEach((el) => {
    const code = el.getAttribute("data-code");
    if (state.keyMappings[code]) {
      el.classList.add("has-custom");
    } else {
      el.classList.remove("has-custom");
    }
  });
  updateMappingCount();
}

// Custom Key Mapping Modal Handlers
function openKeyModal(keyEl) {
  state.selectedKeyElement = keyEl;
  const code = keyEl.getAttribute("data-code");
  const keyLabel = keyEl.textContent.trim().split("\n")[0];

  document.getElementById("modal-key-name").textContent = `${keyLabel} (${code})`;
  const statusEl = document.getElementById("modal-current-status");
  const fileNameEl = document.getElementById("selected-file-name");
  const volumeSlider = document.getElementById("key-volume-slider");
  const volumeVal = document.getElementById("key-volume-val");

  document.querySelectorAll(".btn-preset").forEach(b => b.classList.remove("selected"));

  // Reset Voice Studio UI states
  const ttsInputEl = document.getElementById("tts-text-input");
  if (ttsInputEl) ttsInputEl.value = "";
  const ttsStatusEl = document.getElementById("tts-status-text");
  if (ttsStatusEl) {
    ttsStatusEl.textContent = "Enter a word and click Generate";
    ttsStatusEl.style.color = "var(--text-secondary)";
  }
  const micHintEl = document.getElementById("mic-hint");
  if (micHintEl) {
    micHintEl.textContent = "Click below to record your own voice clip (0.5s - 3s)";
    micHintEl.style.color = "var(--text-secondary)";
  }
  const btnPlayMicEl = document.getElementById("btn-play-mic");
  if (btnPlayMicEl) btnPlayMicEl.style.display = "none";
  const recTimerEl = document.getElementById("rec-timer");
  if (recTimerEl) recTimerEl.textContent = "00:00";
  const recBtnTextEl = document.getElementById("rec-btn-text");
  if (recBtnTextEl) recBtnTextEl.textContent = "Start Recording";

  // Reset tab to AI Voice Maker
  document.querySelectorAll(".tab-btn").forEach(b => b.classList.remove("active"));
  document.querySelectorAll(".tab-content").forEach(c => c.classList.remove("active"));
  const defaultTabBtn = document.querySelector('.tab-btn[data-tab="tab-tts"]');
  if (defaultTabBtn) defaultTabBtn.classList.add("active");
  const defaultTabContent = document.getElementById("tab-tts");
  if (defaultTabContent) defaultTabContent.classList.add("active");

  if (state.keyMappings[code]) {
    const mapping = state.keyMappings[code];
    statusEl.innerHTML = `Custom Voice/Audio Active: <strong class="badge-custom">${mapping.name}</strong>`;
    fileNameEl.textContent = mapping.name;
    volumeSlider.value = Math.round((mapping.volume || 1.0) * 100);
    volumeVal.textContent = `${volumeSlider.value}%`;
    state.pendingCustomAudio = { ...mapping };
  } else {
    statusEl.innerHTML = `Currently using: <span class="badge-default">Theme Default Sound</span>`;
    fileNameEl.textContent = "No custom file chosen";
    volumeSlider.value = 100;
    volumeVal.textContent = "100%";
    state.pendingCustomAudio = null;
  }

  document.getElementById("custom-key-modal").classList.add("open");
}

function closeKeyModal() {
  document.getElementById("custom-key-modal").classList.remove("open");
  state.selectedKeyElement = null;
  state.pendingCustomAudio = null;
}

// Initialize Event Listeners
window.addEventListener("DOMContentLoaded", async () => {
  await initSounds();
  loadSettings();

  // 1. KeyDown Listener (Fallback when global OS hook is not active)
  window.addEventListener("keydown", (e) => {
    if (state.globalHookActive) return;
    if (e.target.tagName === "INPUT" && e.target.type !== "range") return;
    getAudioContext();
    handleKeyDown(e.code, e.key);
  });

  // 2. KeyUp Listener (Fallback when global OS hook is not active)
  window.addEventListener("keyup", (e) => {
    if (state.globalHookActive) return;
    if (e.target.tagName === "INPUT" && e.target.type !== "range") return;
    handleKeyUp(e.code, e.key);
  });

  // 3. Acoustic Physics & Desktop UX Toggles
  document.getElementById("toggle-dual-action").addEventListener("change", (e) => {
    state.enableDualAction = e.target.checked;
    saveSettings();
  });

  document.getElementById("toggle-spatial-pan").addEventListener("change", (e) => {
    state.enableSpatialPan = e.target.checked;
    saveSettings();
  });

  document.getElementById("toggle-jitter").addEventListener("change", (e) => {
    state.enableJitter = e.target.checked;
    saveSettings();
  });

  document.getElementById("toggle-game-automute").addEventListener("change", (e) => {
    state.enableGameAutoMute = e.target.checked;
    saveSettings();
    evaluateActiveAppRules(state.activeApp);
  });

  document.getElementById("toggle-combo-fx").addEventListener("change", (e) => {
    state.enableComboFx = e.target.checked;
    saveSettings();
    if (!state.enableComboFx) updateComboVisuals(0);
  });

  document.getElementById("toggle-close-tray").addEventListener("change", (e) => {
    state.enableCloseToTray = e.target.checked;
    saveSettings();
    syncTraySetting(state.enableCloseToTray);
  });

  // Hide to System Tray Button
  const hideTrayBtn = document.getElementById("btn-hide-tray");
  if (hideTrayBtn) {
    hideTrayBtn.addEventListener("click", () => hideToSystemTray());
  }

  // 4. Click on Virtual Keyboard Keys
  document.querySelectorAll(".key").forEach((keyEl) => {
    keyEl.addEventListener("click", () => {
      getAudioContext();
      openKeyModal(keyEl);
    });
  });

  // 5. Profile Select
  document.getElementById("profile-select").addEventListener("change", (e) => {
    state.activeProfile = e.target.value;
    state.userBaseProfile = e.target.value;
    saveSettings();
    handleKeyDown("Space", " ");
    setTimeout(() => handleKeyUp("Space", " "), 100);
  });

  // 6. Master Volume
  const volumeSlider = document.getElementById("master-volume");
  volumeSlider.addEventListener("input", (e) => {
    state.masterVolume = parseInt(e.target.value, 10) / 100;
    document.getElementById("volume-label").textContent = `${e.target.value}%`;
    saveSettings();
  });

  // 7. Mute Button
  const muteBtn = document.getElementById("btn-mute");
  muteBtn.addEventListener("click", () => {
    toggleMuteState();
  });

  // 8. Reset All Mappings
  document.getElementById("btn-reset-mappings").addEventListener("click", () => {
    if (confirm("Reset all custom key voices to theme default?")) {
      state.keyMappings = {};
      saveSettings();
      refreshKeyboardBadges();
    }
  });

  // 9. Modal Actions
  document.getElementById("modal-close").addEventListener("click", closeKeyModal);
  document.getElementById("custom-key-modal").addEventListener("click", (e) => {
    if (e.target.id === "custom-key-modal") closeKeyModal();
  });

  // Studio Tabs Switching
  document.querySelectorAll(".tab-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".tab-btn").forEach((b) => b.classList.remove("active"));
      document.querySelectorAll(".tab-content").forEach((c) => c.classList.remove("active"));
      btn.classList.add("active");
      const targetId = btn.getAttribute("data-tab");
      const targetEl = document.getElementById(targetId);
      if (targetEl) targetEl.classList.add("active");
    });
  });

  // Tab 1: AI Voice Generator (TTS)
  const btnGenerateTTS = document.getElementById("btn-generate-tts");
  const ttsInput = document.getElementById("tts-text-input");
  const ttsVoice = document.getElementById("tts-voice-select");
  const ttsStatus = document.getElementById("tts-status-text");

  btnGenerateTTS.addEventListener("click", async () => {
    const text = ttsInput.value.trim();
    if (!text) {
      ttsStatus.textContent = "⚠️ Please enter a word or phrase first!";
      ttsStatus.style.color = "var(--accent-red)";
      ttsInput.focus();
      return;
    }

    const voice = ttsVoice.value;
    btnGenerateTTS.disabled = true;
    ttsStatus.textContent = "⏳ Generating AI neural voice...";
    ttsStatus.style.color = "var(--accent-cyan)";

    try {
      const resp = await fetch("/api/tts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text, voice }),
      });

      if (!resp.ok) throw new Error("TTS generation failed");
      const data = await resp.json();

      const customId = `tts_${Date.now()}`;
      await loadSoundToBuffer(customId, data.url);

      state.pendingCustomAudio = {
        bufferId: customId,
        name: data.name,
        volume: parseInt(document.getElementById("key-volume-slider").value, 10) / 100,
      };

      ttsStatus.textContent = `✅ Ready! Click "Bind to Key" to save.`;
      ttsStatus.style.color = "var(--accent-green)";

      // Play audio preview
      playSoundBuffer(customId, state.pendingCustomAudio.volume);
    } catch (err) {
      console.error(err);
      ttsStatus.textContent = "❌ Error generating voice. Check server connection.";
      ttsStatus.style.color = "var(--accent-red)";
    } finally {
      btnGenerateTTS.disabled = false;
    }
  });

  // Tab 2: In-App Microphone Recorder
  let mediaRecorder = null;
  let recordedChunks = [];
  let recordTimerInterval = null;
  let recordSeconds = 0;
  let lastRecordedBlobUrl = null;

  const btnToggleRecord = document.getElementById("btn-toggle-record");
  const recBtnText = document.getElementById("rec-btn-text");
  const micIconCircle = document.getElementById("mic-icon-circle");
  const recTimerEl = document.getElementById("rec-timer");
  const micHint = document.getElementById("mic-hint");
  const btnPlayMic = document.getElementById("btn-play-mic");

  btnToggleRecord.addEventListener("click", async () => {
    if (mediaRecorder && mediaRecorder.state === "recording") {
      mediaRecorder.stop();
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      recordedChunks = [];
      mediaRecorder = new MediaRecorder(stream);

      mediaRecorder.ondataavailable = (e) => {
        if (e.data.size > 0) recordedChunks.push(e.data);
      };

      mediaRecorder.onstop = async () => {
        stream.getTracks().forEach((track) => track.stop());
        clearInterval(recordTimerInterval);
        micIconCircle.classList.remove("recording");
        btnToggleRecord.classList.remove("recording");
        recBtnText.textContent = "Record Again";

        const audioBlob = new Blob(recordedChunks, { type: "audio/webm" });
        if (lastRecordedBlobUrl) URL.revokeObjectURL(lastRecordedBlobUrl);
        lastRecordedBlobUrl = URL.createObjectURL(audioBlob);

        const customId = `mic_${Date.now()}`;
        const arrayBuffer = await audioBlob.arrayBuffer();
        const ctx = getAudioContext();
        try {
          const audioBuffer = await ctx.decodeAudioData(arrayBuffer);
          state.audioBuffers[customId] = audioBuffer;

          state.pendingCustomAudio = {
            bufferId: customId,
            name: `🎙️ My Voice (${recordSeconds}s)`,
            volume: parseInt(document.getElementById("key-volume-slider").value, 10) / 100,
          };

          micHint.textContent = `✅ Recorded ${recordSeconds}s! Preview playing now.`;
          micHint.style.color = "var(--accent-green)";
          btnPlayMic.style.display = "inline-flex";

          playSoundBuffer(customId, state.pendingCustomAudio.volume);
        } catch (decErr) {
          console.warn("Decode error:", decErr);
          micHint.textContent = "Recorded, but decoding failed. Try a longer clip.";
          micHint.style.color = "var(--accent-red)";
        }
      };

      mediaRecorder.start();
      micIconCircle.classList.add("recording");
      btnToggleRecord.classList.add("recording");
      recBtnText.textContent = "Stop Recording";
      micHint.textContent = "🔴 Recording... speak your word now!";
      micHint.style.color = "#ff3366";

      recordSeconds = 0;
      recTimerEl.textContent = "00:00";
      recordTimerInterval = setInterval(() => {
        recordSeconds++;
        const s = recordSeconds < 10 ? `0${recordSeconds}` : recordSeconds;
        recTimerEl.textContent = `00:${s}`;
        if (recordSeconds >= 5) {
          mediaRecorder.stop();
        }
      }, 1000);

    } catch (err) {
      console.error("Mic access error:", err);
      micHint.textContent = "⚠️ Microphone access denied. Check system permissions.";
      micHint.style.color = "var(--accent-red)";
    }
  });

  btnPlayMic.addEventListener("click", () => {
    if (state.pendingCustomAudio) {
      playSoundBuffer(state.pendingCustomAudio.bufferId, state.pendingCustomAudio.volume || 1.0);
    }
  });

  // Browse File Button
  const fileInput = document.getElementById("custom-audio-input");
  document.getElementById("btn-browse-file").addEventListener("click", () => {
    fileInput.click();
  });

  fileInput.addEventListener("change", async (e) => {
    const file = e.target.files[0];
    if (!file) return;

    const fileUrl = URL.createObjectURL(file);
    const customId = `custom_${Date.now()}`;
    await loadSoundToBuffer(customId, fileUrl);

    state.pendingCustomAudio = {
      bufferId: customId,
      name: file.name,
      volume: parseInt(document.getElementById("key-volume-slider").value, 10) / 100,
    };

    document.getElementById("selected-file-name").textContent = file.name;
    document.querySelectorAll(".btn-preset").forEach(b => b.classList.remove("selected"));
    playSoundBuffer(customId, state.pendingCustomAudio.volume);
  });

  // Preset Buttons
  document.querySelectorAll(".btn-preset").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".btn-preset").forEach(b => b.classList.remove("selected"));
      btn.classList.add("selected");

      const preset = btn.getAttribute("data-preset");
      let bufferId = "voice_space";
      let name = `"Space!" (AI Voice)`;

      if (preset === "boom") {
        bufferId = "voice_boom";
        name = `"Boom!" (AI Voice)`;
      } else if (preset === "heavy_clank") {
        bufferId = "holypanda_press_space";
        name = "Holy Panda Space";
      }

      state.pendingCustomAudio = {
        bufferId,
        name,
        volume: parseInt(document.getElementById("key-volume-slider").value, 10) / 100,
      };

      document.getElementById("selected-file-name").textContent = name;
      playSoundBuffer(bufferId, state.pendingCustomAudio.volume);
    });
  });

  // Modal Volume Slider
  const keyVolSlider = document.getElementById("key-volume-slider");
  keyVolSlider.addEventListener("input", (e) => {
    document.getElementById("key-volume-val").textContent = `${e.target.value}%`;
    if (state.pendingCustomAudio) {
      state.pendingCustomAudio.volume = parseInt(e.target.value, 10) / 100;
    }
  });

  // Test Sound Button
  document.getElementById("btn-test-sound").addEventListener("click", () => {
    if (state.pendingCustomAudio) {
      playSoundBuffer(state.pendingCustomAudio.bufferId, state.pendingCustomAudio.volume || 1.0);
    } else {
      const code = state.selectedKeyElement.getAttribute("data-code");
      handleKeyDown(code, " ");
      setTimeout(() => handleKeyUp(code, " "), 80);
    }
  });

  // Clear Key Button
  document.getElementById("btn-clear-key").addEventListener("click", () => {
    if (!state.selectedKeyElement) return;
    const code = state.selectedKeyElement.getAttribute("data-code");
    delete state.keyMappings[code];
    saveSettings();
    refreshKeyboardBadges();
    closeKeyModal();
  });

  // Save Key Button
  document.getElementById("btn-save-key").addEventListener("click", () => {
    if (!state.selectedKeyElement || !state.pendingCustomAudio) {
      closeKeyModal();
      return;
    }
    const code = state.selectedKeyElement.getAttribute("data-code");
    state.keyMappings[code] = state.pendingCustomAudio;
    saveSettings();
    refreshKeyboardBadges();
    closeKeyModal();
  });

  // 10. Soundpack Importer Modal & Smart App Rules Wiring
  initImporterUI();
  initAppRulesUI();
  await loadImportedPacks();

  // Re-apply saved profile in case it was an imported community pack
  const savedCfg = localStorage.getItem("keyvibes_settings");
  if (savedCfg) {
    try {
      const parsed = JSON.parse(savedCfg);
      if (parsed.profile) {
        const sel = document.getElementById("profile-select");
        if ([...sel.options].some(o => o.value === parsed.profile)) {
          state.activeProfile = parsed.profile;
          state.userBaseProfile = parsed.profile;
          sel.value = parsed.profile;
        }
      }
    } catch (_) {}
  }

  // 11. Connect Global Hook, Tray & Active App Monitor (Tauri IPC or Python SSE)
  await connectDesktopBackend();
});

// ============================================================================
// Community Soundpack Importer (Mechvibes .zip via Python API or Pure-JS Fallback)
// ============================================================================

async function hydrateImportedPack(pack) {
  state.importedPacks[pack.id] = pack;
  const ctx = getAudioContext();

  if (pack.clientFiles) {
    // Loaded from IndexedDB pure-JS ZIP extraction
    if (pack.key_define_type === "single" && pack.sound) {
      const spriteId = `${pack.id}_sprite`;
      pack.spriteBufferId = spriteId;
      const buf = pack.clientFiles[pack.sound];
      if (buf && !state.audioBuffers[spriteId]) {
        state.audioBuffers[spriteId] = await ctx.decodeAudioData(buf.slice(0));
      }
    } else if (pack.defines) {
      const jobs = Object.entries(pack.defines).map(async ([k, relFile]) => {
        if (typeof relFile !== "string") return;
        const buf = pack.clientFiles[relFile];
        const bufId = `${pack.id}_file_${k}`;
        if (buf && !state.audioBuffers[bufId]) {
          state.audioBuffers[bufId] = await ctx.decodeAudioData(buf.slice(0));
        }
      });
      await Promise.all(jobs);
    }
    return;
  }

  // Loaded from disk via local HTTP server or bundled assets
  if (pack.key_define_type === "single" && pack.sound) {
    const spriteId = `${pack.id}_sprite`;
    pack.spriteBufferId = spriteId;
    await loadSoundToBuffer(spriteId, `${pack.baseUrl}/${pack.sound}`);
  } else if (pack.defines) {
    const loadedFiles = new Map();
    const jobs = Object.entries(pack.defines).map(async ([k, relFile]) => {
      if (typeof relFile !== "string") return;
      const bufId = `${pack.id}_file_${k}`;
      if (loadedFiles.has(relFile)) {
        state.audioBuffers[bufId] = state.audioBuffers[loadedFiles.get(relFile)];
        return;
      }
      loadedFiles.set(relFile, bufId);
      await loadSoundToBuffer(bufId, `${pack.baseUrl}/${relFile}`);
    });
    await Promise.all(jobs);
  }
}

async function loadImportedPacks() {
  let serverPacks = [];
  try {
    const resp = await fetch("/api/packs");
    if (resp.ok) {
      const data = await resp.json();
      serverPacks = data.packs || [];
    }
  } catch (_) {
    // Fallback to static manifest.json for Tauri standalone mode
    try {
      const mResp = await fetch("sounds/imported/manifest.json");
      if (mResp.ok) {
        const mData = await mResp.json();
        serverPacks = mData.packs || [];
      }
    } catch (_) {}
  }

  const localPacks = await idbGetAllPacks();
  state.importedPacks = {};

  const combined = [...serverPacks];
  for (const lp of localPacks) {
    if (!combined.some(p => p.id === lp.id)) combined.push(lp);
  }

  await Promise.all(combined.map(hydrateImportedPack));
  renderImportedPacks();
}

function renderImportedPacks() {
  const group = document.getElementById("imported-packs-group");
  const listEl = document.getElementById("imported-packs-list");
  if (!group || !listEl) return;

  const packs = Object.values(state.importedPacks);
  group.innerHTML = "";
  listEl.innerHTML = "";

  if (packs.length === 0) {
    group.style.display = "none";
    listEl.innerHTML = `<p class="empty-packs-msg">No community packs imported yet. Drop a .zip above to add one!</p>`;
    return;
  }

  group.style.display = "";
  for (const pack of packs) {
    // Add to profile dropdown
    const opt = document.createElement("option");
    opt.value = pack.id;
    opt.textContent = `📦 ${pack.name}`;
    group.appendChild(opt);

    // Add to Pack Importer list
    const item = document.createElement("div");
    item.className = "imported-pack-item";
    const defineCount = Object.keys(pack.defines || {}).length;
    item.innerHTML = `
      <div class="pack-meta">
        <span class="pack-title">📦 ${escapeHtml(pack.name)}</span>
        <span class="pack-sub">${pack.key_define_type === "single" ? "Sprite Audio" : "Multi-file"} • ${defineCount} mapped keys</span>
      </div>
      <div class="pack-actions">
        <button class="btn-primary btn-xs btn-use-pack">Use Pack</button>
        <button class="btn-danger btn-xs btn-del-pack">Delete</button>
      </div>
    `;

    item.querySelector(".btn-use-pack").addEventListener("click", () => {
      state.activeProfile = pack.id;
      document.getElementById("profile-select").value = pack.id;
      saveSettings();
      document.getElementById("pack-importer-modal").classList.remove("open");
      handleKeyDown("Space", " ");
      setTimeout(() => handleKeyUp("Space", " "), 100);
    });

    item.querySelector(".btn-del-pack").addEventListener("click", async () => {
      await deleteImportedPack(pack);
    });

    listEl.appendChild(item);
  }
}

async function deleteImportedPack(pack) {
  if (pack.clientFiles) {
    await idbDeletePack(pack.id);
  } else {
    try {
      await fetch("/api/delete-pack", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ slug: pack.slug }),
      });
    } catch (_) {}
  }

  if (state.activeProfile === pack.id) {
    state.activeProfile = "holypanda";
    document.getElementById("profile-select").value = "holypanda";
    saveSettings();
  }
  await loadImportedPacks();
}

function escapeHtml(str) {
  return String(str).replace(/[&<>"']/g, (m) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[m]));
}

function arrayBufferToBase64(buffer) {
  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x8000;
  const parts = [];
  for (let i = 0; i < bytes.length; i += chunkSize) {
    parts.push(String.fromCharCode.apply(null, bytes.subarray(i, i + chunkSize)));
  }
  return btoa(parts.join(""));
}

function initImporterUI() {
  const modal = document.getElementById("pack-importer-modal");
  const openBtn = document.getElementById("btn-open-importer");
  const closeBtn = document.getElementById("importer-close");
  const dropZone = document.getElementById("pack-drop-zone");
  const zipInput = document.getElementById("pack-zip-input");
  const browseBtn = document.getElementById("btn-browse-zip");
  const statusEl = document.getElementById("import-status-text");

  if (!modal || !openBtn) return;

  openBtn.addEventListener("click", () => {
    statusEl.textContent = "";
    modal.classList.add("open");
  });

  closeBtn.addEventListener("click", () => modal.classList.remove("open"));
  modal.addEventListener("click", (e) => {
    if (e.target.id === "pack-importer-modal") modal.classList.remove("open");
  });

  browseBtn.addEventListener("click", () => zipInput.click());
  zipInput.addEventListener("change", (e) => {
    if (e.target.files[0]) handleZipImport(e.target.files[0]);
    zipInput.value = "";
  });

  dropZone.addEventListener("dragover", (e) => {
    e.preventDefault();
    dropZone.classList.add("dragover");
  });
  dropZone.addEventListener("dragleave", () => dropZone.classList.remove("dragover"));
  dropZone.addEventListener("drop", (e) => {
    e.preventDefault();
    dropZone.classList.remove("dragover");
    const file = e.dataTransfer.files[0];
    if (file) handleZipImport(file);
  });

  async function handleZipImport(file) {
    if (!file.name.toLowerCase().endsWith(".zip")) {
      statusEl.textContent = "⚠️ Please select a .zip soundpack file.";
      statusEl.style.color = "var(--accent-red)";
      return;
    }

    statusEl.textContent = `⏳ Importing "${file.name}"...`;
    statusEl.style.color = "var(--accent-cyan)";

    try {
      const arrBuf = await file.arrayBuffer();
      let importedPack = null;

      // 1. Try local Python server API (persists extracted files to disk)
      try {
        const resp = await fetch("/api/import-pack", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            filename: file.name,
            data_base64: arrayBufferToBase64(arrBuf),
          }),
        });
        if (resp.ok) {
          const res = await resp.json();
          importedPack = res.pack;
        } else if (resp.status === 400) {
          const errData = await resp.json();
          throw new Error(errData.message || "Invalid Mechvibes soundpack ZIP.");
        }
      } catch (serverErr) {
        // Re-throw validation errors; otherwise fall back to client-side ZIP extraction
        if (serverErr.message && !serverErr.message.includes("Failed to fetch")) {
          throw serverErr;
        }
      }

      // 2. Client-side pure-JS fallback (for standalone Tauri .exe)
      if (!importedPack) {
        importedPack = await extractMechvibesZipClientSide(arrBuf, file.name);
        await idbSavePack(importedPack);
      }

      await loadImportedPacks();
      state.activeProfile = importedPack.id;
      document.getElementById("profile-select").value = importedPack.id;
      saveSettings();

      statusEl.textContent = `✅ Imported & activated "${importedPack.name}"! Start typing to hear it.`;
      statusEl.style.color = "var(--accent-green)";

      handleKeyDown("Space", " ");
      setTimeout(() => handleKeyUp("Space", " "), 100);
    } catch (err) {
      console.error("ZIP import failed:", err);
      statusEl.textContent = `❌ ${err.message || "Failed to import soundpack."}`;
      statusEl.style.color = "var(--accent-red)";
    }
  }
}

// Pure-JS ZIP parser using browser native DecompressionStream('deflate-raw')
async function extractMechvibesZipClientSide(arrayBuffer, fallbackName) {
  const bytes = new Uint8Array(arrayBuffer);
  const view = new DataView(arrayBuffer);

  // Locate End of Central Directory (0x06054b50)
  let eocdOffset = -1;
  for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 65557); i--) {
    if (view.getUint32(i, true) === 0x06054b50) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset === -1) throw new Error("Invalid ZIP archive.");

  const cdCount = view.getUint16(eocdOffset + 10, true);
  let cdOffset = view.getUint32(eocdOffset + 16, true);
  const decoder = new TextDecoder("utf-8");
  const entries = {};

  for (let i = 0; i < cdCount; i++) {
    if (view.getUint32(cdOffset, true) !== 0x02014b50) break;
    const method = view.getUint16(cdOffset + 10, true);
    const compSize = view.getUint32(cdOffset + 20, true);
    const nameLen = view.getUint16(cdOffset + 28, true);
    const extraLen = view.getUint16(cdOffset + 30, true);
    const commentLen = view.getUint16(cdOffset + 32, true);
    const localHeaderOffset = view.getUint32(cdOffset + 42, true);
    const name = decoder.decode(bytes.subarray(cdOffset + 46, cdOffset + 46 + nameLen)).replace(/\\/g, "/");
    cdOffset += 46 + nameLen + extraLen + commentLen;

    if (name.endsWith("/") || name.includes("__MACOSX")) continue;

    const lfhNameLen = view.getUint16(localHeaderOffset + 26, true);
    const lfhExtraLen = view.getUint16(localHeaderOffset + 28, true);
    const dataStart = localHeaderOffset + 30 + lfhNameLen + lfhExtraLen;
    const compressedSlice = bytes.subarray(dataStart, dataStart + compSize);

    let rawData;
    if (method === 0) {
      rawData = compressedSlice.slice().buffer;
    } else if (method === 8 && typeof DecompressionStream !== "undefined") {
      const ds = new DecompressionStream("deflate-raw");
      rawData = await new Response(new Blob([compressedSlice]).stream().pipeThrough(ds)).arrayBuffer();
    } else {
      throw new Error(`Unsupported ZIP compression method (${method}).`);
    }
    entries[name] = rawData;
  }

  const cfgKey = Object.keys(entries).find(k => k === "config.json" || k.endsWith("/config.json"));
  if (!cfgKey) throw new Error("Missing config.json inside ZIP.");

  const prefix = cfgKey.slice(0, cfgKey.length - "config.json".length);
  const cfg = JSON.parse(decoder.decode(entries[cfgKey]));
  if (!cfg.defines) throw new Error("Invalid Mechvibes config.json: missing defines.");

  const clientFiles = {};
  for (const [k, buf] of Object.entries(entries)) {
    if (k.startsWith(prefix)) {
      clientFiles[k.slice(prefix.length)] = buf;
    }
  }

  const name = cfg.name || fallbackName.replace(/\.zip$/i, "");
  const slug = name.toLowerCase().replace(/[^a-z0-9_-]+/g, "_").replace(/^_|_$/g, "").slice(0, 48) || `pack_${Date.now()}`;

  return {
    id: `imported:${slug}`,
    slug,
    name,
    key_define_type: cfg.key_define_type || "single",
    sound: cfg.sound || "",
    defines: cfg.defines,
    clientFiles,
  };
}

// IndexedDB Persistence for Client-Side Imported Packs
function openPacksDB() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open("keyvibes_packs_db", 1);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains("packs")) {
        req.result.createObjectStore("packs", { keyPath: "id" });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function idbSavePack(pack) {
  const db = await openPacksDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction("packs", "readwrite");
    tx.objectStore("packs").put(pack);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function idbGetAllPacks() {
  try {
    const db = await openPacksDB();
    return await new Promise((resolve) => {
      const tx = db.transaction("packs", "readonly");
      const req = tx.objectStore("packs").getAll();
      req.onsuccess = () => resolve(req.result || []);
      req.onerror = () => resolve([]);
    });
  } catch (_) {
    return [];
  }
}

async function idbDeletePack(id) {
  try {
    const db = await openPacksDB();
    await new Promise((resolve) => {
      const tx = db.transaction("packs", "readwrite");
      tx.objectStore("packs").delete(id);
      tx.oncomplete = () => resolve();
    });
  } catch (_) {}
}

// ============================================================================
// Option 4: Global Background Hook, System Tray, App Rules & Mute Hotkey
// ============================================================================

function toggleMuteState() {
  state.isMuted = !state.isMuted;
  const muteBtn = document.getElementById("btn-mute");
  if (muteBtn) {
    muteBtn.classList.toggle("muted", state.isMuted);
    muteBtn.querySelector(".btn-text").textContent = state.isMuted ? "Unmute" : "Mute";
  }
  saveSettings();
}

async function hideToSystemTray() {
  if (window.__TAURI__ && window.__TAURI__.core) {
    try {
      await window.__TAURI__.core.invoke("hide_to_tray");
      return;
    } catch (_) {}
  }
  try {
    await fetch("/api/window/hide", { method: "POST" });
  } catch (_) {}
}

async function syncTraySetting(enabled) {
  if (window.__TAURI__ && window.__TAURI__.core) {
    try {
      await window.__TAURI__.core.invoke("set_minimize_to_tray", { enabled });
      return;
    } catch (_) {}
  }
  try {
    await fetch("/api/window/tray-setting", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ minimizeToTray: enabled }),
    });
  } catch (_) {}
}

function evaluateActiveAppRules(appInfo) {
  if (!appInfo) return;
  state.activeApp = appInfo;

  const proc = appInfo.processName || "";
  const lower = proc.toLowerCase();
  const isSelfWindow = lower === "tauri-app.exe" || lower === "keyvibes.exe" || lower === "python.exe" || lower === "pythonw.exe";

  const rulesProcEl = document.getElementById("rules-current-proc");
  if (rulesProcEl) {
    rulesProcEl.textContent = proc ? `${proc}${appInfo.isFullscreen ? " (Fullscreen)" : ""}` : "Desktop / Unknown";
  }

  const badgeEl = document.getElementById("active-app-badge");

  // Keep current profile & sound active while interacting with KeyVibes UI itself
  if (isSelfWindow) {
    state.autoMutedByApp = false;
    if (badgeEl) {
      badgeEl.classList.remove("auto-muted");
      badgeEl.textContent = "🖥️ App: KeyVibes";
    }
    return;
  }

  // 1. Check user's custom per-app rules
  const matchedRule = state.appRules.find((r) => {
    const pattern = (r.process || "").trim().toLowerCase();
    return pattern && lower.includes(pattern);
  });

  if (matchedRule) {
    if (matchedRule.action === "__mute__") {
      state.autoMutedByApp = true;
      if (badgeEl) {
        badgeEl.classList.add("auto-muted");
        badgeEl.textContent = `🔇 Rule Muted (${proc})`;
      }
      return;
    }

    // Rule switches active profile automatically
    state.autoMutedByApp = false;
    const sel = document.getElementById("profile-select");
    if (sel && [...sel.options].some((o) => o.value === matchedRule.action)) {
      state.activeProfile = matchedRule.action;
      sel.value = matchedRule.action;
    }
    if (badgeEl) {
      badgeEl.classList.remove("auto-muted");
      badgeEl.textContent = `⚡ ${proc} → ${matchedRule.action}`;
    }
    return;
  }

  // Restore base profile if no per-app rule matched
  if (state.activeProfile !== state.userBaseProfile) {
    const sel = document.getElementById("profile-select");
    if (sel && [...sel.options].some((o) => o.value === state.userBaseProfile)) {
      state.activeProfile = state.userBaseProfile;
      sel.value = state.userBaseProfile;
    }
  }

  // 2. Check Game Auto-Mute (Fullscreen non-desktop apps or known game executables)
  const isKnownGame = KNOWN_GAME_PROCESSES.some((g) => lower.includes(g));
  if (state.enableGameAutoMute && (appInfo.isFullscreen || isKnownGame)) {
    state.autoMutedByApp = true;
    if (badgeEl) {
      badgeEl.classList.add("auto-muted");
      badgeEl.textContent = `🎮 Game Auto-Muted (${proc || "Fullscreen"})`;
    }
    return;
  }

  state.autoMutedByApp = false;
  if (badgeEl) {
    badgeEl.classList.remove("auto-muted");
    badgeEl.textContent = `🖥️ App: ${proc || "Desktop"}`;
  }
}

function initAppRulesUI() {
  const modal = document.getElementById("app-rules-modal");
  const openBtn = document.getElementById("btn-open-app-rules");
  const closeBtn = document.getElementById("app-rules-close");
  const procInput = document.getElementById("rule-process-input");
  const actionSelect = document.getElementById("rule-action-select");
  const addBtn = document.getElementById("btn-add-app-rule");

  if (!modal || !openBtn) return;

  openBtn.addEventListener("click", () => {
    renderAppRulesList();
    modal.classList.add("open");
  });
  closeBtn.addEventListener("click", () => modal.classList.remove("open"));
  modal.addEventListener("click", (e) => {
    if (e.target.id === "app-rules-modal") modal.classList.remove("open");
  });

  document.querySelectorAll(".btn-app-chip").forEach((chip) => {
    chip.addEventListener("click", () => {
      procInput.value = chip.getAttribute("data-proc") || "";
    });
  });

  addBtn.addEventListener("click", () => {
    const proc = procInput.value.trim();
    const action = actionSelect.value;
    if (!proc) {
      procInput.focus();
      return;
    }
    // Replace existing rule for same process or append
    state.appRules = state.appRules.filter((r) => r.process.toLowerCase() !== proc.toLowerCase());
    state.appRules.push({ process: proc, action });
    procInput.value = "";
    saveSettings();
    renderAppRulesList();
    evaluateActiveAppRules(state.activeApp);
  });

  renderAppRulesList();
}

function renderAppRulesList() {
  const listEl = document.getElementById("app-rules-list");
  if (!listEl) return;

  listEl.innerHTML = "";
  if (state.appRules.length === 0) {
    listEl.innerHTML = `<p class="empty-packs-msg">No custom app rules yet. Add one above!</p>`;
    return;
  }

  for (const rule of state.appRules) {
    const item = document.createElement("div");
    item.className = "imported-pack-item";
    const actionLabel = rule.action === "__mute__" ? "🔇 Auto-Mute" : `🎹 Switch to ${rule.action}`;
    item.innerHTML = `
      <div class="pack-meta">
        <span class="pack-title">${escapeHtml(rule.process)}</span>
        <span class="pack-sub">${escapeHtml(actionLabel)}</span>
      </div>
      <div class="pack-actions">
        <button class="btn-danger btn-xs btn-del-rule">Remove</button>
      </div>
    `;
    item.querySelector(".btn-del-rule").addEventListener("click", () => {
      state.appRules = state.appRules.filter((r) => r.process !== rule.process);
      saveSettings();
      renderAppRulesList();
      evaluateActiveAppRules(state.activeApp);
    });
    listEl.appendChild(item);
  }
}

async function connectDesktopBackend() {
  const statusBadge = document.getElementById("engine-status");

  // 1. Tauri Native Rust Backend
  if (window.__TAURI__ && window.__TAURI__.core) {
    try {
      const hookActive = await window.__TAURI__.core.invoke("is_global_hook_active");
      if (hookActive) state.globalHookActive = true;
      await window.__TAURI__.core.invoke("set_minimize_to_tray", { enabled: state.enableCloseToTray });

      if (statusBadge) {
        statusBadge.innerHTML = `<span class="status-dot"></span> ${hookActive ? "Global Hook + Tray Active" : "Tauri Native Bridge Active"}`;
      }

      if (window.__TAURI__.event) {
        window.__TAURI__.event.listen("os-key-down", (event) => {
          getAudioContext();
          handleKeyDown(event.payload.code, event.payload.key);
        });
        window.__TAURI__.event.listen("os-key-up", (event) => {
          handleKeyUp(event.payload.code, event.payload.key);
        });
        window.__TAURI__.event.listen("global-toggle-mute", () => {
          toggleMuteState();
        });
        window.__TAURI__.event.listen("active-app-changed", (event) => {
          evaluateActiveAppRules(event.payload);
        });
      }

      const activeApp = await window.__TAURI__.core.invoke("get_active_app");
      evaluateActiveAppRules(activeApp);
      return;
    } catch (err) {
      console.warn("Tauri backend init error:", err);
    }
  }

  // 2. Python Desktop Server (run_desktop.py) SSE Stream
  try {
    await syncTraySetting(state.enableCloseToTray);

    const es = new EventSource("/api/events");
    es.addEventListener("connected", (e) => {
      try {
        const data = JSON.parse(e.data);
        if (data.globalHook) {
          state.globalHookActive = true;
          if (statusBadge) {
            statusBadge.innerHTML = `<span class="status-dot"></span> Global Hook + Tray Active`;
          }
        }
      } catch (_) {}
    });

    es.addEventListener("os-key-down", (e) => {
      const d = JSON.parse(e.data);
      getAudioContext();
      handleKeyDown(d.code, d.key);
    });

    es.addEventListener("os-key-up", (e) => {
      const d = JSON.parse(e.data);
      handleKeyUp(d.code, d.key);
    });

    es.addEventListener("global-toggle-mute", () => {
      toggleMuteState();
    });

    es.addEventListener("active-app-changed", (e) => {
      evaluateActiveAppRules(JSON.parse(e.data));
    });

    const resp = await fetch("/api/active-app");
    if (resp.ok) {
      const info = await resp.json();
      if (info.globalHook) state.globalHookActive = true;
      if (info.activeApp) evaluateActiveAppRules(info.activeApp);
    }
  } catch (_) {
    // Running pure static in browser without local server
  }
}
