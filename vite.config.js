// vite.config.js
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import fs from 'fs';
import path from 'path';
import zlib from 'zlib';

// ============================================
// AUTOMATIC SQUARE PWA ICON GENERATOR
// Reads public/vision-earth-logo.png and builds exact
// 192x192 & 512x512 white-padded square PNGs so Android/iOS
// home screen & splash screen match your in-app logo card.
// ============================================
function decodePNG(buf) {
  let pos = 8;
  let width = 0, height = 0, bitDepth = 0, colorType = 0;
  const idatChunks = [];

  while (pos < buf.length) {
    const len = buf.readUInt32BE(pos);
    const type = buf.toString('ascii', pos + 4, pos + 8);
    const data = buf.subarray(pos + 8, pos + 8 + len);
    pos += 12 + len;

    if (type === 'IHDR') {
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
      bitDepth = data[8];
      colorType = data[9];
    } else if (type === 'IDAT') {
      idatChunks.push(data);
    } else if (type === 'IEND') {
      break;
    }
  }

  if (bitDepth !== 8 || (colorType !== 6 && colorType !== 2)) return null;

  const channels = colorType === 6 ? 4 : 3;
  const raw = zlib.inflateSync(Buffer.concat(idatChunks));
  const stride = width * channels;
  const rgba = Buffer.alloc(width * height * 4);
  const prevRow = Buffer.alloc(stride);

  let rPos = 0;
  for (let y = 0; y < height; y++) {
    const filter = raw[rPos++];
    const row = Buffer.from(raw.subarray(rPos, rPos + stride));
    rPos += stride;

    for (let i = 0; i < stride; i++) {
      const a = i >= channels ? row[i - channels] : 0;
      const b = prevRow[i];
      const c = i >= channels ? prevRow[i - channels] : 0;
      if (filter === 1) row[i] = (row[i] + a) & 0xff;
      else if (filter === 2) row[i] = (row[i] + b) & 0xff;
      else if (filter === 3) row[i] = (row[i] + ((a + b) >> 1)) & 0xff;
      else if (filter === 4) {
        const p = a + b - c;
        const pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
        row[i] = (row[i] + (pa <= pb && pa <= pc ? a : pb <= pc ? b : c)) & 0xff;
      }
    }
    row.copy(prevRow);

    for (let x = 0; x < width; x++) {
      const sIdx = x * channels;
      const dIdx = (y * width + x) * 4;
      rgba[dIdx] = row[sIdx];
      rgba[dIdx + 1] = row[sIdx + 1];
      rgba[dIdx + 2] = row[sIdx + 2];
      rgba[dIdx + 3] = channels === 4 ? row[sIdx + 3] : 255;
    }
  }
  return { width, height, rgba };
}

function encodePNG(width, height, rgba) {
  const crcTable = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    crcTable[n] = c;
  }
  const crc32 = (buf) => {
    let c = 0xffffffff;
    for (let i = 0; i < buf.length; i++) c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  };
  const chunk = (type, data) => {
    const tBuf = Buffer.from(type, 'ascii');
    const lenBuf = Buffer.alloc(4);
    lenBuf.writeUInt32BE(data.length, 0);
    const crcBuf = Buffer.alloc(4);
    crcBuf.writeUInt32BE(crc32(Buffer.concat([tBuf, data])), 0);
    return Buffer.concat([lenBuf, tBuf, data, crcBuf]);
  };

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;

  const raw = Buffer.alloc(height * (1 + width * 4));
  for (let y = 0; y < height; y++) {
    raw[y * (1 + width * 4)] = 0;
    rgba.copy(raw, y * (1 + width * 4) + 1, y * width * 4, (y + 1) * width * 4);
  }
  const idat = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    chunk('IDAT', idat),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

function renderSquareIcon(src, targetSize, innerRatio) {
  const out = Buffer.alloc(targetSize * targetSize * 4, 255); // Pure white #FFFFFF
  const maxInner = Math.round(targetSize * innerRatio);
  const scale = Math.min(maxInner / src.width, maxInner / src.height);
  const drawW = Math.round(src.width * scale);
  const drawH = Math.round(src.height * scale);
  const offsetX = Math.floor((targetSize - drawW) / 2);
  const offsetY = Math.floor((targetSize - drawH) / 2);

  for (let y = 0; y < drawH; y++) {
    const sy = Math.min(src.height - 1, Math.floor(y / scale));
    for (let x = 0; x < drawW; x++) {
      const sx = Math.min(src.width - 1, Math.floor(x / scale));
      const sIdx = (sy * src.width + sx) * 4;
      const dIdx = ((offsetY + y) * targetSize + (offsetX + x)) * 4;
      const alpha = src.rgba[sIdx + 3] / 255;
      out[dIdx] = Math.round(src.rgba[sIdx] * alpha + 255 * (1 - alpha));
      out[dIdx + 1] = Math.round(src.rgba[sIdx + 1] * alpha + 255 * (1 - alpha));
      out[dIdx + 2] = Math.round(src.rgba[sIdx + 2] * alpha + 255 * (1 - alpha));
      out[dIdx + 3] = 255;
    }
  }
  return encodePNG(targetSize, targetSize, out);
}

function generatePwaIconsPlugin() {
  return {
    name: 'generate-ve-pwa-icons',
    buildStart() {
      try {
        const publicDir = path.resolve(__dirname, 'public');
        const logoPath = path.join(publicDir, 'vision-earth-logo.png');
        if (!fs.existsSync(logoPath)) return;

        const src = decodePNG(fs.readFileSync(logoPath));
        if (!src) return;

        // Standard "any" icons (82% logo fill on white square -> splash screen & iOS)
        fs.writeFileSync(path.join(publicDir, 'pwa-192x192.png'), renderSquareIcon(src, 192, 0.82));
        fs.writeFileSync(path.join(publicDir, 'pwa-512x512.png'), renderSquareIcon(src, 512, 0.82));

        // Adaptive "maskable" icon (62% logo fill -> inside Android safe zone so VEC never crops)
        fs.writeFileSync(path.join(publicDir, 'pwa-maskable-512x512.png'), renderSquareIcon(src, 512, 0.62));
      } catch (e) {
        console.warn('PWA icon generation skipped:', e.message);
      }
    },
  };
}

export default defineConfig({
  plugins: [
    generatePwaIconsPlugin(),
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      injectRegister: 'auto',
      includeAssets: [
        'vision-earth-logo.png',
        'pwa-192x192.png',
        'pwa-512x512.png',
        'pwa-maskable-512x512.png',
      ],
      manifest: {
        id: '/',
        name: 'Vision Earthcare HRMS',
        short_name: 'VE HRMS',
        description: 'Smart Attendance for a Better Tomorrow',
        theme_color: '#10B981',
        background_color: '#FFFFFF',
        display: 'standalone',
        orientation: 'portrait',
        scope: '/',
        start_url: '/',
        categories: ['business', 'productivity'],
        icons: [
          {
            src: '/pwa-192x192.png',
            sizes: '192x192',
            type: 'image/png',
            purpose: 'any',
          },
          {
            src: '/pwa-512x512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any',
          },
          {
            src: '/pwa-maskable-512x512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },
      workbox: {
        cleanupOutdatedCaches: true,
        clientsClaim: true,
        skipWaiting: true,
        globPatterns: ['**/*.{js,css,html,ico,png,svg,woff,woff2}'],
        runtimeCaching: [
          {
            urlPattern: /^https:\/\/oablorvlulbsdftexdmg\.supabase\.co\/.*/i,
            handler: 'NetworkFirst',
            options: {
              cacheName: 'supabase-cache',
              expiration: {
                maxEntries: 50,
                maxAgeSeconds: 60 * 60 * 24,
              },
            },
          },
        ],
      },
      devOptions: {
        enabled: true,
        type: 'module',
        navigateFallback: 'index.html',
        suppressWarnings: true,
      },
    }),
  ],
  server: {
    port: 3000,
    open: true,
  },
  build: {
    outDir: 'dist',
    sourcemap: false,
    minify: 'terser',
    chunkSizeWarningLimit: 1000,
    rollupOptions: {
      output: {
        manualChunks: (id) => {
          if (id.includes('node_modules')) {
            if (
              id.includes('react') ||
              id.includes('react-dom') ||
              id.includes('react-router-dom')
            ) {
              return 'react-vendor';
            }
            if (id.includes('@supabase')) {
              return 'supabase-vendor';
            }
            if (id.includes('recharts')) {
              return 'chart-vendor';
            }
            if (id.includes('react-hot-toast')) {
              return 'ui-vendor';
            }
            if (id.includes('@mui')) {
              return 'mui-vendor';
            }
            return 'vendor';
          }
        },
      },
    },
  },
  preview: {
    port: 3000,
  },
});