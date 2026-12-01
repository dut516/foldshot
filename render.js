// Pure rendering helpers (no DOM except canvas). Used by the app and by the tests.

/** 'fill' = crop to fill (for real captures with the right shape); 'frame' = screenshot on a background with an optional caption. */
export function pickMode(img, target, mode) {
  if (mode === 'fill' || mode === 'frame') return mode;
  const a = img.width / img.height;
  const b = target.w / target.h;
  return Math.abs(a - b) / b < 0.06 ? 'fill' : 'frame';
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function wrap(ctx, text, maxWidth, maxLines) {
  const words = String(text).split(/\s+/).filter(Boolean);
  const lines = [];
  let line = '';
  const pushWordByChars = (word) => { // for CJK text without spaces
    for (const ch of word) {
      if (ctx.measureText(line + ch).width > maxWidth && line) { lines.push(line); line = ch; } else line += ch;
    }
  };
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width <= maxWidth) { line = test; continue; }
    if (line) { lines.push(line); line = ''; }
    if (ctx.measureText(w).width > maxWidth) pushWordByChars(w); else line = w;
  }
  if (line) lines.push(line);
  if (lines.length > maxLines) {
    const kept = lines.slice(0, maxLines);
    kept[maxLines - 1] = kept[maxLines - 1].replace(/.?$/, '…');
    return kept;
  }
  return lines;
}

/**
 * Render one store image.
 * opts: { mode, bg1, bg2, caption, captionColor, fontScale, bezel, radius, fontFamily }
 */
export function renderShot(img, target, opts = {}) {
  const W = target.w;
  const H = target.h;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d', { alpha: false });
  const mode = pickMode(img, target, opts.mode || 'auto');

  // background (always opaque: stores reject alpha / black bars)
  const g = ctx.createLinearGradient(0, 0, W * 0.3, H);
  g.addColorStop(0, opts.bg1 || '#1f2a44');
  g.addColorStop(1, opts.bg2 || opts.bg1 || '#3b5bdb');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);

  if (mode === 'fill') {
    const s = Math.max(W / img.width, H / img.height);
    const dw = img.width * s;
    const dh = img.height * s;
    ctx.drawImage(img, (W - dw) / 2, (H - dh) / 2, dw, dh);
    return { canvas, mode };
  }

  const m = Math.min(W, H);
  const pad = m * 0.06;
  let top = pad;
  const caption = (opts.caption || '').trim();
  if (caption) {
    const size = Math.round(m * 0.058 * (opts.fontScale || 1));
    ctx.font = `700 ${size}px ${opts.fontFamily || 'system-ui, -apple-system, "Segoe UI", "Noto Sans KR", "Noto Sans JP", "Noto Sans SC", sans-serif'}`;
    ctx.fillStyle = opts.captionColor || '#ffffff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    const lines = wrap(ctx, caption, W - pad * 2, 2);
    const lh = size * 1.22;
    lines.forEach((ln, i) => ctx.fillText(ln, W / 2, top + i * lh));
    top += lines.length * lh + pad * 0.7;
  }

  const boxW = W - pad * 2;
  const boxH = H - top - pad;
  const s = Math.min(boxW / img.width, boxH / img.height);
  const dw = img.width * s;
  const dh = img.height * s;
  const x = (W - dw) / 2;
  const y = top + (boxH - dh) / 2;
  const r = Math.min(dw, dh) * (opts.radius ?? 0.045);

  if (opts.bezel !== false) {
    const b = m * 0.014;
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.35)';
    ctx.shadowBlur = m * 0.04;
    ctx.shadowOffsetY = m * 0.012;
    ctx.fillStyle = '#111317';
    roundRect(ctx, x - b, y - b, dw + b * 2, dh + b * 2, r + b);
    ctx.fill();
    ctx.restore();
  } else {
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.3)';
    ctx.shadowBlur = m * 0.035;
    ctx.shadowOffsetY = m * 0.01;
    ctx.fillStyle = '#000';
    roundRect(ctx, x, y, dw, dh, r);
    ctx.fill();
    ctx.restore();
  }
  ctx.save();
  roundRect(ctx, x, y, dw, dh, r);
  ctx.clip();
  ctx.drawImage(img, x, y, dw, dh);
  ctx.restore();
  return { canvas, mode };
}

/** JPEG blob (no alpha channel). Lowers quality if needed to stay under maxBytes. */
export async function toJpeg(canvas, maxBytes = 8 * 1024 * 1024) {
  let q = 0.92;
  for (;;) {
    const blob = await new Promise((res) => canvas.toBlob(res, 'image/jpeg', q));
    if (blob.size <= maxBytes || q <= 0.5) return blob;
    q -= 0.1;
  }
}
