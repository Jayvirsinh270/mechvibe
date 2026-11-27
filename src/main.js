// KeyVibes — Mechanical Keyboard Sound & Voice Studio
// Features: Acoustic Physics, Switch Lab DSP, 3D Skins & Ripples, Smart Shortcut/Word Triggers,
//           Voice Studio (AI TTS + Mic), Mechvibes ZIP Importer, Global Hook, Tray & Mini HUD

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

// C Major Pentatonic semitone offsets relative to C4 for Lo-Fi Musical Piano mode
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

const DSP_PRESETS = {
  stock: { thockDb: 0, lubeHz: 20000, presenceDb: 0, reverbPct: 0, label: "Stock DSP" },
  lubed: { thockDb: 5, lubeHz: 6500, presenceDb: -2, reverbPct: 8, label: "Krytox Lubed" },
  marble: { thockDb: 9, lubeHz: 5000, presenceDb: 2, reverbPct: 16, label: "Marble Thock" },
  aluminum: { thockDb: 3, lubeHz: 14000, presenceDb: 5, reverbPct: 26, label: "Aluminum Echo" },
};

const DEFAULT_WORD_TRIGGERS = [
  { word: "boom", soundId: "voice_boom", label: '💥 "Boom!" (Voice)' },
  { word: "gg", soundId: "arcade_enter_down", label: "🪙 8-Bit Coin Ding" },
];

// Application State
const state = {
  activeProfile: "holypanda",
  userBaseProfile: "holypanda",
  boardSkin: "obsidian",
  masterVolume: 0.85,
  isMuted: false,
  autoMutedByApp: false,
  totalKeystrokes: 0,
  keyMappings: {},
  audioBuffers: {},
  importedPacks: {},
  selectedKeyElement: null,
  pendingCustomAudio: null,

  // Acoustic Realism Settings
  enableDualAction: true,
  enableSpatialPan: true,
  enableJitter: true,

  // Switch Lab DSP Parameters
  dsp: { ...DSP_PRESETS.stock },

  // Smart Shortcut & Word Triggers
  enableShortcutChimes: true,
  enableWordTriggers: true,
  wordTriggers: [...DEFAULT_WORD_TRIGGERS],
  wordBuffer: "",
  lastCharTime: 0,
  capsLockOn: false,

  // Desktop UX & Background Power Settings
  enableGameAutoMute: true,
  enableComboFx: true,
  enableCloseToTray: true,
  miniHudActive: false,
  appRules: [],
  activeApp: { processName: "", isFullscreen: false },
  globalHookActive: false,

  // Active Key States & Telemetry
  activePressedKeys: new Set(),
  keystrokeTimestamps: [],
  comboStreak: 0,
  peakWpm: 0,
  castHistory: [],
};

// ============================================================================
// Web Audio Engine + Switch Lab DSP Chain + 60fps Analyser
// ============================================================================
let audioCtx = null;
let dspNodes = null;

function createDeskImpulseBuffer(ctx) {
  const rate = ctx.sampleRate;
  const length = Math.floor(rate * 0.28);
  const impulse = ctx.createBuffer(2, length, rate);
  for (let ch = 0; ch < 2; ch++) {
    const data = impulse.getChannelData(ch);
    for (let i = 0; i < length; i++) {
      const env = Math.pow(1 - i / length, 3.2);
      data[i] = (Math.random() * 2 - 1) * env * 0.65;
    }
  }
  return impulse;
}

function getAudioContext() {
  if (!audioCtx) {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    audioCtx = new AudioContextClass();
  }
  if (audioCtx.state === "suspended") {
    audioCtx.resume();
  }
  if (!dspNodes) {
    const input = audioCtx.createGain();
    const lowShelf = audioCtx.createBiquadFilter();
    lowShelf.type = "lowshelf";
    lowShelf.frequency.value = 180;

    const peaking = audioCtx.createBiquadFilter();
    peaking.type = "peaking";
    peaking.frequency.value = 3800;
    peaking.Q.value = 1.1;

    const lowPass = audioCtx.createBiquadFilter();
    lowPass.type = "lowpass";
    lowPass.frequency.value = 20000;
    lowPass.Q.value = 0.7;

    const dryGain = audioCtx.createGain();
    dryGain.gain.value = 1.0;

    const convolver = audioCtx.createConvolver();
    convolver.buffer = createDeskImpulseBuffer(audioCtx);

    const wetGain = audioCtx.createGain();
    wetGain.gain.value = 0.0;

    const analyser = audioCtx.createAnalyser();
    analyser.fftSize = 128;
    analyser.smoothingTimeConstant = 0.72;

    input.connect(lowShelf);
    lowShelf.connect(peaking);
    peaking.connect(lowPass);

    lowPass.connect(dryGain);
    dryGain.connect(analyser);

    lowPass.connect(convolver);
    convolver.connect(wetGain);
    wetGain.connect(analyser);

    analyser.connect(audioCtx.destination);

    dspNodes = { input, lowShelf, peaking, lowPass, dryGain, wetGain, analyser };
    applyDspToNodes();
  }
  return audioCtx;
}

function applyDspToNodes() {
  if (!dspNodes || !audioCtx) return;
  const now = audioCtx.currentTime;
  dspNodes.lowShelf.gain.setTargetAtTime(state.dsp.thockDb, now, 0.015);
  dspNodes.peaking.gain.setTargetAtTime(state.dsp.presenceDb, now, 0.015);
  dspNodes.lowPass.frequency.setTargetAtTime(state.dsp.lubeHz, now, 0.015);
  const wet = Math.max(0, Math.min(0.45, state.dsp.reverbPct / 100));
  dspNodes.wetGain.gain.setTargetAtTime(wet, now, 0.015);
  dspNodes.dryGain.gain.setTargetAtTime(1.0 - wet * 0.25, now, 0.015);
}

function updateDspBadge() {
  const pill = document.getElementById("dsp-status-pill");
  if (!pill) return;
  const d = state.dsp;
  const isStock = d.thockDb === 0 && d.lubeHz >= 19500 && d.presenceDb === 0 && d.reverbPct === 0;
  pill.textContent = isStock ? "🎛️ Stock DSP" : `🎛️ ${d.label || "Custom Mod"}`;
}

// Live 60fps Spectrum Visualizer
function startVisualizerLoop() {
  const mainCanvas = document.getElementById("audio-visualizer");
  const miniCanvas = document.getElementById("mini-visualizer");
  let dataArray = null;

  function drawCanvas(canvas, barCount) {
    if (!canvas) return;
    const ctx2d = canvas.getContext("2d");
    const w = canvas.width;
    const h = canvas.height;
    ctx2d.clearRect(0, 0, w, h);

    if (!dspNodes || !dspNodes.analyser) {
      // Idle resting equalizer ticks
      const gap = 3;
      const barW = Math.max(2, (w - gap * (barCount - 1)) / barCount);
      for (let i = 0; i < barCount; i++) {
        const barH = 4 + Math.sin(i * 0.55) * 2 + 2;
        ctx2d.fillStyle = "rgba(0, 240, 255, 0.28)";
        ctx2d.fillRect(i * (barW + gap), h - barH, barW, barH);
      }
      return;
    }

    const analyser = dspNodes.analyser;
    if (!dataArray || dataArray.length !== analyser.frequencyBinCount) {
      dataArray = new Uint8Array(analyser.frequencyBinCount);
    }
    analyser.getByteFrequencyData(dataArray);

    const step = Math.max(1, Math.floor(dataArray.length / barCount));
    const gap = 3;
    const barW = Math.max(2, (w - gap * (barCount - 1)) / barCount);

    for (let i = 0; i < barCount; i++) {
      const val = dataArray[i * step] || 0;
      const norm = val / 255;
      const barH = Math.max(3, norm * (h - 4));
      const x = i * (barW + gap);
      const y = h - barH;

      const grad = ctx2d.createLinearGradient(0, y, 0, h);
      grad.addColorStop(0, norm > 0.6 ? "#ff3366" : "#00f0ff");
      grad.addColorStop(1, "#0077ff");
      ctx2d.fillStyle = grad;
      ctx2d.fillRect(x, y, barW, barH);
    }
  }

  function tick() {
    if (state.miniHudActive) {
      drawCanvas(miniCanvas, 16);
    } else {
      drawCanvas(mainCanvas, 32);
    }
    requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);
}

// ============================================================================
// Sound Loading & Playback
// ============================================================================
async function loadSoundToBuffer(id, url) {
  try {
    const ctx = getAudioContext();
    const response = await fetch(url);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const arrayBuffer = await response.arrayBuffer();
    state.audioBuffers[id] = await ctx.decodeAudioData(arrayBuffer);
  } catch (err) {
    console.warn(`Failed to pre-load sound ${id} from ${url}:`, err);
  }
}

async function initSounds() {
  const promises = [];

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

  for (const part of ["click", "space", "enter", "backspace", "modifier"]) {
    promises.push(loadSoundToBuffer(`metallic_${part}_down`, `sounds/metallic/${part}_down.wav`));
    promises.push(loadSoundToBuffer(`metallic_${part}_up`, `sounds/metallic/${part}_up.wav`));
  }

  promises.push(loadSoundToBuffer("voice_space", "sounds/voices/space_voice.wav"));
  promises.push(loadSoundToBuffer("voice_boom", "sounds/voices/boom.wav"));

  await Promise.all(promises);
}

function calculateSpatialPan(keyElement) {
  if (!state.enableSpatialPan || !keyElement) return 0.0;
  const keyboardEl = document.getElementById("visual-keyboard");
  if (!keyboardEl) return 0.0;
  const kbRect = keyboardEl.getBoundingClientRect();
  const keyRect = keyElement.getBoundingClientRect();
  if (kbRect.width === 0) return 0.0;
  const rel = ((keyRect.left + keyRect.width / 2) - (kbRect.left + kbRect.width / 2)) / (kbRect.width / 2);
  return Math.max(-0.85, Math.min(0.85, rel * 0.85));
}

function getKeyRow(code) {
  if (code.startsWith("Digit") || code === "Backquote" || code === "Minus" || code === "Equal") return "r0";
  if (["KeyQ", "KeyW", "KeyE", "KeyR", "KeyT", "KeyY", "KeyU", "KeyI", "KeyO", "KeyP", "BracketLeft", "BracketRight", "Backslash", "Tab"].includes(code)) return "r1";
  if (["KeyA", "KeyS", "KeyD", "KeyF", "KeyG", "KeyH", "KeyJ", "KeyK", "KeyL", "Semicolon", "Quote", "CapsLock"].includes(code)) return "r2";
  if (["KeyZ", "KeyX", "KeyC", "KeyV", "KeyB", "KeyN", "KeyM", "Comma", "Period", "Slash", "ShiftLeft", "ShiftRight"].includes(code)) return "r3";
  return "r4";
}

function playSoundBuffer(bufferId, volumeMultiplier = 1.0, pitchShift = 1.0, panX = 0.0, sliceOpts = null, skipJitter = false) {
  if (state.isMuted || state.autoMutedByApp || state.masterVolume <= 0) return;

  const buffer = state.audioBuffers[bufferId] || state.audioBuffers["holypanda_press_r2"] || state.audioBuffers["metallic_click_down"];
  if (!buffer) return;

  const ctx = getAudioContext();
  const source = ctx.createBufferSource();
  source.buffer = buffer;

  let finalPitch = pitchShift;
  let finalVol = volumeMultiplier;
  if (state.enableJitter && !skipJitter) {
    finalPitch *= 1.0 + (Math.random() - 0.5) * 0.05;
    finalVol *= 1.0 + (Math.random() - 0.5) * 0.07;
  }
  source.playbackRate.value = finalPitch;

  const gainNode = ctx.createGain();
  gainNode.gain.value = Math.max(0.0, Math.min(1.5, state.masterVolume * finalVol));
  source.connect(gainNode);

  const destinationNode = dspNodes ? dspNodes.input : ctx.destination;
  if (state.enableSpatialPan && ctx.createStereoPanner && panX !== 0.0) {
    const panner = ctx.createStereoPanner();
    panner.pan.value = Math.max(-1.0, Math.min(1.0, panX));
    gainNode.connect(panner);
    panner.connect(destinationNode);
  } else {
    gainNode.connect(destinationNode);
  }

  if (sliceOpts && typeof sliceOpts.offsetSec === "number" && typeof sliceOpts.durationSec === "number") {
    const safeOffset = Math.max(0, Math.min(sliceOpts.offsetSec, Math.max(0, buffer.duration - 0.01)));
    const safeDuration = Math.max(0.01, Math.min(sliceOpts.durationSec, buffer.duration - safeOffset));
    source.start(0, safeOffset, safeDuration);
  } else {
    source.start(0);
  }
}

// ============================================================================
// Smart Shortcut Cues & Word Voice Trigger Engine
// ============================================================================
function playSynthesizedCue(cueType) {
  if (state.isMuted || state.autoMutedByApp || state.masterVolume <= 0) return;
  const ctx = getAudioContext();
  const now = ctx.currentTime;
  const out = dspNodes ? dspNodes.analyser : ctx.destination;

  const playTone = (fStart, fEnd, startOffset, dur, type = "sine", vol = 0.22) => {
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(fStart, now + startOffset);
    if (fEnd !== fStart) {
      osc.frequency.exponentialRampToValueAtTime(fEnd, now + startOffset + dur);
    }
    g.gain.setValueAtTime(0.001, now + startOffset);
    g.gain.linearRampToValueAtTime(state.masterVolume * vol, now + startOffset + 0.008);
    g.gain.exponentialRampToValueAtTime(0.001, now + startOffset + dur);
    osc.connect(g);
    g.connect(out);
    osc.start(now + startOffset);
    osc.stop(now + startOffset + dur + 0.01);
  };

  if (cueType === "save") {
    playTone(587.33, 587.33, 0, 0.08, "triangle", 0.24);
    playTone(880.0, 880.0, 0.075, 0.16, "triangle", 0.26);
  } else if (cueType === "copy") {
    playTone(440, 880, 0, 0.09, "sine", 0.2);
  } else if (cueType === "paste") {
    playTone(760, 380, 0, 0.1, "sine", 0.22);
  } else if (cueType === "undo") {
    playTone(540, 270, 0, 0.11, "triangle", 0.2);
  } else if (cueType === "caps_on") {
    playTone(523.25, 783.99, 0, 0.1, "sine", 0.22);
  } else if (cueType === "caps_off") {
    playTone(783.99, 523.25, 0, 0.1, "sine", 0.18);
  }
}

function checkShortcutAndWordTriggers(code, key) {
  const ctrlHeld = state.activePressedKeys.has("ControlLeft") || state.activePressedKeys.has("ControlRight");

  // 1. Smart Shortcut Chimes
  if (state.enableShortcutChimes) {
    if (ctrlHeld) {
      if (code === "KeyS") {
        playSynthesizedCue("save");
        pushCastChip("Ctrl+S");
        return true;
      }
      if (code === "KeyC") {
        playSynthesizedCue("copy");
        pushCastChip("Ctrl+C");
        return true;
      }
      if (code === "KeyV") {
        playSynthesizedCue("paste");
        pushCastChip("Ctrl+V");
        return true;
      }
      if (code === "KeyZ") {
        playSynthesizedCue("undo");
        pushCastChip("Ctrl+Z");
        return true;
      }
    }
    if (code === "CapsLock") {
      state.capsLockOn = !state.capsLockOn;
      playSynthesizedCue(state.capsLockOn ? "caps_on" : "caps_off");
      pushCastChip(state.capsLockOn ? "CAPS ON" : "CAPS OFF");
    }
  }

  // 2. Context Word Triggers (100% local in-memory buffer)
  if (!state.enableWordTriggers || ctrlHeld || state.wordTriggers.length === 0) return false;

  const now = Date.now();
  if (now - state.lastCharTime > 4000) state.wordBuffer = "";
  state.lastCharTime = now;

  if (code === "Backspace") {
    state.wordBuffer = state.wordBuffer.slice(0, -1);
    return false;
  }

  if (code === "Space" || code === "Enter" || code === "NumpadEnter" || code === "Tab") {
    const typedWord = state.wordBuffer.trim().toLowerCase();
    state.wordBuffer = "";
    if (!typedWord) return false;

    const match = state.wordTriggers.find((t) => t.word.toLowerCase() === typedWord);
    if (match) {
      playSoundBuffer(match.soundId, 1.05, 1.0, 0.0, null, true);
      return true;
    }
    return false;
  }

  if (key && key.length === 1 && /[a-z0-9]/i.test(key)) {
    state.wordBuffer = (state.wordBuffer + key.toLowerCase()).slice(-24);
  }
  return false;
}

// ============================================================================
// RGB Neighbor Ripple & Key-Cast History
// ============================================================================
function triggerKeyRipple(pressedEl) {
  if (!pressedEl || state.miniHudActive) return;
  const kb = document.getElementById("visual-keyboard");
  if (!kb) return;

  const pRect = pressedEl.getBoundingClientRect();
  const px = pRect.left + pRect.width / 2;
  const py = pRect.top + pRect.height / 2;

  kb.querySelectorAll(".key").forEach((el) => {
    if (el === pressedEl) return;
    const r = el.getBoundingClientRect();
    const dx = (r.left + r.width / 2) - px;
    const dy = (r.top + r.height / 2) - py;
    const dist = Math.hypot(dx, dy);

    if (dist < 88) {
      el.classList.add("ripple-near");
      setTimeout(() => el.classList.remove("ripple-near"), 170);
    } else if (dist < 155) {
      el.classList.add("ripple-far");
      setTimeout(() => el.classList.remove("ripple-far"), 210);
    }
  });
}

function pushCastChip(label) {
  if (!label) return;
  state.castHistory.push(label);
  if (state.castHistory.length > 5) state.castHistory.shift();

  const castEl = document.getElementById("mini-key-cast");
  if (!castEl) return;
  castEl.innerHTML = "";
  for (const item of state.castHistory) {
    const span = document.createElement("span");
    span.className = "cast-chip";
    span.textContent = item;
    castEl.appendChild(span);
  }
}

// ============================================================================
// Core Key Action Resolver & Handlers
// ============================================================================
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
    playSoundBuffer(`${pack.id}_file_${matchedKey}`, isUpstroke ? 0.75 : 1.0, 1.0, panX);
    return true;
  }
  return false;
}

function resolveBuiltInAction(code, isUpstroke = false) {
  if (REALISTIC_PACKS.includes(state.activeProfile)) {
    const pack = state.activeProfile;
    const action = isUpstroke ? "release" : "press";
    let soundId = isUpstroke ? `${pack}_release_generic` : `${pack}_press_${getKeyRow(code)}`;
    if (code === "Space") soundId = `${pack}_${action}_space`;
    else if (code === "Enter" || code === "NumpadEnter") soundId = `${pack}_${action}_enter`;
    else if (code === "Backspace") soundId = `${pack}_${action}_backspace`;
    return { soundId, pitch: isUpstroke ? 1.05 : 1.0, vol: isUpstroke ? 0.7 : 1.0, skipJitter: false };
  }

  if (state.activeProfile === "musical") {
    if (isUpstroke) return { soundId: "musical_note_up", pitch: 1.0, vol: 0.35, skipJitter: true };
    if (code === "Space") return { soundId: "musical_bass_c3", pitch: 1.0, vol: 0.95, skipJitter: true };
    if (code === "Enter" || code === "NumpadEnter") return { soundId: "musical_chord_cmaj7", pitch: 1.0, vol: 1.0, skipJitter: true };
    const semitones = MUSICAL_KEY_SEMITONES[code] ?? 0;
    return { soundId: "musical_note_c4", pitch: Math.pow(2, semitones / 12), vol: 0.9, skipJitter: true };
  }

  if (CREATIVE_THEMES.includes(state.activeProfile)) {
    const t = state.activeProfile;
    if (isUpstroke) {
      if (code === "Enter" || code === "NumpadEnter") return null;
      return { soundId: `${t}_click_up`, pitch: 1.02, vol: 0.65, skipJitter: false };
    }
    if (code === "Space") return { soundId: `${t}_space_down`, pitch: 1.0, vol: 1.0, skipJitter: false };
    if (code === "Enter" || code === "NumpadEnter") return { soundId: `${t}_enter_down`, pitch: 1.0, vol: 1.0, skipJitter: t === "typewriter" || t === "arcade" };
    if (code === "Backspace") return { soundId: `${t}_backspace_down`, pitch: 1.0, vol: 1.0, skipJitter: false };

    let pitch = 1.0;
    if (t === "bubble") {
      const rowShifts = { r0: 1.15, r1: 1.06, r2: 1.0, r3: 0.94, r4: 0.88 };
      pitch = rowShifts[getKeyRow(code)] || 1.0;
    }
    return { soundId: `${t}_click_down`, pitch, vol: 1.0, skipJitter: false };
  }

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

function handleKeyDown(code, key) {
  if (state.activePressedKeys.has(code)) return;
  state.activePressedKeys.add(code);

  state.totalKeystrokes++;
  const displayLabel = (key === " " ? "SPACE" : (key || code).toUpperCase());
  document.getElementById("stat-total-keys").textContent = state.totalKeystrokes;
  document.getElementById("stat-current-key").textContent = displayLabel;

  updateTypingSpeed();

  const keyEl = document.querySelector(`.key[data-code="${code}"]`);
  if (keyEl) {
    keyEl.classList.add("pressed");
    triggerKeyRipple(keyEl);
  }

  const pan = calculateSpatialPan(keyEl);
  updatePanDisplay(pan);

  const triggeredSpecial = checkShortcutAndWordTriggers(code, key);
  if (!triggeredSpecial) {
    pushCastChip(displayLabel.length > 6 ? displayLabel.slice(0, 6) : displayLabel);
  }

  if (state.keyMappings[code]) {
    const mapping = state.keyMappings[code];
    playSoundBuffer(mapping.bufferId, mapping.volume || 1.0, 1.0, pan);
    return;
  }

  if (triggeredSpecial) return;

  if (state.activeProfile.startsWith("imported:")) {
    if (playImportedPackSound(state.activeProfile, code, false, pan)) return;
  }

  const spec = resolveBuiltInAction(code, false);
  if (spec) {
    playSoundBuffer(spec.soundId, spec.vol, spec.pitch, pan, null, spec.skipJitter);
  }
}

function handleKeyUp(code) {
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

function updatePanDisplay(pan) {
  const panEl = document.getElementById("stat-stereo-pan");
  if (!panEl) return;

  if (!state.enableSpatialPan || Math.abs(pan) < 0.15) {
    panEl.textContent = "Center ⏺";
    panEl.style.color = "var(--text-primary)";
  } else if (pan < -0.15) {
    panEl.textContent = `Left ◀ ${Math.round(Math.abs(pan) * 100)}%`;
    panEl.style.color = "var(--accent-cyan)";
  } else {
    panEl.textContent = `Right ▶ ${Math.round(pan * 100)}%`;
    panEl.style.color = "var(--accent-cyan)";
  }
}

function updateComboVisuals(wpm) {
  const wrapper = document.getElementById("keyboard-wrapper");
  const tierLabel = document.getElementById("combo-tier-label");
  const streakEl = document.getElementById("combo-streak-count");
  const miniWpm = document.getElementById("mini-wpm");
  if (streakEl) streakEl.textContent = `${state.comboStreak}x`;
  if (miniWpm) miniWpm.textContent = `${wpm} WPM`;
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

  const wpm = Math.round((state.keystrokeTimestamps.length / 4.0) * 12);
  if (wpm > state.peakWpm) {
    state.peakWpm = wpm;
    const peakEl = document.getElementById("stat-peak-wpm");
    if (peakEl) peakEl.textContent = `Best: ${state.peakWpm}`;
  }

  const speedEl = document.getElementById("stat-typing-speed");
  if (speedEl) speedEl.textContent = `${wpm} WPM`;
  updateComboVisuals(wpm);
}

setInterval(() => {
  if (state.keystrokeTimestamps.length > 0) {
    const cutoff = Date.now() - 3500;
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

// ============================================================================
// Persistence
// ============================================================================
function saveSettings() {
  localStorage.setItem("keyvibes_settings", JSON.stringify({
    profile: state.userBaseProfile,
    boardSkin: state.boardSkin,
    volume: state.masterVolume,
    isMuted: state.isMuted,
    keyMappings: state.keyMappings,
    enableDualAction: state.enableDualAction,
    enableSpatialPan: state.enableSpatialPan,
    enableJitter: state.enableJitter,
    enableGameAutoMute: state.enableGameAutoMute,
    enableComboFx: state.enableComboFx,
    enableCloseToTray: state.enableCloseToTray,
    enableShortcutChimes: state.enableShortcutChimes,
    enableWordTriggers: state.enableWordTriggers,
    wordTriggers: state.wordTriggers,
    dsp: state.dsp,
    appRules: state.appRules,
    peakWpm: state.peakWpm,
  }));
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
    if (data.boardSkin) state.boardSkin = data.boardSkin;
    if (data.volume !== undefined) state.masterVolume = data.volume;
    if (data.isMuted !== undefined) state.isMuted = data.isMuted;
    if (data.keyMappings) state.keyMappings = data.keyMappings;
    if (data.enableDualAction !== undefined) state.enableDualAction = data.enableDualAction;
    if (data.enableSpatialPan !== undefined) state.enableSpatialPan = data.enableSpatialPan;
    if (data.enableJitter !== undefined) state.enableJitter = data.enableJitter;
    if (data.enableGameAutoMute !== undefined) state.enableGameAutoMute = data.enableGameAutoMute;
    if (data.enableComboFx !== undefined) state.enableComboFx = data.enableComboFx;
    if (data.enableCloseToTray !== undefined) state.enableCloseToTray = data.enableCloseToTray;
    if (data.enableShortcutChimes !== undefined) state.enableShortcutChimes = data.enableShortcutChimes;
    if (data.enableWordTriggers !== undefined) state.enableWordTriggers = data.enableWordTriggers;
    if (Array.isArray(data.wordTriggers)) state.wordTriggers = data.wordTriggers;
    if (data.dsp) state.dsp = { ...DSP_PRESETS.stock, ...data.dsp };
    if (Array.isArray(data.appRules)) state.appRules = data.appRules;
    if (typeof data.peakWpm === "number") {
      state.peakWpm = data.peakWpm;
      document.getElementById("stat-peak-wpm").textContent = `Best: ${state.peakWpm}`;
    }

    document.body.setAttribute("data-skin", state.boardSkin);
    document.getElementById("skin-select").value = state.boardSkin;

    const profileSel = document.getElementById("profile-select");
    if ([...profileSel.options].some((o) => o.value === state.activeProfile)) {
      profileSel.value = state.activeProfile;
    }

    document.getElementById("master-volume").value = Math.round(state.masterVolume * 100);
    document.getElementById("volume-label").textContent = `${Math.round(state.masterVolume * 100)}%`;

    document.getElementById("toggle-dual-action").checked = state.enableDualAction;
    document.getElementById("toggle-spatial-pan").checked = state.enableSpatialPan;
    document.getElementById("toggle-jitter").checked = state.enableJitter;
    document.getElementById("toggle-game-automute").checked = state.enableGameAutoMute;
    document.getElementById("toggle-combo-fx").checked = state.enableComboFx;
    document.getElementById("toggle-close-tray").checked = state.enableCloseToTray;
    document.getElementById("toggle-shortcut-chimes").checked = state.enableShortcutChimes;
    document.getElementById("toggle-word-triggers").checked = state.enableWordTriggers;

    syncMuteUI();
    refreshKeyboardBadges();
    updateDspBadge();
  } catch (e) {
    console.error("Failed to load settings:", e);
  }
}

function refreshKeyboardBadges() {
  document.querySelectorAll(".key").forEach((el) => {
    const code = el.getAttribute("data-code");
    el.classList.toggle("has-custom", Boolean(state.keyMappings[code]));
  });
}

// ============================================================================
// Modal Open / Close Helpers
// ============================================================================
function wireBackdropClose(modalId) {
  const modal = document.getElementById(modalId);
  if (!modal) return;
  modal.addEventListener("click", (e) => {
    if (e.target.id === modalId) modal.classList.remove("open");
  });
}

function openKeyModal(keyEl) {
  state.selectedKeyElement = keyEl;
  const code = keyEl.getAttribute("data-code");
  const keyLabel = keyEl.textContent.trim().split("\n")[0];

  document.getElementById("modal-key-name").textContent = `${keyLabel} (${code})`;
  const statusEl = document.getElementById("modal-current-status");
  const fileNameEl = document.getElementById("selected-file-name");
  const volumeSlider = document.getElementById("key-volume-slider");
  const volumeVal = document.getElementById("key-volume-val");

  document.querySelectorAll("#custom-key-modal .btn-preset").forEach((b) => b.classList.remove("selected"));
  document.getElementById("tts-text-input").value = "";
  document.getElementById("tts-status-text").textContent = "Enter a word and click Generate";
  document.getElementById("tts-status-text").style.color = "var(--text-secondary)";
  document.getElementById("mic-hint").textContent = "Click below to record your own voice clip (0.5s - 3s)";
  document.getElementById("mic-hint").style.color = "var(--text-secondary)";
  document.getElementById("btn-play-mic").style.display = "none";
  document.getElementById("rec-timer").textContent = "00:00";
  document.getElementById("rec-btn-text").textContent = "Start Recording";

  document.querySelectorAll(".tab-btn").forEach((b) => b.classList.remove("active"));
  document.querySelectorAll(".tab-content").forEach((c) => c.classList.remove("active"));
  document.querySelector('.tab-btn[data-tab="tab-tts"]').classList.add("active");
  document.getElementById("tab-tts").classList.add("active");

  if (state.keyMappings[code]) {
    const mapping = state.keyMappings[code];
    statusEl.innerHTML = `Custom Voice/Audio Active: <strong class="badge-custom">${escapeHtml(mapping.name)}</strong>`;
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

// ============================================================================
// Switch Lab DSP Modal
// ============================================================================
function initSwitchLabUI() {
  const modal = document.getElementById("switch-lab-modal");
  const thockSlider = document.getElementById("dsp-thock-slider");
  const lubeSlider = document.getElementById("dsp-lube-slider");
  const presenceSlider = document.getElementById("dsp-presence-slider");
  const reverbSlider = document.getElementById("dsp-reverb-slider");

  function syncSlidersFromState() {
    thockSlider.value = state.dsp.thockDb;
    lubeSlider.value = state.dsp.lubeHz;
    presenceSlider.value = state.dsp.presenceDb;
    reverbSlider.value = state.dsp.reverbPct;

    document.getElementById("dsp-thock-val").textContent = `${state.dsp.thockDb >= 0 ? "+" : ""}${state.dsp.thockDb} dB`;
    document.getElementById("dsp-lube-val").textContent = state.dsp.lubeHz >= 19500 ? "Open (20kHz)" : `${(state.dsp.lubeHz / 1000).toFixed(1)} kHz`;
    document.getElementById("dsp-presence-val").textContent = `${state.dsp.presenceDb >= 0 ? "+" : ""}${state.dsp.presenceDb} dB`;
    document.getElementById("dsp-reverb-val").textContent = `${state.dsp.reverbPct}%`;

    applyDspToNodes();
    updateDspBadge();
  }

  document.getElementById("btn-open-switch-lab").addEventListener("click", () => {
    getAudioContext();
    syncSlidersFromState();
    modal.classList.add("open");
  });
  document.getElementById("switch-lab-close").addEventListener("click", () => modal.classList.remove("open"));
  document.getElementById("btn-done-dsp").addEventListener("click", () => modal.classList.remove("open"));
  wireBackdropClose("switch-lab-modal");

  const onSliderChange = () => {
    state.dsp = {
      thockDb: parseInt(thockSlider.value, 10),
      lubeHz: parseInt(lubeSlider.value, 10),
      presenceDb: parseInt(presenceSlider.value, 10),
      reverbPct: parseInt(reverbSlider.value, 10),
      label: "Custom Mod",
    };
    syncSlidersFromState();
    saveSettings();
  };

  [thockSlider, lubeSlider, presenceSlider, reverbSlider].forEach((s) => s.addEventListener("input", onSliderChange));

  document.querySelectorAll(".dsp-preset-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      const key = btn.getAttribute("data-dsp");
      if (!DSP_PRESETS[key]) return;
      state.dsp = { ...DSP_PRESETS[key] };
      syncSlidersFromState();
      saveSettings();
      handleKeyDown("KeyA", "a");
      setTimeout(() => handleKeyUp("KeyA"), 80);
    });
  });

  document.getElementById("btn-reset-dsp").addEventListener("click", () => {
    state.dsp = { ...DSP_PRESETS.stock };
    syncSlidersFromState();
    saveSettings();
  });

  document.getElementById("btn-test-dsp").addEventListener("click", () => {
    handleKeyDown("Space", " ");
    setTimeout(() => handleKeyUp("Space"), 90);
  });
}

// ============================================================================
// Smart Triggers UI (Shortcuts + Word Reactions)
// ============================================================================
function initSmartTriggersUI() {
  const modal = document.getElementById("smart-triggers-modal");
  const wordInput = document.getElementById("word-trigger-input");
  const soundSelect = document.getElementById("word-trigger-sound");

  function renderList() {
    const listEl = document.getElementById("word-triggers-list");
    listEl.innerHTML = "";
    if (state.wordTriggers.length === 0) {
      listEl.innerHTML = `<p class="empty-packs-msg">No word reactions configured yet.</p>`;
      return;
    }
    for (const trig of state.wordTriggers) {
      const item = document.createElement("div");
      item.className = "imported-pack-item";
      item.innerHTML = `
        <div class="pack-meta">
          <span class="pack-title">"${escapeHtml(trig.word)}"</span>
          <span class="pack-sub">${escapeHtml(trig.label || trig.soundId)}</span>
        </div>
        <div class="pack-actions">
          <button class="btn-secondary btn-xs btn-test-trig">▶️</button>
          <button class="btn-danger btn-xs btn-del-trig">Remove</button>
        </div>
      `;
      item.querySelector(".btn-test-trig").addEventListener("click", () => {
        getAudioContext();
        playSoundBuffer(trig.soundId, 1.0, 1.0, 0.0, null, true);
      });
      item.querySelector(".btn-del-trig").addEventListener("click", () => {
        state.wordTriggers = state.wordTriggers.filter((w) => w.word !== trig.word);
        saveSettings();
        renderList();
      });
      listEl.appendChild(item);
    }
  }

  document.getElementById("btn-open-triggers").addEventListener("click", () => {
    renderList();
    modal.classList.add("open");
  });
  document.getElementById("triggers-close").addEventListener("click", () => modal.classList.remove("open"));
  wireBackdropClose("smart-triggers-modal");

  document.getElementById("toggle-shortcut-chimes").addEventListener("change", (e) => {
    state.enableShortcutChimes = e.target.checked;
    saveSettings();
  });
  document.getElementById("toggle-word-triggers").addEventListener("change", (e) => {
    state.enableWordTriggers = e.target.checked;
    saveSettings();
  });

  document.getElementById("btn-add-word-trigger").addEventListener("click", () => {
    const word = wordInput.value.trim().toLowerCase().replace(/[^a-z0-9]/g, "");
    if (!word) {
      wordInput.focus();
      return;
    }
    const soundId = soundSelect.value;
    const label = soundSelect.options[soundSelect.selectedIndex].text;
    state.wordTriggers = state.wordTriggers.filter((w) => w.word.toLowerCase() !== word);
    state.wordTriggers.push({ word, soundId, label });
    wordInput.value = "";
    saveSettings();
    renderList();
  });
}

// ============================================================================
// DOM Initialization
// ============================================================================
window.addEventListener("DOMContentLoaded", async () => {
  await initSounds();
  loadSettings();
  startVisualizerLoop();

  // Fallback DOM key listeners when OS global hook isn't active
  window.addEventListener("keydown", (e) => {
    if (state.globalHookActive) return;
    if (e.target.tagName === "INPUT" && e.target.type !== "range") return;
    getAudioContext();
    handleKeyDown(e.code, e.key);
  });

  window.addEventListener("keyup", (e) => {
    if (state.globalHookActive) return;
    if (e.target.tagName === "INPUT" && e.target.type !== "range") return;
    handleKeyUp(e.code);
  });

  // Board Skin Switcher
  document.getElementById("skin-select").addEventListener("change", (e) => {
    state.boardSkin = e.target.value;
    document.body.setAttribute("data-skin", state.boardSkin);
    saveSettings();
  });

  // Settings Modal Wiring
  const settingsModal = document.getElementById("settings-modal");
  document.getElementById("btn-open-settings").addEventListener("click", () => settingsModal.classList.add("open"));
  document.getElementById("settings-close").addEventListener("click", () => settingsModal.classList.remove("open"));
  document.getElementById("btn-close-settings-done").addEventListener("click", () => settingsModal.classList.remove("open"));
  wireBackdropClose("settings-modal");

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

  // Mini HUD & Tray Buttons
  document.getElementById("btn-mini-hud").addEventListener("click", () => setMiniHudMode(true));
  document.getElementById("btn-mini-expand").addEventListener("click", () => setMiniHudMode(false));
  document.getElementById("btn-mini-mute").addEventListener("click", () => toggleMuteState());
  document.getElementById("btn-hide-tray").addEventListener("click", () => hideToSystemTray());

  // Virtual Keyboard Clicks
  document.querySelectorAll(".key").forEach((keyEl) => {
    keyEl.addEventListener("click", () => {
      getAudioContext();
      openKeyModal(keyEl);
    });
  });

  // Profile Select & Master Volume & Mute
  document.getElementById("profile-select").addEventListener("change", (e) => {
    state.activeProfile = e.target.value;
    state.userBaseProfile = e.target.value;
    saveSettings();
    handleKeyDown("Space", " ");
    setTimeout(() => handleKeyUp("Space"), 100);
  });

  document.getElementById("master-volume").addEventListener("input", (e) => {
    state.masterVolume = parseInt(e.target.value, 10) / 100;
    document.getElementById("volume-label").textContent = `${e.target.value}%`;
    saveSettings();
  });

  document.getElementById("btn-mute").addEventListener("click", () => toggleMuteState());

  document.getElementById("btn-reset-mappings").addEventListener("click", () => {
    if (confirm("Reset all custom key voices to theme default?")) {
      state.keyMappings = {};
      saveSettings();
      refreshKeyboardBadges();
    }
  });

  // Voice Studio Modal Wiring
  document.getElementById("modal-close").addEventListener("click", closeKeyModal);
  wireBackdropClose("custom-key-modal");

  document.querySelectorAll(".tab-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".tab-btn").forEach((b) => b.classList.remove("active"));
      document.querySelectorAll(".tab-content").forEach((c) => c.classList.remove("active"));
      btn.classList.add("active");
      document.getElementById(btn.getAttribute("data-tab")).classList.add("active");
    });
  });

  // AI Voice Generator
  const btnGenerateTTS = document.getElementById("btn-generate-tts");
  const ttsInput = document.getElementById("tts-text-input");
  const ttsVoice = document.getElementById("tts-voice-select");
  const ttsStatus = document.getElementById("tts-status-text");

  btnGenerateTTS.addEventListener("click", async () => {
    const text = ttsInput.value.trim();
    if (!text) {
      ttsStatus.textContent = "⚠️ Enter a word or phrase first!";
      ttsStatus.style.color = "var(--accent-red)";
      ttsInput.focus();
      return;
    }

    btnGenerateTTS.disabled = true;
    ttsStatus.textContent = "⏳ Generating AI neural voice...";
    ttsStatus.style.color = "var(--accent-cyan)";

    try {
      const resp = await fetch("/api/tts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text, voice: ttsVoice.value }),
      });
      if (!resp.ok) throw new Error("TTS API unavailable");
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
      playSoundBuffer(customId, state.pendingCustomAudio.volume);
    } catch (_) {
      ttsStatus.textContent = "❌ Requires Python desktop server (run_desktop.py).";
      ttsStatus.style.color = "var(--accent-red)";
    } finally {
      btnGenerateTTS.disabled = false;
    }
  });

  // In-App Microphone Recorder
  let mediaRecorder = null;
  let recordedChunks = [];
  let recordTimerInterval = null;
  let recordSeconds = 0;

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
        stream.getTracks().forEach((t) => t.stop());
        clearInterval(recordTimerInterval);
        micIconCircle.classList.remove("recording");
        btnToggleRecord.classList.remove("recording");
        recBtnText.textContent = "Record Again";

        const audioBlob = new Blob(recordedChunks, { type: "audio/webm" });
        const customId = `mic_${Date.now()}`;
        try {
          state.audioBuffers[customId] = await getAudioContext().decodeAudioData(await audioBlob.arrayBuffer());
          state.pendingCustomAudio = {
            bufferId: customId,
            name: `🎙️ My Voice (${recordSeconds}s)`,
            volume: parseInt(document.getElementById("key-volume-slider").value, 10) / 100,
          };
          micHint.textContent = `✅ Recorded ${recordSeconds}s! Preview playing.`;
          micHint.style.color = "var(--accent-green)";
          btnPlayMic.style.display = "inline-flex";
          playSoundBuffer(customId, state.pendingCustomAudio.volume);
        } catch (_) {
          micHint.textContent = "Decoding failed — try speaking slightly longer.";
          micHint.style.color = "var(--accent-red)";
        }
      };

      mediaRecorder.start();
      micIconCircle.classList.add("recording");
      btnToggleRecord.classList.add("recording");
      recBtnText.textContent = "Stop Recording";
      micHint.textContent = "🔴 Recording... speak now!";
      micHint.style.color = "#ff3366";

      recordSeconds = 0;
      recTimerEl.textContent = "00:00";
      recordTimerInterval = setInterval(() => {
        recordSeconds++;
        recTimerEl.textContent = `00:${recordSeconds < 10 ? "0" : ""}${recordSeconds}`;
        if (recordSeconds >= 5) mediaRecorder.stop();
      }, 1000);
    } catch (_) {
      micHint.textContent = "⚠️ Microphone access denied.";
      micHint.style.color = "var(--accent-red)";
    }
  });

  btnPlayMic.addEventListener("click", () => {
    if (state.pendingCustomAudio) playSoundBuffer(state.pendingCustomAudio.bufferId, state.pendingCustomAudio.volume || 1.0);
  });

  // File & Presets Tab
  const fileInput = document.getElementById("custom-audio-input");
  document.getElementById("btn-browse-file").addEventListener("click", () => fileInput.click());
  fileInput.addEventListener("change", async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const customId = `custom_${Date.now()}`;
    await loadSoundToBuffer(customId, URL.createObjectURL(file));
    state.pendingCustomAudio = {
      bufferId: customId,
      name: file.name,
      volume: parseInt(document.getElementById("key-volume-slider").value, 10) / 100,
    };
    document.getElementById("selected-file-name").textContent = file.name;
    document.querySelectorAll("#custom-key-modal .btn-preset").forEach((b) => b.classList.remove("selected"));
    playSoundBuffer(customId, state.pendingCustomAudio.volume);
  });

  document.querySelectorAll("#custom-key-modal .btn-preset").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll("#custom-key-modal .btn-preset").forEach((b) => b.classList.remove("selected"));
      btn.classList.add("selected");
      const preset = btn.getAttribute("data-preset");
      const map = {
        space_voice: { bufferId: "voice_space", name: '"Space!" (AI Voice)' },
        boom: { bufferId: "voice_boom", name: '"Boom!" (AI Voice)' },
        heavy_clank: { bufferId: "holypanda_press_space", name: "Holy Panda Space" },
      };
      const picked = map[preset] || map.space_voice;
      state.pendingCustomAudio = {
        ...picked,
        volume: parseInt(document.getElementById("key-volume-slider").value, 10) / 100,
      };
      document.getElementById("selected-file-name").textContent = picked.name;
      playSoundBuffer(picked.bufferId, state.pendingCustomAudio.volume);
    });
  });

  document.getElementById("key-volume-slider").addEventListener("input", (e) => {
    document.getElementById("key-volume-val").textContent = `${e.target.value}%`;
    if (state.pendingCustomAudio) state.pendingCustomAudio.volume = parseInt(e.target.value, 10) / 100;
  });

  document.getElementById("btn-test-sound").addEventListener("click", () => {
    if (state.pendingCustomAudio) {
      playSoundBuffer(state.pendingCustomAudio.bufferId, state.pendingCustomAudio.volume || 1.0);
    } else if (state.selectedKeyElement) {
      const code = state.selectedKeyElement.getAttribute("data-code");
      handleKeyDown(code, " ");
      setTimeout(() => handleKeyUp(code), 80);
    }
  });

  document.getElementById("btn-clear-key").addEventListener("click", () => {
    if (!state.selectedKeyElement) return;
    delete state.keyMappings[state.selectedKeyElement.getAttribute("data-code")];
    saveSettings();
    refreshKeyboardBadges();
    closeKeyModal();
  });

  document.getElementById("btn-save-key").addEventListener("click", () => {
    if (state.selectedKeyElement && state.pendingCustomAudio) {
      state.keyMappings[state.selectedKeyElement.getAttribute("data-code")] = state.pendingCustomAudio;
      saveSettings();
      refreshKeyboardBadges();
    }
    closeKeyModal();
  });

  // Init Sub-Modules & Connect Backend
  initSwitchLabUI();
  initSmartTriggersUI();
  initImporterUI();
  initAppRulesUI();
  await loadImportedPacks();

  const savedCfg = localStorage.getItem("keyvibes_settings");
  if (savedCfg) {
    try {
      const parsed = JSON.parse(savedCfg);
      if (parsed.profile) {
        const sel = document.getElementById("profile-select");
        if ([...sel.options].some((o) => o.value === parsed.profile)) {
          state.activeProfile = parsed.profile;
          state.userBaseProfile = parsed.profile;
          sel.value = parsed.profile;
        }
      }
    } catch (_) {}
  }

  await connectDesktopBackend();
});

// ============================================================================
// Community Soundpack Importer (Mechvibes .zip via Server or Pure-JS Fallback)
// ============================================================================
async function hydrateImportedPack(pack) {
  state.importedPacks[pack.id] = pack;
  const ctx = getAudioContext();

  if (pack.clientFiles) {
    if (pack.key_define_type === "single" && pack.sound) {
      const spriteId = `${pack.id}_sprite`;
      pack.spriteBufferId = spriteId;
      const buf = pack.clientFiles[pack.sound];
      if (buf && !state.audioBuffers[spriteId]) state.audioBuffers[spriteId] = await ctx.decodeAudioData(buf.slice(0));
    } else if (pack.defines) {
      await Promise.all(Object.entries(pack.defines).map(async ([k, relFile]) => {
        if (typeof relFile !== "string") return;
        const buf = pack.clientFiles[relFile];
        const bufId = `${pack.id}_file_${k}`;
        if (buf && !state.audioBuffers[bufId]) state.audioBuffers[bufId] = await ctx.decodeAudioData(buf.slice(0));
      }));
    }
    return;
  }

  if (pack.key_define_type === "single" && pack.sound) {
    const spriteId = `${pack.id}_sprite`;
    pack.spriteBufferId = spriteId;
    await loadSoundToBuffer(spriteId, `${pack.baseUrl}/${pack.sound}`);
  } else if (pack.defines) {
    const loadedFiles = new Map();
    await Promise.all(Object.entries(pack.defines).map(async ([k, relFile]) => {
      if (typeof relFile !== "string") return;
      const bufId = `${pack.id}_file_${k}`;
      if (loadedFiles.has(relFile)) {
        state.audioBuffers[bufId] = state.audioBuffers[loadedFiles.get(relFile)];
        return;
      }
      loadedFiles.set(relFile, bufId);
      await loadSoundToBuffer(bufId, `${pack.baseUrl}/${relFile}`);
    }));
  }
}

async function loadImportedPacks() {
  let serverPacks = [];
  try {
    const resp = await fetch("/api/packs");
    if (resp.ok) serverPacks = (await resp.json()).packs || [];
  } catch (_) {
    try {
      const mResp = await fetch("sounds/imported/manifest.json");
      if (mResp.ok) serverPacks = (await mResp.json()).packs || [];
    } catch (_) {}
  }

  const localPacks = await idbGetAllPacks();
  state.importedPacks = {};
  const combined = [...serverPacks];
  for (const lp of localPacks) {
    if (!combined.some((p) => p.id === lp.id)) combined.push(lp);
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
    const opt = document.createElement("option");
    opt.value = pack.id;
    opt.textContent = `📦 ${pack.name}`;
    group.appendChild(opt);

    const item = document.createElement("div");
    item.className = "imported-pack-item";
    item.innerHTML = `
      <div class="pack-meta">
        <span class="pack-title">📦 ${escapeHtml(pack.name)}</span>
        <span class="pack-sub">${pack.key_define_type === "single" ? "Sprite Audio" : "Multi-file"} • ${Object.keys(pack.defines || {}).length} mapped keys</span>
      </div>
      <div class="pack-actions">
        <button class="btn-primary btn-xs btn-use-pack">Use Pack</button>
        <button class="btn-danger btn-xs btn-del-pack">Delete</button>
      </div>
    `;
    item.querySelector(".btn-use-pack").addEventListener("click", () => {
      state.activeProfile = pack.id;
      state.userBaseProfile = pack.id;
      document.getElementById("profile-select").value = pack.id;
      saveSettings();
      document.getElementById("pack-importer-modal").classList.remove("open");
      handleKeyDown("Space", " ");
      setTimeout(() => handleKeyUp("Space"), 100);
    });
    item.querySelector(".btn-del-pack").addEventListener("click", async () => deleteImportedPack(pack));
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

  if (state.activeProfile === pack.id || state.userBaseProfile === pack.id) {
    state.activeProfile = "holypanda";
    state.userBaseProfile = "holypanda";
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
  const parts = [];
  for (let i = 0; i < bytes.length; i += 0x8000) {
    parts.push(String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000)));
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
  wireBackdropClose("pack-importer-modal");

  browseBtn.addEventListener("click", () => zipInput.click());
  zipInput.addEventListener("change", (e) => {
    if (e.target.files[0]) handleZipImport(e.target.files[0]);
    zipInput.value = "";
  });

  dropZone.addEventListener("dragover", (e) => { e.preventDefault(); dropZone.classList.add("dragover"); });
  dropZone.addEventListener("dragleave", () => dropZone.classList.remove("dragover"));
  dropZone.addEventListener("drop", (e) => {
    e.preventDefault();
    dropZone.classList.remove("dragover");
    if (e.dataTransfer.files[0]) handleZipImport(e.dataTransfer.files[0]);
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
      try {
        const resp = await fetch("/api/import-pack", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ filename: file.name, data_base64: arrayBufferToBase64(arrBuf) }),
        });
        if (resp.ok) importedPack = (await resp.json()).pack;
        else if (resp.status === 400) throw new Error((await resp.json()).message || "Invalid Mechvibes ZIP.");
      } catch (serverErr) {
        if (serverErr.message && !serverErr.message.includes("Failed to fetch")) throw serverErr;
      }

      if (!importedPack) {
        importedPack = await extractMechvibesZipClientSide(arrBuf, file.name);
        await idbSavePack(importedPack);
      }

      await loadImportedPacks();
      state.activeProfile = importedPack.id;
      state.userBaseProfile = importedPack.id;
      document.getElementById("profile-select").value = importedPack.id;
      saveSettings();

      statusEl.textContent = `✅ Imported & activated "${importedPack.name}"!`;
      statusEl.style.color = "var(--accent-green)";
      handleKeyDown("Space", " ");
      setTimeout(() => handleKeyUp("Space"), 100);
    } catch (err) {
      statusEl.textContent = `❌ ${err.message || "Failed to import soundpack."}`;
      statusEl.style.color = "var(--accent-red)";
    }
  }
}

async function extractMechvibesZipClientSide(arrayBuffer, fallbackName) {
  const bytes = new Uint8Array(arrayBuffer);
  const view = new DataView(arrayBuffer);

  let eocdOffset = -1;
  for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 65557); i--) {
    if (view.getUint32(i, true) === 0x06054b50) { eocdOffset = i; break; }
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
    const slice = bytes.subarray(dataStart, dataStart + compSize);

    if (method === 0) {
      entries[name] = slice.slice().buffer;
    } else if (method === 8 && typeof DecompressionStream !== "undefined") {
      entries[name] = await new Response(new Blob([slice]).stream().pipeThrough(new DecompressionStream("deflate-raw"))).arrayBuffer();
    } else {
      throw new Error(`Unsupported ZIP compression (${method}).`);
    }
  }

  const cfgKey = Object.keys(entries).find((k) => k === "config.json" || k.endsWith("/config.json"));
  if (!cfgKey) throw new Error("Missing config.json inside ZIP.");
  const prefix = cfgKey.slice(0, cfgKey.length - "config.json".length);
  const cfg = JSON.parse(decoder.decode(entries[cfgKey]));
  if (!cfg.defines) throw new Error("Invalid Mechvibes config.json: missing defines.");

  const clientFiles = {};
  for (const [k, buf] of Object.entries(entries)) {
    if (k.startsWith(prefix)) clientFiles[k.slice(prefix.length)] = buf;
  }

  const name = cfg.name || fallbackName.replace(/\.zip$/i, "");
  const slug = name.toLowerCase().replace(/[^a-z0-9_-]+/g, "_").replace(/^_|_$/g, "").slice(0, 48) || `pack_${Date.now()}`;
  return { id: `imported:${slug}`, slug, name, key_define_type: cfg.key_define_type || "single", sound: cfg.sound || "", defines: cfg.defines, clientFiles };
}

function openPacksDB() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open("keyvibes_packs_db", 1);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains("packs")) req.result.createObjectStore("packs", { keyPath: "id" });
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
  } catch (_) { return []; }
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
// Desktop Power Features: Tray, Mini HUD, Hotkey, App Rules & IPC/SSE
// ============================================================================
function syncMuteUI() {
  const muteBtn = document.getElementById("btn-mute");
  const miniMute = document.getElementById("btn-mini-mute");
  if (muteBtn) {
    muteBtn.classList.toggle("muted", state.isMuted);
    muteBtn.querySelector(".btn-text").textContent = state.isMuted ? "Unmute" : "Mute";
  }
  if (miniMute) miniMute.textContent = state.isMuted ? "🔇" : "🔊";
}

function toggleMuteState() {
  state.isMuted = !state.isMuted;
  syncMuteUI();
  saveSettings();
}

async function setMiniHudMode(enabled) {
  state.miniHudActive = enabled;
  document.body.classList.toggle("mini-hud-mode", enabled);
  if (window.__TAURI__ && window.__TAURI__.core) {
    try { await window.__TAURI__.core.invoke("set_mini_mode", { enabled }); return; } catch (_) {}
  }
  try {
    await fetch("/api/window/mini-mode", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ enabled }),
    });
  } catch (_) {}
}

async function hideToSystemTray() {
  if (window.__TAURI__ && window.__TAURI__.core) {
    try { await window.__TAURI__.core.invoke("hide_to_tray"); return; } catch (_) {}
  }
  try { await fetch("/api/window/hide", { method: "POST" }); } catch (_) {}
}

async function syncTraySetting(enabled) {
  if (window.__TAURI__ && window.__TAURI__.core) {
    try { await window.__TAURI__.core.invoke("set_minimize_to_tray", { enabled }); return; } catch (_) {}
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
  if (rulesProcEl) rulesProcEl.textContent = proc ? `${proc}${appInfo.isFullscreen ? " (Fullscreen)" : ""}` : "Desktop / Unknown";

  const badgeEl = document.getElementById("active-app-badge");
  if (isSelfWindow) {
    state.autoMutedByApp = false;
    if (badgeEl) { badgeEl.classList.remove("auto-muted"); badgeEl.textContent = "🖥️ KeyVibes"; }
    return;
  }

  const matchedRule = state.appRules.find((r) => {
    const p = (r.process || "").trim().toLowerCase();
    return p && lower.includes(p);
  });

  if (matchedRule) {
    if (matchedRule.action === "__mute__") {
      state.autoMutedByApp = true;
      if (badgeEl) { badgeEl.classList.add("auto-muted"); badgeEl.textContent = `🔇 Muted (${proc})`; }
      return;
    }
    state.autoMutedByApp = false;
    const sel = document.getElementById("profile-select");
    if (sel && [...sel.options].some((o) => o.value === matchedRule.action)) {
      state.activeProfile = matchedRule.action;
      sel.value = matchedRule.action;
    }
    if (badgeEl) { badgeEl.classList.remove("auto-muted"); badgeEl.textContent = `⚡ ${proc} → ${matchedRule.action}`; }
    return;
  }

  if (state.activeProfile !== state.userBaseProfile) {
    const sel = document.getElementById("profile-select");
    if (sel && [...sel.options].some((o) => o.value === state.userBaseProfile)) {
      state.activeProfile = state.userBaseProfile;
      sel.value = state.userBaseProfile;
    }
  }

  const isKnownGame = KNOWN_GAME_PROCESSES.some((g) => lower.includes(g));
  if (state.enableGameAutoMute && (appInfo.isFullscreen || isKnownGame)) {
    state.autoMutedByApp = true;
    if (badgeEl) { badgeEl.classList.add("auto-muted"); badgeEl.textContent = `🎮 Game Muted (${proc || "Fullscreen"})`; }
    return;
  }

  state.autoMutedByApp = false;
  if (badgeEl) { badgeEl.classList.remove("auto-muted"); badgeEl.textContent = `🖥️ ${proc || "Desktop"}`; }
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
    document.getElementById("settings-modal").classList.remove("open");
    renderAppRulesList();
    modal.classList.add("open");
  });
  closeBtn.addEventListener("click", () => modal.classList.remove("open"));
  wireBackdropClose("app-rules-modal");

  document.querySelectorAll(".btn-app-chip").forEach((chip) => {
    chip.addEventListener("click", () => { procInput.value = chip.getAttribute("data-proc") || ""; });
  });

  addBtn.addEventListener("click", () => {
    const proc = procInput.value.trim();
    if (!proc) { procInput.focus(); return; }
    state.appRules = state.appRules.filter((r) => r.process.toLowerCase() !== proc.toLowerCase());
    state.appRules.push({ process: proc, action: actionSelect.value });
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
    item.innerHTML = `
      <div class="pack-meta">
        <span class="pack-title">${escapeHtml(rule.process)}</span>
        <span class="pack-sub">${escapeHtml(rule.action === "__mute__" ? "🔇 Auto-Mute" : `🎹 Switch to ${rule.action}`)}</span>
      </div>
      <div class="pack-actions"><button class="btn-danger btn-xs btn-del-rule">Remove</button></div>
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

  if (window.__TAURI__ && window.__TAURI__.core) {
    try {
      const hookActive = await window.__TAURI__.core.invoke("is_global_hook_active");
      if (hookActive) state.globalHookActive = true;
      await window.__TAURI__.core.invoke("set_minimize_to_tray", { enabled: state.enableCloseToTray });
      if (statusBadge) statusBadge.innerHTML = `<span class="status-dot"></span> ${hookActive ? "Global Hook + Tray Active" : "Tauri Bridge Active"}`;

      if (window.__TAURI__.event) {
        window.__TAURI__.event.listen("os-key-down", (e) => { getAudioContext(); handleKeyDown(e.payload.code, e.payload.key); });
        window.__TAURI__.event.listen("os-key-up", (e) => handleKeyUp(e.payload.code));
        window.__TAURI__.event.listen("global-toggle-mute", () => toggleMuteState());
        window.__TAURI__.event.listen("toggle-mini-mode", () => setMiniHudMode(!state.miniHudActive));
        window.__TAURI__.event.listen("active-app-changed", (e) => evaluateActiveAppRules(e.payload));
      }

      evaluateActiveAppRules(await window.__TAURI__.core.invoke("get_active_app"));
      return;
    } catch (err) {
      console.warn("Tauri init error:", err);
    }
  }

  try {
    await syncTraySetting(state.enableCloseToTray);
    const es = new EventSource("/api/events");
    es.addEventListener("connected", (e) => {
      try {
        if (JSON.parse(e.data).globalHook) {
          state.globalHookActive = true;
          if (statusBadge) statusBadge.innerHTML = `<span class="status-dot"></span> Global Hook + Tray Active`;
        }
      } catch (_) {}
    });
    es.addEventListener("os-key-down", (e) => { const d = JSON.parse(e.data); getAudioContext(); handleKeyDown(d.code, d.key); });
    es.addEventListener("os-key-up", (e) => handleKeyUp(JSON.parse(e.data).code));
    es.addEventListener("global-toggle-mute", () => toggleMuteState());
    es.addEventListener("toggle-mini-mode", () => setMiniHudMode(!state.miniHudActive));
    es.addEventListener("active-app-changed", (e) => evaluateActiveAppRules(JSON.parse(e.data)));

    const resp = await fetch("/api/active-app");
    if (resp.ok) {
      const info = await resp.json();
      if (info.globalHook) state.globalHookActive = true;
      if (info.activeApp) evaluateActiveAppRules(info.activeApp);
    }
  } catch (_) {}
}
