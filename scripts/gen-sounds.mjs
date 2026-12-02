/**
 * Generates tiny, pleasant sound effects as 16-bit mono WAV files.
 * Run: node scripts/gen-sounds.mjs
 *
 * Output: public/sounds/{correct,wrong,click,levelup,help}.wav
 * These are real synthesized tones so the game has working, mutable audio
 * without shipping binary assets you'd have to source yourself.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

const SAMPLE_RATE = 22050;

function encodeWav(samples) {
  const dataLength = samples.length * 2;
  const buffer = Buffer.alloc(44 + dataLength);
  buffer.write("RIFF", 0, "ascii");
  buffer.writeUInt32LE(36 + dataLength, 4);
  buffer.write("WAVE", 8, "ascii");
  buffer.write("fmt ", 12, "ascii");
  buffer.writeUInt32LE(16, 16);
  buffer.writeUInt16LE(1, 20); // PCM
  buffer.writeUInt16LE(1, 22); // mono
  buffer.writeUInt32LE(SAMPLE_RATE, 24);
  buffer.writeUInt32LE(SAMPLE_RATE * 2, 28);
  buffer.writeUInt16LE(2, 32);
  buffer.writeUInt16LE(16, 34);
  buffer.write("data", 36, "ascii");
  buffer.writeUInt32LE(dataLength, 40);
  for (let i = 0; i < samples.length; i++) {
    const v = Math.max(-1, Math.min(1, samples[i]));
    buffer.writeInt16LE(Math.round(v * 32767), 44 + i * 2);
  }
  return buffer;
}

/** Smooth attack/decay envelope so notes don't click. */
function env(t, duration, attack = 0.01, release = 0.15) {
  if (t < attack) return t / attack;
  if (t > duration - release) return Math.max(0, (duration - t) / release);
  return 1;
}

function tone(freq, duration, { type = "sine", gain = 0.5, startAt = 0 } = {}) {
  const len = Math.round(duration * SAMPLE_RATE);
  const out = new Float32Array(len);
  for (let i = 0; i < len; i++) {
    const t = i / SAMPLE_RATE;
    const phase = 2 * Math.PI * freq * t;
    let wave;
    if (type === "sine") wave = Math.sin(phase);
    else if (type === "triangle") wave = (2 / Math.PI) * Math.asin(Math.sin(phase));
    else if (type === "square") wave = Math.sign(Math.sin(phase)) * 0.6;
    else wave = Math.sin(phase);
    out[i] = wave * gain * env(t, duration);
  }
  void startAt;
  return out;
}

function mix(parts, totalDuration) {
  const len = Math.round(totalDuration * SAMPLE_RATE);
  const out = new Float32Array(len);
  for (const { samples, offset } of parts) {
    const start = Math.round(offset * SAMPLE_RATE);
    for (let i = 0; i < samples.length; i++) {
      const idx = start + i;
      if (idx < len) out[idx] += samples[i];
    }
  }
  return out;
}

/** Soft-clip to keep the mix from distorting. */
function softClip(samples) {
  return samples.map((s) => Math.tanh(s * 1.2));
}

const sounds = {
  // Two rising notes: happy "ding".
  "correct.wav": softClip(
    mix(
      [
        { samples: tone(660, 0.12, { gain: 0.5 }), offset: 0 },
        { samples: tone(880, 0.22, { gain: 0.5 }), offset: 0.1 },
      ],
      0.36,
    ),
  ),
  // Descending buzz: gentle "not quite".
  "wrong.wav": softClip(
    mix(
      [
        { samples: tone(320, 0.14, { type: "triangle", gain: 0.45 }), offset: 0 },
        { samples: tone(200, 0.28, { type: "triangle", gain: 0.45 }), offset: 0.12 },
      ],
      0.44,
    ),
  ),
  // Tiny UI blip.
  "click.wav": softClip(mix([{ samples: tone(1000, 0.05, { gain: 0.3 }) }], 0.06)),
  // Rising arpeggio for unlocking a level.
  "levelup.wav": softClip(
    mix(
      [
        { samples: tone(523, 0.14, { gain: 0.4 }), offset: 0 },
        { samples: tone(659, 0.14, { gain: 0.4 }), offset: 0.12 },
        { samples: tone(784, 0.14, { gain: 0.4 }), offset: 0.24 },
        { samples: tone(1046, 0.4, { gain: 0.42 }), offset: 0.36 },
      ],
      0.8,
    ),
  ),
  // Sparkly upward swoosh for using a help.
  "help.wav": softClip(
    mix(
      [
        { samples: tone(1200, 0.08, { gain: 0.28 }), offset: 0 },
        { samples: tone(1600, 0.08, { gain: 0.26 }), offset: 0.07 },
        { samples: tone(2000, 0.12, { gain: 0.24 }), offset: 0.14 },
      ],
      0.3,
    ),
  ),
};

const outDir = resolve(process.cwd(), "public/sounds");
mkdirSync(outDir, { recursive: true });
console.log("🔊 Generating sound effects…");
for (const [name, samples] of Object.entries(sounds)) {
  const wav = encodeWav(samples);
  writeFileSync(resolve(outDir, name), wav);
  console.log(`  ✓ public/sounds/${name} (${(wav.length / 1024).toFixed(1)} KB)`);
}
console.log("✅ Sounds ready.");
