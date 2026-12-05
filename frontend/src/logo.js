// লোগো ছোট করা ও চারপাশের সাদা/স্বচ্ছ জায়গা কাটা
export async function prepareLogo(src) {
  const img = new Image(); img.src = src; await img.decode();
  const scale = Math.min(1, 1200 / Math.max(img.naturalWidth, img.naturalHeight));
  const full = document.createElement('canvas');
  full.width = Math.round(img.naturalWidth * scale); full.height = Math.round(img.naturalHeight * scale);
  if (!full.width || !full.height) throw new Error('empty image');
  const g = full.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0, full.width, full.height);
  const px = g.getImageData(0, 0, full.width, full.height).data;
  let left = full.width, top = full.height, right = -1, bottom = -1;
  for (let y = 0; y < full.height; y++) for (let x = 0; x < full.width; x++) {
    const i = (y * full.width + x) * 4;
    if (px[i + 3] > 16 && (px[i] < 242 || px[i + 1] < 242 || px[i + 2] < 242)) {
      if (x < left) left = x; if (x > right) right = x; if (y < top) top = y; if (y > bottom) bottom = y;
    }
  }
  if (right < 0) { left = 0; top = 0; right = full.width - 1; bottom = full.height - 1; }
  const w = right - left + 1, h = bottom - top + 1;
  // server-এর সীমার ভেতরে না আসা পর্যন্ত ছোট করা
  for (let size = 600; size >= 100; size = Math.floor(size * 0.8)) {
    const k = Math.min(1, size / Math.max(w, h)), out = document.createElement('canvas');
    out.width = Math.max(1, Math.round(w * k)); out.height = Math.max(1, Math.round(h * k));
    out.getContext('2d').drawImage(full, left, top, w, h, 0, 0, out.width, out.height);
    const data = out.toDataURL('image/png');
    if (data.length < 450000) return data;
  }
  throw new Error('image too large');
}
