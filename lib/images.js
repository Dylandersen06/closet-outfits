// All photo work happens in the browser, so uploads stay small.

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

// Shrinks a photo file and returns a JPEG data URL.
export async function resizeImage(file, max = 1280, quality = 0.85) {
  const isBitmap = typeof ImageBitmap !== 'undefined' && file instanceof ImageBitmap;
  const url = isBitmap ? null : URL.createObjectURL(file);
  try {
    const img = isBitmap ? file : await loadImage(url);
    const scale = Math.min(1, max / Math.max(img.width, img.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(img.width * scale);
    canvas.height = Math.round(img.height * scale);
    canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/jpeg', quality);
  } finally {
    if (url) URL.revokeObjectURL(url);
    if (isBitmap) file.close?.();
  }
}

// Cuts one item out of a photo. box = [left, top, right, bottom] on a 0-1000 scale.
// Adds a little margin and returns a square-ish JPEG of at most `max` px.
export async function cropImage(dataUrl, box, max = 700, quality = 0.82) {
  const img = await loadImage(dataUrl);
  const [l, t, r, b] = box;
  const pad = 0.025;
  let x0 = Math.max(0, (l / 1000 - pad) * img.width);
  let y0 = Math.max(0, (t / 1000 - pad) * img.height);
  let x1 = Math.min(img.width, (r / 1000 + pad) * img.width);
  let y1 = Math.min(img.height, (b / 1000 + pad) * img.height);
  const w = Math.max(1, x1 - x0);
  const h = Math.max(1, y1 - y0);
  const scale = Math.min(1, max / Math.max(w, h));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(w * scale);
  canvas.height = Math.round(h * scale);
  canvas.getContext('2d').drawImage(img, x0, y0, w, h, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL('image/jpeg', quality);
}

// Shrinks a whole photo (used when a photo is kept as one item).
export function shrinkDataUrl(dataUrl, max = 700, quality = 0.82) {
  return cropImage(dataUrl, [0, 0, 1000, 1000], max, quality);
}
