import { TARGETS, PRESETS, SPECS_CHECKED, FREE_MAX_SHOTS, checkImage, checklist } from './specs.js';
import { renderShot, toJpeg } from './render.js';
import * as License from './license.js';

const $ = (s) => document.querySelector(s);
const state = { shots: [], targets: new Set(PRESETS['both-apps']), outputs: [], pro: License.isPro() };
let nextId = 1;
$('#checked').textContent = SPECS_CHECKED;

// ---------- Pro / license
function langs() {
  if (!state.pro) return [''];
  const list = $('#langs').value.split(/[\s,]+/).map((s) => s.trim().toLowerCase()).filter(Boolean);
  return list.length ? [...new Set(list)] : [''];
}
function applyPro() {
  $('#langs').disabled = !state.pro;
  $('#saveBrand').disabled = !state.pro;
  if (!state.pro) {
    for (const t of TARGETS) if (t.pro) state.targets.delete(t.id);
  }
  $('#licStatus').textContent = state.pro ? 'Pro is active in this browser. Thank you!' : '';
  $('#activate').textContent = state.pro ? 'Deactivate' : 'Activate';
  $('#licenseKey').hidden = state.pro;
  if (License.isConfigured()) $('#buy').href = License.POLAR.checkoutUrl; else $('#buy').removeAttribute('href');
  drawTargets();
  drawShots();
  schedule();
}
$('#activate').addEventListener('click', async () => {
  if (state.pro) { await License.deactivate(); state.pro = false; applyPro(); return; }
  if (!License.isConfigured()) { $('#licStatus').textContent = 'Pro checkout opens soon.'; return; }
  $('#licStatus').textContent = 'Checking…';
  try {
    await License.activate($('#licenseKey').value);
    state.pro = true;
    applyPro();
    if (window.foldshotTrack) window.foldshotTrack('pro-activated');
  } catch (e) {
    $('#licStatus').textContent = License.MESSAGES[e.message] || License.MESSAGES.server;
  }
});
const STYLE_KEY = 'foldshot.style';
const STYLE_FIELDS = ['mode', 'bg1', 'bg2', 'captionColor', 'fontScale'];
$('#saveBrand').addEventListener('click', () => {
  if (!state.pro) return;
  const v = Object.fromEntries(STYLE_FIELDS.map((f) => [f, $(`#${f}`).value]));
  v.bezel = $('#bezel').checked;
  v.langs = $('#langs').value;
  try { localStorage.setItem(STYLE_KEY, JSON.stringify(v)); $('#status').textContent = 'Style saved in this browser.'; } catch { /* ignore */ }
});
$('#loadBrand').addEventListener('click', () => {
  let v = null;
  try { v = JSON.parse(localStorage.getItem(STYLE_KEY) || 'null'); } catch { /* ignore */ }
  if (!v) { $('#status').textContent = state.pro ? 'No saved style yet.' : 'Saving styles is a Pro feature.'; return; }
  STYLE_FIELDS.forEach((f) => { if (v[f] != null) $(`#${f}`).value = v[f]; });
  $('#bezel').checked = v.bezel !== false;
  if (state.pro && v.langs != null) $('#langs').value = v.langs;
  drawShots();
  schedule();
});

// ---------- targets
function drawTargets() {
  $('#targets').innerHTML = TARGETS.map((t) => {
    const locked = t.pro && !state.pro;
    const storeName = t.store === 'apple' ? 'App Store' : 'Google Play';
    return `<label class="${locked ? 'locked' : ''}"><input type="checkbox" data-id="${t.id}" ${state.targets.has(t.id) ? 'checked' : ''} ${locked ? 'disabled' : ''}>
      <span>${storeName} · ${t.label} <span class="px">${t.w}×${t.h}</span>${t.pro ? ' <span class="tag">Pro</span>' : ''}</span></label>`;
  }).join('');
}
$('#targets').addEventListener('change', (e) => {
  const id = e.target.dataset.id;
  if (!id) return;
  if (e.target.checked) state.targets.add(id); else state.targets.delete(id);
  document.querySelectorAll('#presets button').forEach((b) => b.classList.remove('on'));
  schedule();
});
$('#presets').addEventListener('click', (e) => {
  const btn = e.target.closest('button');
  const p = btn?.dataset.preset;
  if (!p) return;
  if (p === 'full-set' && !state.pro) { location.hash = '#pro'; $('#licStatus').textContent = 'The full listing set is part of Pro.'; return; }
  state.targets = new Set(PRESETS[p]);
  document.querySelectorAll('#presets button').forEach((b) => b.classList.toggle('on', b === btn));
  drawTargets();
  schedule();
});

// ---------- screenshots
function loadImage(file) {
  return new Promise((res, rej) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => res({ img, url });
    img.onerror = () => { URL.revokeObjectURL(url); rej(new Error(`${file.name} is not an image`)); };
    img.src = url;
  });
}
async function addFiles(files) {
  for (const f of files) {
    if (!/^image\//.test(f.type)) continue;
    try {
      const { img, url } = await loadImage(f);
      state.shots.push({ id: nextId++, img, url, name: f.name, captions: {} });
    } catch (err) { $('#status').textContent = err.message; }
  }
  drawShots();
  schedule();
}
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
function drawShots() {
  const L = langs();
  $('#shots').innerHTML = state.shots.map((s, i) => {
    const locked = !state.pro && i >= FREE_MAX_SHOTS;
    const inputs = L.map((lg) => `<label class="cap-lang">${lg ? `<span>${esc(lg)}</span>` : ''}
        <input type="text" data-id="${s.id}" data-lang="${esc(lg)}" placeholder="Caption (optional), e.g. Plan your week at a glance" value="${esc(s.captions[lg] || '')}"></label>`).join('');
    return `<li data-id="${s.id}" class="${locked ? 'locked' : ''}">
      <img src="${s.url}" alt="">
      <div>${inputs}<div class="meta">${esc(s.name)} · ${s.img.width}×${s.img.height}${locked ? ' · <b>not included (free plan: 2 per run)</b>' : ''}</div></div>
      <button title="Remove" data-remove="${s.id}">×</button>
    </li>`;
  }).join('') + (!state.pro && state.shots.length > FREE_MAX_SHOTS
    ? `<li class="notice">The free plan uses the first ${FREE_MAX_SHOTS} screenshots per run. <a href="#pro">Pro</a> has no limit.</li>` : '');
}
$('#files').addEventListener('change', (e) => addFiles(e.target.files));
const drop = $('#drop');
['dragenter', 'dragover'].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.add('over'); }));
['dragleave', 'drop'].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.remove('over'); }));
drop.addEventListener('drop', (e) => addFiles(e.dataTransfer.files));
$('#shots').addEventListener('input', (e) => {
  const s = state.shots.find((x) => x.id === Number(e.target.dataset.id));
  if (s) { s.captions[e.target.dataset.lang || ''] = e.target.value; schedule(); }
});
$('#shots').addEventListener('click', (e) => {
  const id = Number(e.target.dataset.remove);
  if (!id) return;
  const i = state.shots.findIndex((x) => x.id === id);
  if (i >= 0) { URL.revokeObjectURL(state.shots[i].url); state.shots.splice(i, 1); }
  drawShots();
  schedule();
});
['mode', 'bg1', 'bg2', 'captionColor', 'fontScale', 'bezel'].forEach((id) => $(`#${id}`).addEventListener('input', schedule));
$('#langs').addEventListener('change', () => { drawShots(); schedule(); });

// ---------- render
function opts() {
  return {
    mode: $('#mode').value, bg1: $('#bg1').value, bg2: $('#bg2').value,
    captionColor: $('#captionColor').value, fontScale: Number($('#fontScale').value), bezel: $('#bezel').checked,
  };
}
const usableShots = () => (state.pro ? state.shots : state.shots.slice(0, FREE_MAX_SHOTS));
const activeTargets = () => TARGETS.filter((t) => state.targets.has(t.id) && (!t.pro || state.pro));
const captionFor = (shot, t, lang) => (t.noCaption ? '' : shot.captions[lang] || '');

let timer = 0;
function schedule() { clearTimeout(timer); timer = setTimeout(render, 150); }
function render() {
  const o = opts();
  const lang0 = langs()[0];
  state.outputs = [];
  const frag = document.createDocumentFragment();
  for (const t of activeTargets()) {
    usableShots().forEach((s, i) => {
      const { canvas, mode } = renderShot(s.img, t, { ...o, caption: captionFor(s, t, lang0) });
      state.outputs.push({ target: t, canvas, index: i + 1, mode });
      const fig = document.createElement('figure');
      fig.append(canvas);
      const cap = document.createElement('figcaption');
      cap.textContent = `${t.store === 'apple' ? 'App Store' : 'Play'} · ${t.label.replace(/ \(.*\)/, '')} · ${t.w}×${t.h} · #${i + 1} (${mode})`;
      fig.append(cap);
      frag.append(fig);
    });
  }
  $('#preview').replaceChildren(frag);
  const items = checklist(state.outputs);
  if (!state.shots.length) items.unshift({ ok: false, text: 'Add at least one screenshot' });
  $('#checks').innerHTML = items.map((c) => `<li class="${c.ok ? '' : 'bad'}">${c.text}</li>`).join('');
  const total = state.outputs.length * langs().length;
  $('#download').disabled = !state.outputs.length;
  $('#status').textContent = state.outputs.length ? `${total} images ready${langs().length > 1 ? ` (${langs().length} languages)` : ''}` : '';
}

// ---------- download
const FOLDER = {
  'apple-inner-portrait': 'App Store - iPhone Duo/inner-portrait-2007x2853',
  'apple-inner-landscape': 'App Store - iPhone Duo/inner-landscape-2853x2007',
  'apple-outer-portrait': 'App Store - iPhone Duo/outer-portrait-1398x2034',
  'apple-outer-landscape': 'App Store - iPhone Duo/outer-landscape-2034x1398',
  'play-square': 'Google Play - foldable/1x1-inner-2160x2160',
  'play-wide': 'Google Play - foldable/4x3-inner-2560x1920',
  'play-outer-tall': 'Google Play - foldable/10x16-outer-1600x2560',
  'play-wide-portrait': 'Google Play - foldable/3x4-inner-1920x2560',
  'play-outer-wide': 'Google Play - foldable/16x10-outer-2560x1600',
  'apple-iphone-medium': 'App Store - iPhone/6.3in-1206x2622',
  'apple-iphone-large': 'App Store - iPhone/6.9in-1320x2868',
  'apple-ipad-13': 'App Store - iPad/13in-2064x2752',
  'play-phone': 'Google Play - phone/9x16-1080x1920',
  'play-tablet': 'Google Play - tablet/16x9-2560x1440',
};
$('#download').addEventListener('click', async () => {
  const btn = $('#download');
  btn.disabled = true;
  const o = opts();
  const L = langs();
  try {
    const zip = new window.JSZip();
    const problems = [];
    let n = 0;
    const total = activeTargets().length * usableShots().length * L.length;
    for (const lang of L) {
      for (const t of activeTargets()) {
        const shots = usableShots();
        for (let i = 0; i < shots.length; i++) {
          $('#status').textContent = `Preparing ${++n}/${total}…`;
          const { canvas } = renderShot(shots[i].img, t, { ...o, caption: captionFor(shots[i], t, lang) });
          const blob = await toJpeg(canvas);
          const p = checkImage(t, canvas.width, canvas.height, blob.size);
          if (p.length) problems.push(`${t.label} #${i + 1}: ${p.join(', ')}`);
          zip.file(`${lang ? `${lang}/` : ''}${FOLDER[t.id]}/${String(i + 1).padStart(2, '0')}.jpg`, blob);
        }
      }
    }
    const file = await zip.generateAsync({ type: 'blob' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(file);
    a.download = 'foldshot-screenshots.zip';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    $('#status').textContent = problems.length ? `Downloaded with warnings: ${problems.join('; ')}` : `Downloaded ${total} images.`;
    if (window.foldshotTrack) window.foldshotTrack('download', total);
  } catch (err) {
    $('#status').textContent = `Could not build the ZIP: ${err.message}`;
  } finally {
    btn.disabled = false;
  }
});

applyPro();
License.revalidateIfDue().then((p) => { if (p !== state.pro) { state.pro = p; applyPro(); } });
