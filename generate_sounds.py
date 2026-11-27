import numpy as np
import wave
import os

os.makedirs("src/sounds/metallic", exist_ok=True)
os.makedirs("src/sounds/voices", exist_ok=True)
for theme in ["typewriter", "arcade", "musical", "bubble"]:
    os.makedirs(f"src/sounds/themes/{theme}", exist_ok=True)

SAMPLE_RATE = 44100


def save_wav(filename, samples):
    max_val = np.max(np.abs(samples))
    if max_val > 0:
        samples = samples / max_val
    samples = np.int16(samples * 32767 * 0.90)
    with wave.open(filename, "w") as f:
        f.setnchannels(1)
        f.setsampwidth(2)
        f.setframerate(SAMPLE_RATE)
        f.writeframes(samples.tobytes())


# --- Physical Acoustic Model for Downstroke (Bottom-Out Clack) ---
def generate_downstroke(duration_ms=65, base_freq=820, decay_rate=48, inharmonics=[1.0, 2.5, 4.8, 7.6], harmonic_weights=[1.0, 0.65, 0.35, 0.2]):
    total_samples = int(SAMPLE_RATE * (duration_ms / 1000.0))
    t = np.linspace(0, duration_ms / 1000.0, total_samples, endpoint=False)
    noise = np.random.normal(0, 0.8, total_samples)
    impact_transient = noise * np.exp(-t * 320)

    body_res = np.zeros(total_samples)
    for ratio, weight in zip(inharmonics, harmonic_weights):
        freq = base_freq * ratio
        damping = decay_rate * (1.0 + 0.25 * (ratio - 1.0))
        envelope = np.exp(-t * damping)
        phase = np.random.uniform(0, 2 * np.pi)
        body_res += weight * np.sin(2 * np.pi * freq * t + phase) * envelope

    spring_freq = base_freq * 4.2
    spring = 0.28 * np.sin(2 * np.pi * spring_freq * t) * np.exp(-t * (decay_rate * 0.9))
    return impact_transient * 0.75 + body_res * 0.85 + spring * 0.3


# --- Physical Acoustic Model for Upstroke (Spring Release Topping-Out) ---
def generate_upstroke(duration_ms=35, base_freq=1850, decay_rate=95):
    total_samples = int(SAMPLE_RATE * (duration_ms / 1000.0))
    t = np.linspace(0, duration_ms / 1000.0, total_samples, endpoint=False)
    click = np.random.normal(0, 0.5, total_samples) * np.exp(-t * 450)
    snap = 0.6 * np.sin(2 * np.pi * base_freq * t) * np.exp(-t * decay_rate)
    harmonic = 0.3 * np.sin(2 * np.pi * (base_freq * 2.2) * t) * np.exp(-t * (decay_rate * 1.3))
    return (click + snap + harmonic) * 0.48


print("1. Synthesizing Metallic Downstroke & Upstroke Pairs...")
save_wav("src/sounds/metallic/click_down.wav", generate_downstroke(duration_ms=58, base_freq=880, decay_rate=52))
save_wav("src/sounds/metallic/click_up.wav", generate_upstroke(duration_ms=32, base_freq=1950, decay_rate=100))
save_wav("src/sounds/metallic/space_down.wav", generate_downstroke(duration_ms=115, base_freq=380, decay_rate=28, inharmonics=[1.0, 2.1, 3.8, 6.2], harmonic_weights=[1.3, 0.9, 0.5, 0.2]))
save_wav("src/sounds/metallic/space_up.wav", generate_upstroke(duration_ms=45, base_freq=1250, decay_rate=75))
save_wav("src/sounds/metallic/enter_down.wav", generate_downstroke(duration_ms=75, base_freq=640, decay_rate=42))
save_wav("src/sounds/metallic/enter_up.wav", generate_upstroke(duration_ms=35, base_freq=1600, decay_rate=90))
save_wav("src/sounds/metallic/backspace_down.wav", generate_downstroke(duration_ms=62, base_freq=1050, decay_rate=55))
save_wav("src/sounds/metallic/backspace_up.wav", generate_upstroke(duration_ms=32, base_freq=2100, decay_rate=105))
save_wav("src/sounds/metallic/modifier_down.wav", generate_downstroke(duration_ms=48, base_freq=1250, decay_rate=65))
save_wav("src/sounds/metallic/modifier_up.wav", generate_upstroke(duration_ms=30, base_freq=2300, decay_rate=115))
save_wav("src/sounds/metallic/click.wav", generate_downstroke(duration_ms=58, base_freq=880, decay_rate=52))
save_wav("src/sounds/metallic/space.wav", generate_downstroke(duration_ms=115, base_freq=380, decay_rate=28))
save_wav("src/sounds/metallic/enter.wav", generate_downstroke(duration_ms=75, base_freq=640, decay_rate=42))
save_wav("src/sounds/metallic/backspace.wav", generate_downstroke(duration_ms=62, base_freq=1050, decay_rate=55))
save_wav("src/sounds/metallic/modifier.wav", generate_downstroke(duration_ms=48, base_freq=1250, decay_rate=65))


# --- 2. Vintage Typewriter Theme (with Brass Bell Ding on Enter) ---
print("2. Synthesizing Vintage Typewriter Theme (with Bell Ding)...")
def gen_typewriter_hit(duration_ms=80, body_freq=340, snap_freq=1650):
    n = int(SAMPLE_RATE * (duration_ms / 1000.0))
    t = np.linspace(0, duration_ms / 1000.0, n, endpoint=False)
    # Sharp hammer-on-platen thwack
    hammer = np.random.normal(0, 1.0, n) * np.exp(-t * 260)
    platen = 0.9 * np.sin(2 * np.pi * body_freq * t) * np.exp(-t * 58)
    lever = 0.55 * np.sin(2 * np.pi * snap_freq * t) * np.exp(-t * 110)
    # Subtle mechanical ratchet double-tick at 14ms
    delay = int(0.014 * SAMPLE_RATE)
    ratchet = np.zeros(n)
    if delay < n:
        t_r = t[:n - delay]
        ratchet[delay:] = 0.38 * np.random.normal(0, 1.0, n - delay) * np.exp(-t_r * 340)
    return hammer * 0.85 + platen + lever + ratchet


def gen_typewriter_bell_enter():
    # 720ms total: carriage clack + brass bell ding (2637 Hz E7 + inharmonic partials)
    dur_ms = 720
    n = int(SAMPLE_RATE * (dur_ms / 1000.0))
    t = np.linspace(0, dur_ms / 1000.0, n, endpoint=False)

    # Initial heavy return lever clack
    clack = np.random.normal(0, 0.7, n) * np.exp(-t * 220)
    thump = 0.65 * np.sin(2 * np.pi * 240 * t) * np.exp(-t * 45)

    # Short mechanical ratchet zip (15ms - 140ms)
    zip_sig = np.zeros(n)
    for pulse_ms in [22, 42, 62, 82, 102]:
        idx = int(pulse_ms / 1000.0 * SAMPLE_RATE)
        if idx < n:
            tp = t[:n - idx]
            zip_sig[idx:] += 0.22 * np.random.normal(0, 1.0, n - idx) * np.exp(-tp * 380)

    # Bright brass carriage bell ring starting at 30ms
    bell = np.zeros(n)
    bell_start = int(0.025 * SAMPLE_RATE)
    tb = t[:n - bell_start]
    # Classic typewriter bell partials (bright metallic ring)
    partials = [(2637.0, 1.0, 5.5), (5274.0, 0.45, 9.5), (3955.0, 0.35, 7.5), (7120.0, 0.18, 14.0)]
    for f, w, decay in partials:
        bell[bell_start:] += w * np.sin(2 * np.pi * f * tb) * np.exp(-tb * decay)
    # Soft bell hammer strike transient
    bell[bell_start:] += 0.35 * np.random.normal(0, 0.5, n - bell_start) * np.exp(-tb * 420)

    return clack * 0.6 + thump + zip_sig + bell * 0.95


save_wav("src/sounds/themes/typewriter/click_down.wav", gen_typewriter_hit(duration_ms=75, body_freq=340, snap_freq=1580))
save_wav("src/sounds/themes/typewriter/click_up.wav", generate_upstroke(duration_ms=34, base_freq=1450, decay_rate=110) * 0.65)
save_wav("src/sounds/themes/typewriter/space_down.wav", gen_typewriter_hit(duration_ms=105, body_freq=210, snap_freq=920))
save_wav("src/sounds/themes/typewriter/backspace_down.wav", gen_typewriter_hit(duration_ms=68, body_freq=460, snap_freq=1880))
save_wav("src/sounds/themes/typewriter/enter_down.wav", gen_typewriter_bell_enter())


# --- 3. 8-Bit Retro Arcade Theme ---
print("3. Synthesizing 8-Bit Retro Arcade Theme...")
def square_sweep(f_start, f_end, dur_ms, duty=0.5, decay=18):
    n = int(SAMPLE_RATE * (dur_ms / 1000.0))
    t = np.linspace(0, dur_ms / 1000.0, n, endpoint=False)
    freqs = np.linspace(f_start, f_end, n)
    phase = 2 * np.pi * np.cumsum(freqs) / SAMPLE_RATE
    wave_sq = np.where((phase % (2 * np.pi)) < (2 * np.pi * duty), 1.0, -1.0)
    # Smooth 2ms fade out to avoid harsh DC click at tail
    env = np.exp(-t * decay)
    fade_len = min(int(0.004 * SAMPLE_RATE), n)
    env[-fade_len:] *= np.linspace(1.0, 0.0, fade_len)
    return wave_sq * env


def gen_arcade_coin_enter():
    # Classic 2-note 8-bit coin ding: B5 (987.77 Hz) -> E6 (1318.51 Hz)
    n1 = square_sweep(987.77, 987.77, 65, duty=0.5, decay=4)
    n2 = square_sweep(1318.51, 1318.51, 220, duty=0.5, decay=10)
    return np.concatenate([n1, n2]) * 0.7


save_wav("src/sounds/themes/arcade/click_down.wav", square_sweep(880, 420, 42, duty=0.25, decay=38) * 0.75)
save_wav("src/sounds/themes/arcade/click_up.wav", square_sweep(1320, 1520, 18, duty=0.25, decay=90) * 0.35)
save_wav("src/sounds/themes/arcade/space_down.wav", square_sweep(780, 190, 105, duty=0.5, decay=16) * 0.8)
save_wav("src/sounds/themes/arcade/backspace_down.wav", square_sweep(340, 130, 80, duty=0.5, decay=20) * 0.78)
save_wav("src/sounds/themes/arcade/enter_down.wav", gen_arcade_coin_enter())


# --- 4. Lo-Fi Musical Piano / Kalimba Theme ---
print("4. Synthesizing Lo-Fi Musical Piano Theme...")
def gen_lofi_note(freq=261.626, dur_ms=420, decay=8.5):
    n = int(SAMPLE_RATE * (dur_ms / 1000.0))
    t = np.linspace(0, dur_ms / 1000.0, n, endpoint=False)
    # Soft 4ms attack to prevent harsh click, warm exponential release
    attack_n = int(0.004 * SAMPLE_RATE)
    attack_env = np.ones(n)
    attack_env[:attack_n] = np.linspace(0.0, 1.0, attack_n)

    # Warm Rhodes/Kalimba harmonics
    sig = (
        1.0 * np.sin(2 * np.pi * freq * t) * np.exp(-t * decay)
        + 0.35 * np.sin(2 * np.pi * (freq * 2.0) * t) * np.exp(-t * (decay * 1.8))
        + 0.12 * np.sin(2 * np.pi * (freq * 3.0) * t) * np.exp(-t * (decay * 3.0))
        + 0.08 * np.sin(2 * np.pi * (freq * 4.0) * t) * np.exp(-t * (decay * 5.0))
    )
    fade_len = min(int(0.02 * SAMPLE_RATE), n)
    sig[-fade_len:] *= np.linspace(1.0, 0.0, fade_len)
    return sig * attack_env


def gen_cmaj7_arpeggio():
    dur_ms = 620
    n = int(SAMPLE_RATE * (dur_ms / 1000.0))
    out = np.zeros(n)
    # C4, E4, G4, B4 staggered by 28ms
    freqs = [261.63, 329.63, 392.00, 493.88]
    for i, f in enumerate(freqs):
        offset = int(i * 0.028 * SAMPLE_RATE)
        note = gen_lofi_note(f, dur_ms - i * 28, decay=6.5)
        length = min(len(note), n - offset)
        out[offset:offset + length] += note[:length] * 0.45
    return out


save_wav("src/sounds/themes/musical/note_c4.wav", gen_lofi_note(261.626, dur_ms=400, decay=9.0))
save_wav("src/sounds/themes/musical/bass_c3.wav", gen_lofi_note(130.813, dur_ms=480, decay=7.0))
save_wav("src/sounds/themes/musical/chord_cmaj7.wav", gen_cmaj7_arpeggio())
save_wav("src/sounds/themes/musical/note_up.wav", gen_lofi_note(523.25, dur_ms=35, decay=60.0) * 0.25)


# --- 5. ASMR Water Droplets / Bubble Theme ---
print("5. Synthesizing ASMR Water Droplet / Bubble Theme...")
def gen_water_drop(f_start=580, f_end=1320, dur_ms=65, decay=42):
    n = int(SAMPLE_RATE * (dur_ms / 1000.0))
    t = np.linspace(0, dur_ms / 1000.0, n, endpoint=False)
    # Physical bubble resonance sweeps exponentially upward as bubble detaches
    freqs = f_start * np.exp(np.log(f_end / f_start) * (t / (dur_ms / 1000.0)))
    phase = 2 * np.pi * np.cumsum(freqs) / SAMPLE_RATE
    attack = np.minimum(1.0, t / 0.003)
    env = attack * np.exp(-t * decay)
    fade_len = min(int(0.008 * SAMPLE_RATE), n)
    env[-fade_len:] *= np.linspace(1.0, 0.0, fade_len)
    return np.sin(phase) * env


def gen_splash_enter():
    dur_ms = 240
    n = int(SAMPLE_RATE * (dur_ms / 1000.0))
    out = np.zeros(n)
    drops = [(0, 480, 1080, 65), (42, 660, 1480, 60), (88, 880, 1850, 75)]
    for start_ms, f1, f2, d_ms in drops:
        idx = int(start_ms / 1000.0 * SAMPLE_RATE)
        drop = gen_water_drop(f1, f2, d_ms, decay=38)
        length = min(len(drop), n - idx)
        out[idx:idx + length] += drop[:length] * 0.7
    return out


save_wav("src/sounds/themes/bubble/click_down.wav", gen_water_drop(560, 1340, dur_ms=65, decay=42))
save_wav("src/sounds/themes/bubble/click_up.wav", gen_water_drop(1250, 2050, dur_ms=30, decay=85) * 0.42)
save_wav("src/sounds/themes/bubble/space_down.wav", gen_water_drop(270, 680, dur_ms=105, decay=28))
save_wav("src/sounds/themes/bubble/backspace_down.wav", gen_water_drop(780, 1520, dur_ms=55, decay=48))
save_wav("src/sounds/themes/bubble/enter_down.wav", gen_splash_enter())

print("All 4 new creative & musical themes synthesized successfully!")
