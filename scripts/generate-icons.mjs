import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const outDir = path.join(process.cwd(), 'public', 'icons');
fs.mkdirSync(outDir, { recursive: true });

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}

function makeChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crc]);
}

function encodePNG(width, height, rgba) {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (stride + 1)] = 0; // filter None
    rgba.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  }
  const compressed = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    signature,
    makeChunk('IHDR', ihdr),
    makeChunk('IDAT', compressed),
    makeChunk('IEND', Buffer.alloc(0)),
  ]);
}

function clamp(v, min = 0, max = 255) {
  return Math.max(min, Math.min(max, Math.round(v)));
}

function smoothstep(edge0, edge1, x) {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

function renderIcon(size, maskable = false) {
  const rgba = Buffer.alloc(size * size * 4);
  const cx = size / 2;
  const cy = size / 2;
  const scale = maskable ? 0.78 : 0.92;
  const cornerR = maskable ? 0 : size * 0.22;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      // Rounded square mask
      let alpha = 1;
      if (cornerR > 0) {
        const dx = Math.max(Math.abs(x - cx) - (size / 2 - cornerR), 0);
        const dy = Math.max(Math.abs(y - cy) - (size / 2 - cornerR), 0);
        const dist = Math.hypot(dx, dy);
        alpha = 1 - smoothstep(cornerR - 1.2, cornerR + 0.5, dist);
      }

      // Base deep obsidian space background
      const nx = (x - cx) / (size * 0.5);
      const ny = (y - cy) / (size * 0.5);
      const radial = Math.hypot(nx, ny);

      let r = 6 + 10 * Math.max(0, 1 - radial);
      let g = 6 + 8 * Math.max(0, 1 - radial);
      let b = 20 + 28 * Math.max(0, 1 - radial);

      // Aurora purple top-left
      const pDist = Math.hypot(nx + 0.45, ny + 0.45);
      const pGlow = Math.exp(-pDist * pDist * 2.1) * 0.65;
      r += 139 * pGlow;
      g += 92 * pGlow;
      b += 246 * pGlow;

      // Aurora cyan bottom-right
      const cDist = Math.hypot(nx - 0.5, ny - 0.45);
      const cGlow = Math.exp(-cDist * cDist * 2.0) * 0.55;
      r += 6 * cGlow;
      g += 182 * cGlow;
      b += 212 * cGlow;

      // Glowing orbital ring
      const orbX = nx / scale;
      const orbY = ny / scale;
      const rOrb = Math.hypot(orbX, orbY);
      const ring = Math.exp(-Math.pow((rOrb - 0.68) * 14, 2));
      const angle = Math.atan2(orbY, orbX);
      const mix = (Math.sin(angle + 0.7) + 1) * 0.5;
      const ringR = 139 * (1 - mix) + 34 * mix;
      const ringG = 92 * (1 - mix) + 211 * mix;
      const ringB = 246 * (1 - mix) + 238 * mix;
      r = r * (1 - ring * 0.85) + ringR * ring * 0.95;
      g = g * (1 - ring * 0.85) + ringG * ring * 0.95;
      b = b * (1 - ring * 0.85) + ringB * ring * 0.95;

      // Inner soft neon glow halo
      const innerHalo = Math.exp(-rOrb * rOrb * 3.8) * 0.35;
      r += 96 * innerHalo;
      g += 140 * innerHalo;
      b += 255 * innerHalo;

      // Stylized geometric futuristic "E" glyph made of 3 crisp glowing bars + spine
      const gx = orbX;
      const gy = orbY;
      const stroke = 0.085;
      const eLeft = -0.26;
      const eRight = 0.28;
      const inSpine = gx >= eLeft - stroke * 0.5 && gx <= eLeft + stroke * 0.85 && Math.abs(gy) <= 0.36;
      const inTop = gy >= -0.36 && gy <= -0.36 + stroke * 1.15 && gx >= eLeft && gx <= eRight;
      const inMid = Math.abs(gy) <= stroke * 0.55 && gx >= eLeft && gx <= eRight - 0.08;
      const inBot = gy <= 0.36 && gy >= 0.36 - stroke * 1.15 && gx >= eLeft && gx <= eRight;
      // Subtle cyan spark diamond at right end of middle bar
      const dDist = Math.abs(gx - (eRight + 0.01)) + Math.abs(gy);
      const inSpark = dDist <= 0.085;

      if (inSpine || inTop || inMid || inBot || inSpark) {
        const gMix = (gy + 0.36) / 0.72;
        const gr = inSpark ? 34 : 255 * (1 - gMix * 0.28) + 120 * gMix * 0.28;
        const gg = inSpark ? 211 : 255 * (1 - gMix * 0.12) + 230 * gMix * 0.12;
        const gb = 255;
        r = gr;
        g = gg;
        b = gb;
      }

      const idx = (y * size + x) * 4;
      rgba[idx] = clamp(r);
      rgba[idx + 1] = clamp(g);
      rgba[idx + 2] = clamp(b);
      rgba[idx + 3] = clamp(alpha * 255);
    }
  }
  return encodePNG(size, size, rgba);
}

const sizes = [72, 96, 128, 144, 152, 180, 192, 384, 512];
for (const size of sizes) {
  const png = renderIcon(size, false);
  const name = size === 180 ? 'apple-touch-icon.png' : `icon-${size}x${size}.png`;
  fs.writeFileSync(path.join(outDir, name), png);
}
fs.writeFileSync(path.join(outDir, 'maskable-512x512.png'), renderIcon(512, true));
console.log('Generated EATHER AI PWA icons in public/icons');

