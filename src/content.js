import { pinyin } from 'pinyin-pro';

/** ===== Config & Styles =====*/
const CLASS_WRAPPER = 'deepl-pinyin';
const CLASS_OVERLAY = 'deepl-pinyin-ce-overlay';
const SELECTORS = [
  '[data-testid="translator-target"]',
  '[data-testid="translator-target-content"]',
  'main',
  'body'
];
const HAN_BLOCK_RE = /\p{Script=Han}+/gu;

/* Pixel lift for overlay container (more reliable than transform).
   Tweak here, or set at runtime:
     localStorage.dpLiftPx = -18
   (remove with localStorage.removeItem('dpLiftPx')) */
let OVERLAY_LIFT_PX = -14;
{
  const storedLift = Number(localStorage.getItem('dpLiftPx'));
  if (!Number.isNaN(storedLift)) OVERLAY_LIFT_PX = storedLift;
}

/* Default Pinyin scale (tone marks) for overlay. Also tunable at runtime:
     localStorage.dpScale = 0.70
   (remove with localStorage.removeItem('dpScale')) */
let OVERLAY_SCALE = 0.70;
{
  const storedScale = Number(localStorage.getItem('dpScale'));
  if (!Number.isNaN(storedScale) && storedScale > 0) OVERLAY_SCALE = storedScale;
}

function ensureStyleOnce() {
  // Always refresh rules so tweaks apply without a hard reload
  const existing = document.getElementById('deepl-pinyin-style');
  const style = existing || document.createElement('style');
  style.id = 'deepl-pinyin-style';

  const css = `
    /* Inline ruby for non-editable content */
    .${CLASS_WRAPPER} ruby { ruby-position: over; }
    .${CLASS_WRAPPER} rt { font-size: 0.65em; line-height: 1; opacity: 0.9; }

    /* Overlay for contenteditable editors (non-intrusive) */
    .${CLASS_OVERLAY} {
      position: fixed;   /* positioned via getBoundingClientRect + pixel lift */
      pointer-events: none;
      z-index: 2147483647;
      white-space: pre-wrap;
      word-break: break-word;
      color: currentColor;
    }

    /* Make overlay ruby behave compactly (closer to alternatives look) */
    .${CLASS_OVERLAY} ruby {
      ruby-position: over;
      ruby-align: center;
      ruby-merge: separate;
      line-height: 1;                 /* tighter ruby line box */
      font-variant-east-asian: ruby;  /* helps some Chromium builds */
    }

    /* Keep base glyph width for alignment, but hide it */
    .${CLASS_OVERLAY} rb { visibility: hidden; }

    /* Pinyin (tone marks). Size via CSS var (we set inline per-overlay). */
    .${CLASS_OVERLAY} rt {
      display: inline-block;
      font-size: calc(var(--dp-rt-scale, 0.70) * 1em);
      line-height: 1;
      opacity: 0.98;
      /* Optional tiny tracking to match alternatives even more:
         letter-spacing: 0.01em; */
    }

    /* Toggle pill */
    .deepl-pinyin-toggle {
      position: fixed; right: 12px; top: 12px;
      font: 12px/1.2 system-ui, -apple-system, Segoe UI, Roboto, sans-serif;
      background: #111; color: #fff; border-radius: 999px; padding: 6px 10px;
      box-shadow: 0 2px 10px rgba(0,0,0,.25); z-index: 2147483647;
      cursor: pointer; user-select: none; opacity: 0.85;
    }
    .deepl-pinyin-toggle.on { background: #0a7; }
  `;
  style.textContent = css;
  if (!existing) document.documentElement.appendChild(style);
}

/** ===== Inline ruby (non-editable) ===== */
function renderHanBlock(block) {
  const chars = Array.from(block);
  const pys = pinyin(block, { type: 'array', segment: true });
  const span = document.createElement('span');
  span.className = CLASS_WRAPPER;
  for (let i = 0; i < chars.length; i++) {
    const ruby = document.createElement('ruby');
    const rb = document.createElement('rb'); rb.textContent = chars[i];
    const rt = document.createElement('rt'); rt.textContent = pys[i] || '';
    ruby.appendChild(rb); ruby.appendChild(rt);
    span.appendChild(ruby);
  }
  return span;
}

function convertTextNode(node) {
  if (!node || node.nodeType !== Node.TEXT_NODE) return;
  if (!node.data || !HAN_BLOCK_RE.test(node.data)) return;
  const parent = node.parentElement;
  if (!parent) return;
  // Skip editable to avoid breaking typing
  if (isEditable(parent)) return;
  // Skip inside our own wrapper
  if (parent.closest(`.${CLASS_WRAPPER}, .${CLASS_OVERLAY}`)) return;

  const s = node.data;
  HAN_BLOCK_RE.lastIndex = 0;
  let last = 0;
  const frag = document.createDocumentFragment();
  let m;
  while ((m = HAN_BLOCK_RE.exec(s))) {
    const start = m.index;
    const end = start + m[0].length;
    if (start > last) frag.appendChild(document.createTextNode(s.slice(last, start)));
    frag.appendChild(renderHanBlock(m[0]));
    last = end;
  }
  if (last < s.length) frag.appendChild(document.createTextNode(s.slice(last)));
  node.replaceWith(frag);
}

function walkAndConvert(root) {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const toConvert = [];
  let n;
  while ((n = walker.nextNode())) {
    if (n.parentElement && !n.parentElement.closest(`.${CLASS_WRAPPER}, .${CLASS_OVERLAY}`) && HAN_BLOCK_RE.test(n.data)) {
      toConvert.push(n);
    }
  }
  toConvert.forEach(convertTextNode);
}

/** ===== Overlays for contenteditable editors ===== */

function isEditable(el) {
  return !!el.closest('input, textarea, [contenteditable="true"]');
}

// Recursively query into *open* shadow roots (ignores closed roots)
function queryAllDeep(selector, root = document) {
  const out = [];
  const stack = [root];
  while (stack.length) {
    const node = stack.pop();
    if (node.querySelectorAll) out.push(...node.querySelectorAll(selector));
    const iter = node.querySelectorAll ? node.querySelectorAll('*') : [];
    for (const el of iter) if (el.shadowRoot) stack.push(el.shadowRoot);
  }
  return out;
}

function visible(el) {
  if (!el || !el.isConnected) return false;
  const r = el.getBoundingClientRect();
  return r.width > 80 && r.height > 20 && r.bottom > 0 && r.right > 0;
}

function getEditors() {
  // Match any contenteditable textbox (some frameworks set contenteditable="")
  const candidates = queryAllDeep('div[contenteditable], [role="textbox"][contenteditable]');
  // Deduplicate & keep only visible, sizable editors
  const uniq = Array.from(new Set(candidates)).filter(visible);
  return uniq;
}

function renderRubyHTML(text) {
  if (!text || !HAN_BLOCK_RE.test(text)) {
    return text ? escapeHTML(text) : '';
  }
  // Build HTML with interleaved ruby for Han blocks
  HAN_BLOCK_RE.lastIndex = 0;
  let last = 0;
  let out = '';
  let m;
  while ((m = HAN_BLOCK_RE.exec(text))) {
    const start = m.index;
    const end = start + m[0].length;
    if (start > last) out += escapeHTML(text.slice(last, start));
    const block = m[0];
    const chars = Array.from(block);
    const pys = pinyin(block, { type: 'array', segment: true });
    out += `<span class="${CLASS_WRAPPER}">` + chars.map((ch, i) =>
      `<ruby><rb>${escapeHTML(ch)}</rb><rt>${escapeHTML(pys[i] || '')}</rt></ruby>`
    ).join('') + `</span>`;
    last = end;
  }
  if (last < text.length) out += escapeHTML(text.slice(last));
  return out;
}

function escapeHTML(s) {
  return s.replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
}

const overlayMap = new Map(); // editor => overlay div

function upsertOverlay(editor) {
  let ov = overlayMap.get(editor);
  if (!ov) {
    ov = document.createElement('div');
    ov.className = CLASS_OVERLAY;
    document.body.appendChild(ov);
    overlayMap.set(editor, ov);
  }
  return ov;
}

// function copyTextStyles(fromEl, toEl) {
//   const cs = getComputedStyle(fromEl);
//   // Fonts & spacing to match wrapping
//   toEl.style.font = cs.font;
//   toEl.style.lineHeight = cs.lineHeight;
//   toEl.style.letterSpacing = cs.letterSpacing;
//   toEl.style.whiteSpace = 'pre-wrap';
//   toEl.style.wordBreak = 'break-word';
//   // Color follows currentColor already
//   // Padding is applied by positioning box, size to rect width/height.
// }

function copyTextStyles(fromEl, toEl) {
  const cs = getComputedStyle(fromEl);

  // Core text metrics
  toEl.style.font = cs.font;
  toEl.style.fontSize = cs.fontSize;        // explicit, for stable scaling
  toEl.style.lineHeight = cs.lineHeight;
  toEl.style.letterSpacing = cs.letterSpacing;
  toEl.style.wordBreak = cs.wordBreak;
  toEl.style.whiteSpace = cs.whiteSpace;
  toEl.style.textAlign = cs.textAlign;
  toEl.style.direction = cs.direction;
  toEl.style.writingMode = cs.writingMode;

  // Box metrics to line up overlay content with editor content
  toEl.style.paddingTop = cs.paddingTop;
  toEl.style.paddingRight = cs.paddingRight;
  toEl.style.paddingBottom = cs.paddingBottom;
  toEl.style.paddingLeft = cs.paddingLeft;

  // Optional: keep same max width behavior if editors constrain it
  toEl.style.boxSizing = cs.boxSizing;
}

let rafId = null;
function schedule(fn) {
  if (rafId) cancelAnimationFrame(rafId);
  rafId = requestAnimationFrame(() => { rafId = null; fn(); });
}

function syncEditorOverlay(editor) {
  const ov = upsertOverlay(editor);

  // size knob applied INLINE so it always wins
  ov.style.setProperty('--dp-rt-scale', String(OVERLAY_SCALE));

  const r = editor.getBoundingClientRect();
  ov.style.left = `${Math.round(r.left)}px`;
  // pixel lift for the whole overlay container (reliable)
  ov.style.top  = `${Math.round(r.top + OVERLAY_LIFT_PX)}px`;
  ov.style.width  = `${Math.round(r.width)}px`;
  ov.style.height = `${Math.round(r.height)}px`;

  copyTextStyles(editor, ov);

  const text = editor.innerText || '';
  ov.innerHTML = renderRubyHTML(text);
  ov.style.display = /\p{Script=Han}/u.test(text) ? 'block' : 'none';
}

function syncAllOverlays() {
  const editors = getEditors();
  const edSet = new Set(editors);

  // remove stale overlays
  for (const [ed, ov] of overlayMap) {
    if (!ed.isConnected || !edSet.has(ed)) {
      ov.remove();
      overlayMap.delete(ed);
    }
  }
  // update current editors
  editors.forEach(ed => syncEditorOverlay(ed));
}

/** ===== Toggle UI ===== */
function mountToggle(onToggle, initialOn) {
  if (document.querySelector('.deepl-pinyin-toggle')) return;
  const btn = document.createElement('div');
  btn.className = 'deepl-pinyin-toggle';
  btn.textContent = initialOn ? '拼 (on)' : '拼 (off)';
  btn.title = 'Toggle Pinyin overlay';
  btn.classList.toggle('on', initialOn);
  btn.addEventListener('click', () => onToggle(btn));
  document.documentElement.appendChild(btn);
}

/** ===== Main ===== */
(function init() {
  ensureStyleOnce();

  let enabled = localStorage.getItem('deeplPinyinEnabled') !== 'false'; // default ON

  const applyInline = () => {
    if (!enabled) return;
    getTargets().forEach(t => walkAndConvert(t));
  };

  const applyOverlays = () => {
    if (!enabled) return;
    schedule(syncAllOverlays);
  };

  function getTargets() {
    for (const sel of SELECTORS) {
      const el = document.querySelector(sel);
      if (el) return [el];
    }
    return [document.body];
  }

  // Initial run
  applyInline();
  applyOverlays();

  // Observe global changes (DeepL re-renders frequently)
  const docObs = new MutationObserver((mutations) => {
    if (!enabled) return;
    for (const m of mutations) {
      if (m.type === 'childList' || m.type === 'characterData') {
        // Update overlays and inline ruby (debounced by rAF)
        applyOverlays();
        applyInline();
        break;
      }
    }
  });
  docObs.observe(document.documentElement, { subtree: true, childList: true, characterData: true });

  // Update overlays on typing/scroll/resize
  const onInput = (e) => {
    const ed = e.target.closest('div[contenteditable="true"]');
    if (ed) schedule(() => syncEditorOverlay(ed));
  };
  document.addEventListener('input', onInput, true);
  window.addEventListener('scroll', () => applyOverlays(), true);
  window.addEventListener('resize', () => applyOverlays(), true);

  // Quick hotkeys for live tuning (persisted)
  document.addEventListener('keydown', (e) => {
    if (!e.altKey) return;
    if (e.key === 'ArrowUp') { OVERLAY_LIFT_PX -= 2; localStorage.setItem('dpLiftPx', String(OVERLAY_LIFT_PX)); applyOverlays(); e.preventDefault(); }
    if (e.key === 'ArrowDown') { OVERLAY_LIFT_PX += 2; localStorage.setItem('dpLiftPx', String(OVERLAY_LIFT_PX)); applyOverlays(); e.preventDefault(); }
    if (e.key === '=' || e.key === '+') { OVERLAY_SCALE = Math.max(0.4, +(OVERLAY_SCALE + 0.05).toFixed(2)); localStorage.setItem('dpScale', String(OVERLAY_SCALE)); applyOverlays(); e.preventDefault(); }
    if (e.key === '-') { OVERLAY_SCALE = Math.max(0.4, +(OVERLAY_SCALE - 0.05).toFixed(2)); localStorage.setItem('dpScale', String(OVERLAY_SCALE)); applyOverlays(); e.preventDefault(); }
  });

  // Toggle button
  mountToggle((btn) => {
    enabled = !enabled;
    localStorage.setItem('deeplPinyinEnabled', String(enabled));
    btn.classList.toggle('on', enabled);
    btn.textContent = enabled ? '拼 (on)' : '拼 (off)';

    // Show/hide overlays and clear inline wrappers
    if (enabled) {
      applyOverlays();
      applyInline();
    } else {
      // Hide overlays
      for (const [, ov] of overlayMap) ov.style.display = 'none';
      // (Leave inline ruby in place, a full undo is expensive. Reload page to clear.)
    }
  }, enabled);
})();
