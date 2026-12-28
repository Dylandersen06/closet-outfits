// "Studio" cleanup: makes a clothing photo look like a store listing.
// 1) removes the background on the device (no upload, no cost)
// 2) centers the piece on a clean backdrop with a soft shadow
// 3) gives the lighting a small lift
// If background removal can't run (old phone, no connection for the first download),
// it still frames the piece neatly with the lighting fix.

const BACKDROP = '#f1ece4';
const OUT_W = 800;
const OUT_H = 1000; // 4:5, like a product listing

let removerPromise = null;
let removerFailed = false;

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

async function dataUrlToBlob(dataUrl) {
  return (await fetch(dataUrl)).blob();
}

function getRemover() {
  if (!removerPromise) {
    removerPromise = import('@imgly/background-removal').then((m) => m.removeBackground);
  }
  return removerPromise;
}

// Start downloading the background-removal model early so the first photo is quicker.
export function warmUpStudio() {
  getRemover().catch(() => {});
}

// Finds the box around the non-transparent pixels, so the piece can be centered.
function opaqueBounds(img) {
  const c = document.createElement('canvas');
  const scale = Math.min(1, 300 / Math.max(img.width, img.height));
  c.width = Math.max(1, Math.round(img.width * scale));
  c.height = Math.max(1, Math.round(img.height * scale));
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(img, 0, 0, c.width, c.height);
  const { data, width, height } = ctx.getImageData(0, 0, c.width, c.height);
  let x0 = width, y0 = height, x1 = -1, y1 = -1, count = 0;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (data[(y * width + x) * 4 + 3] > 40) {
        count++;
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
    }
  }
  // almost nothing left means the cutout failed: keep the whole picture
  if (x1 < 0 || count < width * height * 0.02) return null;
  return { x: x0 / scale, y: y0 / scale, w: (x1 - x0 + 1) / scale, h: (y1 - y0 + 1) / scale };
}

function compose(img, bounds, cutout) {
  const c = document.createElement('canvas');
  c.width = OUT_W;
  c.height = OUT_H;
  const ctx = c.getContext('2d');
  ctx.fillStyle = BACKDROP;
  ctx.fillRect(0, 0, OUT_W, OUT_H);

  const src = bounds || { x: 0, y: 0, w: img.width, h: img.height };
  const pad = cutout ? 0.12 : 0.06;
  const maxW = OUT_W * (1 - pad * 2);
  const maxH = OUT_H * (1 - pad * 2) - (cutout ? 40 : 0);
  const s = Math.min(maxW / src.w, maxH / src.h);
  const w = src.w * s;
  const h = src.h * s;
  const x = (OUT_W - w) / 2;
  const y = (OUT_H - h) / 2 - (cutout ? 16 : 0);

  if (cutout) {
    // soft floor shadow
    ctx.save();
    ctx.filter = 'blur(18px)';
    ctx.fillStyle = 'rgba(40, 30, 20, 0.22)';
    ctx.beginPath();
    ctx.ellipse(OUT_W / 2, y + h + 14, w * 0.42, 18, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    // a faint shadow that follows the garment's outline
    ctx.save();
    ctx.shadowColor = 'rgba(40, 30, 20, 0.18)';
    ctx.shadowBlur = 24;
    ctx.shadowOffsetY = 10;
  }
  ctx.filter = 'brightness(1.04) contrast(1.06) saturate(1.06)';
  ctx.drawImage(img, src.x, src.y, src.w, src.h, x, y, w, h);
  if (cutout) ctx.restore();
  ctx.filter = 'none';
  return c.toDataURL('image/jpeg', 0.86);
}

// The cut-out piece alone on a transparent background, trimmed and shrunk, for dressing the mannequin.
function cutoutOnly(img, b) {
  const s = Math.min(1, 700 / Math.max(b.w, b.h));
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(b.w * s));
  c.height = Math.max(1, Math.round(b.h * s));
  const ctx = c.getContext('2d');
  ctx.filter = 'brightness(1.04) contrast(1.06) saturate(1.06)';
  ctx.drawImage(img, b.x, b.y, b.w, b.h, 0, 0, c.width, c.height);
  const webp = c.toDataURL('image/webp', 0.85);
  return webp.startsWith('data:image/webp') ? webp : c.toDataURL('image/png');
}

// Takes a JPEG data URL of one item (already cropped).
// Returns { image: store-style JPEG, cutout: transparent image or null }.
export async function studioPhoto(dataUrl) {
  if (!removerFailed) {
    try {
      const remove = await getRemover();
      const blob = await remove(await dataUrlToBlob(dataUrl), {
        model: 'isnet_quint8',
        output: { format: 'image/png' },
      });
      const url = URL.createObjectURL(blob);
      try {
        const img = await loadImage(url);
        const bounds = opaqueBounds(img);
        if (bounds) return { image: compose(img, bounds, true), cutout: cutoutOnly(img, bounds) };
      } finally {
        URL.revokeObjectURL(url);
      }
    } catch {
      removerFailed = true; // don't keep retrying on a device that can't run it
    }
  }
  const img = await loadImage(dataUrl);
  return { image: compose(img, null, false), cutout: null };
}
