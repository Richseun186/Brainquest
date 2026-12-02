/**
 * Generates the PWA icon set as real PNG files (no dependencies).
 * Run: node scripts/gen-icons.mjs
 *
 * Produces:
 *   public/icons/icon-192.png
 *   public/icons/icon-512.png
 *   public/icons/maskable-512.png
 *   public/icons/apple-touch-icon.png   (180)
 *   src/app/icon.png                    (Next.js favicon)
 *   src/app/apple-icon.png              (Next.js apple touch icon)
 */
import { deflateSync } from "node:zlib";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";

/* ----------------------------- PNG encoding ----------------------------- */

const CRC_TABLE = (() => {
  const table = new Int32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c;
  }
  return table;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, "ascii");
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function encodePng(width, height, rgba) {
  const sig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;
  const raw = Buffer.alloc((width * 4 + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (width * 4 + 1)] = 0; // filter: none
    rgba.copy(raw, y * (width * 4 + 1) + 1, y * width * 4, (y + 1) * width * 4);
  }
  return Buffer.concat([sig, chunk("IHDR", ihdr), chunk("IDAT", deflateSync(raw, { level: 9 })), chunk("IEND", Buffer.alloc(0))]);
}

/* ------------------------------- Canvas --------------------------------- */

function makeCanvas(size) {
  return { size, data: Buffer.alloc(size * size * 4) };
}

function blend(canvas, x, y, [r, g, b], a = 1) {
  if (x < 0 || y < 0 || x >= canvas.size || y >= canvas.size || a <= 0) return;
  const i = (y * canvas.size + x) * 4;
  const d = canvas.data;
  const inv = 1 - a;
  d[i] = Math.round(r * a + d[i] * inv);
  d[i + 1] = Math.round(g * a + d[i + 1] * inv);
  d[i + 2] = Math.round(b * a + d[i + 2] * inv);
  d[i + 3] = Math.round(255 * a + d[i + 3] * inv);
}

/** Anti-aliased circle: supersample coverage at the edge. */
function circle(canvas, cx, cy, radius, color, alpha = 1) {
  const minX = Math.floor(cx - radius - 2);
  const maxX = Math.ceil(cx + radius + 2);
  const minY = Math.floor(cy - radius - 2);
  const maxY = Math.ceil(cy + radius + 2);
  const SS = 3;
  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      let hits = 0;
      for (let sy = 0; sy < SS; sy++) {
        for (let sx = 0; sx < SS; sx++) {
          const px = x + (sx + 0.5) / SS;
          const py = y + (sy + 0.5) / SS;
          const dx = px - cx;
          const dy = py - cy;
          if (dx * dx + dy * dy <= radius * radius) hits++;
        }
      }
      if (hits > 0) blend(canvas, x, y, color, (alpha * hits) / (SS * SS));
    }
  }
}

/** Rounded rectangle (used for the app background + ear tufts). */
function roundedRect(canvas, x0, y0, w, h, radius, color, alpha = 1) {
  const SS = 3;
  const inRect = (px, py) => {
    if (px < x0 || py < y0 || px > x0 + w || py > y0 + h) return false;
    const rx = Math.min(Math.max(px, x0 + radius), x0 + w - radius);
    const ry = Math.min(Math.max(py, y0 + radius), y0 + h - radius);
    const dx = px - rx;
    const dy = py - ry;
    return dx * dx + dy * dy <= radius * radius || (px >= x0 + radius && px <= x0 + w - radius) || (py >= y0 + radius && py <= y0 + h - radius);
  };
  for (let y = Math.floor(y0); y < Math.ceil(y0 + h); y++) {
    for (let x = Math.floor(x0); x < Math.ceil(x0 + w); x++) {
      let hits = 0;
      for (let sy = 0; sy < SS; sy++) {
        for (let sx = 0; sx < SS; sx++) {
          if (inRect(x + (sx + 0.5) / SS, y + (sy + 0.5) / SS)) hits++;
        }
      }
      if (hits > 0) blend(canvas, x, y, color, (alpha * hits) / (SS * SS));
    }
  }
}

function triangle(canvas, p1, p2, p3, color, alpha = 1) {
  const minX = Math.floor(Math.min(p1[0], p2[0], p3[0]));
  const maxX = Math.ceil(Math.max(p1[0], p2[0], p3[0]));
  const minY = Math.floor(Math.min(p1[1], p2[1], p3[1]));
  const maxY = Math.ceil(Math.max(p1[1], p2[1], p3[1]));
  const sign = (a, b, c) => (a[0] - c[0]) * (b[1] - c[1]) - (b[0] - c[0]) * (a[1] - c[1]);
  const SS = 3;
  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      let hits = 0;
      for (let sy = 0; sy < SS; sy++) {
        for (let sx = 0; sx < SS; sx++) {
          const p = [x + (sx + 0.5) / SS, y + (sy + 0.5) / SS];
          const d1 = sign(p, p1, p2);
          const d2 = sign(p, p2, p3);
          const d3 = sign(p, p3, p1);
          const hasNeg = d1 < 0 || d2 < 0 || d3 < 0;
          const hasPos = d1 > 0 || d2 > 0 || d3 > 0;
          if (!(hasNeg && hasPos)) hits++;
        }
      }
      if (hits > 0) blend(canvas, x, y, color, (alpha * hits) / (SS * SS));
    }
  }
}

/* ------------------------------- Drawing -------------------------------- */

const BRAND = [47, 131, 255];
const GRAPE = [139, 92, 246];
const CORAL = [255, 107, 107];
const WHITE = [255, 255, 255];
const INK = [23, 37, 84];
const SUNNY = [255, 201, 60];

function drawIcon(size, { maskable = false } = {}) {
  const canvas = makeCanvas(size);
  const s = size / 512;

  // Background: vertical brand → grape gradient inside a rounded square.
  const pad = maskable ? 0 : Math.round(28 * s);
  const radius = maskable ? 0 : Math.round(112 * s);
  const bgW = size - pad * 2;
  for (let y = 0; y < size; y++) {
    const t = y / (size - 1);
    const col = [
      Math.round(BRAND[0] + (GRAPE[0] - BRAND[0]) * t),
      Math.round(BRAND[1] + (GRAPE[1] - BRAND[1]) * t),
      Math.round(BRAND[2] + (GRAPE[2] - BRAND[2]) * t),
    ];
    roundedRectPixelRow(canvas, pad, y, bgW, col, radius, maskable);
  }

  // Owl. Everything scales with `s` around the 512 design grid.
  const cx = size / 2;
  const headCy = Math.round(size * 0.52);
  const headR = Math.round(size * 0.27);

  // Ear tufts
  triangle(canvas, [cx - headR * 0.85, headCy - headR * 0.55], [cx - headR * 0.3, headCy - headR * 1.35], [cx - headR * 0.05, headCy - headR * 0.6], WHITE);
  triangle(canvas, [cx + headR * 0.85, headCy - headR * 0.55], [cx + headR * 0.3, headCy - headR * 1.35], [cx + headR * 0.05, headCy - headR * 0.6], WHITE);

  // Head
  circle(canvas, cx, headCy, headR, WHITE);
  // Belly
  circle(canvas, cx, headCy + headR * 0.62, headR * 0.72, [238, 246, 255]);

  // Eyes
  const eyeDx = headR * 0.42;
  const eyeR = headR * 0.32;
  circle(canvas, cx - eyeDx, headCy - headR * 0.12, eyeR, SUNNY);
  circle(canvas, cx + eyeDx, headCy - headR * 0.12, eyeR, SUNNY);
  circle(canvas, cx - eyeDx, headCy - headR * 0.12, eyeR * 0.5, INK);
  circle(canvas, cx + eyeDx, headCy - headR * 0.12, eyeR * 0.5, INK);
  circle(canvas, cx - eyeDx + eyeR * 0.18, headCy - headR * 0.12 - eyeR * 0.18, eyeR * 0.16, WHITE, 0.95);
  circle(canvas, cx + eyeDx + eyeR * 0.18, headCy - headR * 0.12 - eyeR * 0.18, eyeR * 0.16, WHITE, 0.95);

  // Beak
  triangle(canvas, [cx, headCy + headR * 0.3], [cx - headR * 0.16, headCy + headR * 0.02], [cx + headR * 0.16, headCy + headR * 0.02], CORAL);

  return canvas;
}

function roundedRectPixelRow(canvas, pad, y, bgW, col, radius, maskable) {
  const s = canvas.size / 512;
  for (let x = 0; x < canvas.size; x++) {
    let inside = true;
    if (!maskable) {
      const r = radius;
      const x0 = pad;
      const y0 = pad;
      const x1 = pad + bgW;
      const y1 = pad + bgW;
      const rx = Math.min(Math.max(x, x0 + r), x1 - r);
      const ry = Math.min(Math.max(y, y0 + r), y1 - r);
      const dx = x - rx;
      const dy = y - ry;
      if (x < x0 || x > x1 || y < y0 || y > y1) inside = false;
      else if (dx * dx + dy * dy > r * r) inside = false;
    }
    if (inside) {
      const i = (y * canvas.size + x) * 4;
      canvas.data[i] = col[0];
      canvas.data[i + 1] = col[1];
      canvas.data[i + 2] = col[2];
      canvas.data[i + 3] = 255;
    }
  }
  void s;
}

/* -------------------------------- Output -------------------------------- */

const outDir = resolve(process.cwd(), "public/icons");
mkdirSync(outDir, { recursive: true });
mkdirSync(resolve(process.cwd(), "src/app"), { recursive: true });

function write(path, size, opts) {
  const canvas = drawIcon(size, opts);
  const png = encodePng(size, size, canvas.data);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, png);
  console.log(`  ✓ ${path.replace(process.cwd() + "/", "")} (${size}×${size})`);
}

console.log("🎨 Generating PWA icons…");
write(resolve(outDir, "icon-192.png"), 192);
write(resolve(outDir, "icon-512.png"), 512);
write(resolve(outDir, "maskable-512.png"), 512, { maskable: true });
write(resolve(outDir, "apple-touch-icon.png"), 180);
write(resolve(process.cwd(), "src/app/icon.png"), 192);
write(resolve(process.cwd(), "src/app/apple-icon.png"), 180);
console.log("✅ Icons ready.");
