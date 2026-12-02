/**
 * Generates the game's sound effects as 16-bit mono WAV files.
 * Run: node scripts/gen-sounds.mjs
 *
 * Everything is synthesized from scratch — no binary assets to source — with a
 * small DSP toolkit: ADSR envelopes, additive & FM (bell) tones, swept filtered
 * noise and a lightweight parallel-comb reverb so the effects sit in a soft,
 * polished "room" instead of clicking dryly.
 *
 * Output: public/sounds/{click,pop,correct,wrong,help,whoosh,levelup,complete}.wav
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

const SAMPLE_RATE = 44100;
const TAU = Math.PI * 2;

/* ---- WAV encoding -------------------------------------------------------- */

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

/* ---- Envelopes & oscillators --------------------------------------------- */

function adsr(t, dur, { attack = 0.005, decay = 0.08, sustain = 0.5, release = 0.18 } = {}) {
  if (t < 0 || t >= dur) return 0;
  if (t < attack) return t / attack;
  if (t < attack + decay) return 1 - (1 - sustain) * ((t - attack) / decay);
  const releaseStart = Math.max(attack + decay, dur - release);
  if (t < releaseStart) return sustain;
  return sustain * Math.max(0, (dur - t) / (dur - releaseStart));
}

function wave(type, phase) {
  switch (type) {
    case "triangle":
      return (2 / Math.PI) * Math.asin(Math.sin(phase));
    case "saw":
      return 2 * ((phase / TAU) % 1) - 1;
    case "square":
      return Math.sin(phase) >= 0 ? 1 : -1;
    default:
      return Math.sin(phase);
  }
}

/** Additive tone: a fundamental plus optional harmonic partials. */
function tone(freq, dur, { type = "sine", gain = 0.5, harmonics = [1], env = {} } = {}) {
  const len = Math.round(dur * SAMPLE_RATE);
  const out = new Float32Array(len);
  for (let i = 0; i < len; i++) {
    const t = i / SAMPLE_RATE;
    let v = 0;
    for (let h = 0; h < harmonics.length; h++) {
      v += harmonics[h] * wave(type, TAU * freq * (h + 1) * t);
    }
    out[i] = v * gain * adsr(t, dur, env);
  }
  return out;
}

/** FM "bell": a bright, warm chime shape for reward sounds. */
function bell(freq, dur, { gain = 0.5, ratio = 3.01, index = 3.2, decay = 5 } = {}) {
  const len = Math.round(dur * SAMPLE_RATE);
  const out = new Float32Array(len);
  for (let i = 0; i < len; i++) {
    const t = i / SAMPLE_RATE;
    const attack = Math.min(1, t / 0.003); // tiny ramp so the note doesn't click
    const mod = index * Math.exp(-t * decay) * Math.sin(TAU * freq * ratio * t);
    out[i] = Math.sin(TAU * freq * t + mod) * gain * attack * Math.exp(-t * decay * 0.7);
  }
  return out;
}

/** Short pitch-swept tone (for pops / bubbles). */
function chirp(f0, f1, dur, { gain = 0.5, type = "sine" } = {}) {
  const len = Math.round(dur * SAMPLE_RATE);
  const out = new Float32Array(len);
  let phase = 0;
  for (let i = 0; i < len; i++) {
    const t = i / len;
    const f = f0 * Math.pow(f1 / f0, t);
    phase += (TAU * f) / SAMPLE_RATE;
    out[i] = wave(type, phase) * gain * Math.pow(1 - t, 2);
  }
  return out;
}

/** Band-limited noise with an exponential cutoff sweep. */
function noise(dur, { gain = 0.4, from = 4000, to = 800, shape = "fall" } = {}) {
  const len = Math.round(dur * SAMPLE_RATE);
  const out = new Float32Array(len);
  let lp = 0;
  for (let i = 0; i < len; i++) {
    const t = i / len;
    const cutoff = from * Math.pow(to / from, t);
    const a = Math.min(1, (TAU * cutoff) / SAMPLE_RATE);
    lp += a * (Math.random() * 2 - 1 - lp);
    const amp = shape === "swell" ? Math.sin(Math.PI * t) : Math.pow(1 - t, 1.5);
    out[i] = lp * gain * amp;
  }
  return out;
}

/* ---- Mixing & space ------------------------------------------------------ */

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

/** A small parallel-comb reverb tail — cheap, but adds a polished "room". */
function reverb(input, { wet = 0.28, decay = 0.72 } = {}) {
  const wetBuf = new Float32Array(input.length);
  [0.0297, 0.0371, 0.0411, 0.0437].forEach((seconds, k) => {
    const D = Math.round(seconds * SAMPLE_RATE);
    const buf = new Float32Array(D);
    const fb = decay * (0.92 - k * 0.06);
    let idx = 0;
    for (let i = 0; i < input.length; i++) {
      const y = buf[idx];
      buf[idx] = input[i] + y * fb;
      wetBuf[i] += y * 0.25;
      idx = (idx + 1) % D;
    }
  });
  const out = new Float32Array(input.length);
  for (let i = 0; i < out.length; i++) out[i] = input[i] + wetBuf[i] * wet;
  return out;
}

/** Soft-clip, normalize to a target peak and fade the edges to avoid clicks. */
function finalize(samples, { peak = 0.9, fade = 0.004 } = {}) {
  const out = Float32Array.from(samples);
  for (let i = 0; i < out.length; i++) out[i] = Math.tanh(out[i] * 1.15);
  let max = 0;
  for (let i = 0; i < out.length; i++) max = Math.max(max, Math.abs(out[i]));
  if (max > 0) {
    const g = peak / max;
    for (let i = 0; i < out.length; i++) out[i] *= g;
  }
  const f = Math.max(1, Math.round(fade * SAMPLE_RATE));
  for (let i = 0; i < f && i < out.length; i++) {
    const a = i / f;
    out[i] *= a;
    out[out.length - 1 - i] *= a;
  }
  return out;
}

/* ---- The sound bank ------------------------------------------------------ */

const sounds = {
  // Soft UI tick — a muted noise snap plus a faint blip.
  "click.wav": finalize(
    mix(
      [
        { samples: noise(0.028, { gain: 0.3, from: 6500, to: 1800 }), offset: 0 },
        {
          samples: tone(2000, 0.045, {
            gain: 0.16,
            env: { attack: 0.001, decay: 0.02, sustain: 0, release: 0.02 },
          }),
          offset: 0,
        },
      ],
      0.07,
    ),
    { peak: 0.5 },
  ),

  // Bubbly pop for placing a letter tile (4 Pics 1 Word).
  "pop.wav": finalize(
    mix(
      [
        { samples: chirp(820, 300, 0.11, { gain: 0.5 }), offset: 0 },
        { samples: noise(0.02, { gain: 0.18, from: 6000, to: 2500 }), offset: 0 },
      ],
      0.14,
    ),
    { peak: 0.7 },
  ),

  // Two rising bell notes — a bright, happy "ding".
  "correct.wav": finalize(
    reverb(
      mix(
        [
          { samples: bell(659.25, 0.5, { gain: 0.5, decay: 6 }), offset: 0 },
          { samples: bell(987.77, 0.6, { gain: 0.45, decay: 5 }), offset: 0.085 },
        ],
        0.8,
      ),
    ),
  ),

  // Gentle descending minor third with a soft thud — "not quite", never harsh.
  "wrong.wav": finalize(
    reverb(
      mix(
        [
          {
            samples: tone(392, 0.22, {
              type: "triangle",
              gain: 0.4,
              harmonics: [1, 0.5, 0.2],
              env: { attack: 0.005, decay: 0.1, sustain: 0.4, release: 0.15 },
            }),
            offset: 0,
          },
          {
            samples: tone(311.13, 0.34, {
              type: "triangle",
              gain: 0.4,
              harmonics: [1, 0.5, 0.2],
              env: { attack: 0.005, decay: 0.12, sustain: 0.4, release: 0.2 },
            }),
            offset: 0.13,
          },
          {
            samples: tone(98, 0.2, {
              gain: 0.3,
              env: { attack: 0.004, decay: 0.08, sustain: 0, release: 0.1 },
            }),
            offset: 0.13,
          },
        ],
        0.6,
      ),
      { wet: 0.18 },
    ),
  ),

  // Magic shimmer for spending a help — a quick high bell arpeggio + sparkle.
  "help.wav": finalize(
    reverb(
      mix(
        [
          { samples: bell(1046.5, 0.3, { gain: 0.32, decay: 7 }), offset: 0 },
          { samples: bell(1318.5, 0.3, { gain: 0.3, decay: 7 }), offset: 0.06 },
          { samples: bell(1567.98, 0.42, { gain: 0.3, decay: 6 }), offset: 0.12 },
          { samples: noise(0.3, { gain: 0.12, from: 3000, to: 9000, shape: "swell" }), offset: 0.05 },
        ],
        0.62,
      ),
      { wet: 0.45 },
    ),
  ),

  // Airy upward whoosh for moving to the next question.
  "whoosh.wav": finalize(reverb(noise(0.3, { gain: 0.3, from: 500, to: 5200, shape: "swell" }), { wet: 0.2 }), {
    peak: 0.6,
  }),

  // Triumphant arpeggio for unlocking a level.
  "levelup.wav": finalize(
    reverb(
      mix(
        [
          { samples: bell(523.25, 0.5, { gain: 0.42, decay: 6 }), offset: 0 },
          { samples: bell(659.25, 0.5, { gain: 0.42, decay: 6 }), offset: 0.12 },
          { samples: bell(783.99, 0.5, { gain: 0.42, decay: 6 }), offset: 0.24 },
          { samples: bell(1046.5, 0.9, { gain: 0.46, decay: 4 }), offset: 0.36 },
          { samples: noise(0.7, { gain: 0.1, from: 4000, to: 9000, shape: "swell" }), offset: 0.36 },
        ],
        1.3,
      ),
      { wet: 0.5 },
    ),
  ),

  // Bigger celebration fanfare for passing the daily checkpoint.
  "complete.wav": finalize(
    reverb(
      mix(
        [
          { samples: bell(523.25, 0.6, { gain: 0.4, decay: 6 }), offset: 0 },
          { samples: bell(659.25, 0.6, { gain: 0.4, decay: 6 }), offset: 0.11 },
          { samples: bell(783.99, 0.6, { gain: 0.4, decay: 6 }), offset: 0.22 },
          { samples: bell(1046.5, 0.8, { gain: 0.42, decay: 5 }), offset: 0.33 },
          { samples: bell(1318.5, 1.2, { gain: 0.4, decay: 3.5 }), offset: 0.44 },
          { samples: bell(1567.98, 1.3, { gain: 0.36, decay: 3 }), offset: 0.55 },
          { samples: noise(1.0, { gain: 0.1, from: 5000, to: 10000, shape: "swell" }), offset: 0.44 },
        ],
        1.9,
      ),
      { wet: 0.55 },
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
