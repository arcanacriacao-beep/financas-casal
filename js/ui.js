// Utilitários de interface: escape, formulários, modal, toast.
import { fmt, br, toCents } from './core.js';

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const money = (c, o) => esc(fmt(c, o));
export const dt = (d) => esc(br(d));
export const centsToInput = (c) => (c == null ? '' : (c / 100).toFixed(2).replace('.', ','));

export function bar2(spent, reserved, limit) {
  if (!limit) return '';
  const a = Math.max(0, Math.min(100, (spent / limit) * 100)), b = Math.max(0, Math.min(100 - a, (reserved / limit) * 100));
  const tone = spent > limit ? 'over' : spent / limit >= 0.8 ? 'warn' : '';
  return `<div class="bar ${tone}"><span style="width:${a}%"></span><i style="width:${b}%"></i></div>`;
}
export function bar(pct, cls = '') {
  const p = Math.max(0, Math.min(100, pct || 0));
  const tone = pct >= 100 ? 'over' : pct >= 80 ? 'warn' : '';
  return `<div class="bar ${tone} ${cls}"><span style="width:${p}%"></span></div>`;
}

// field: {name,label,type,value,options:[[v,l]]|groups,step,hint,required,attrs}
export function field(f) {
  const id = 'f_' + f.name;
  const req = f.required ? 'required' : '';
  const lab = f.label ? `<label for="${id}">${esc(f.label)}</label>` : '';
  const hint = f.hint ? `<small class="hint">${esc(f.hint)}</small>` : '';
  let input;
  switch (f.type) {
    case 'money':
      input = `<input id="${id}" name="${f.name}" inputmode="decimal" autocomplete="off" placeholder="0,00" value="${esc(centsToInput(f.value))}" ${req} ${f.attrs || ''}>`; break;
    case 'select': {
      const opts = (f.options || []).map((o) => Array.isArray(o)
        ? `<option value="${esc(o[0])}" ${String(o[0]) === String(f.value ?? '') ? 'selected' : ''}>${esc(o[1])}</option>`
        : `<optgroup label="${esc(o.group)}">${o.items.map(([v, l]) => `<option value="${esc(v)}" ${String(v) === String(f.value ?? '') ? 'selected' : ''}>${esc(l)}</option>`).join('')}</optgroup>`).join('');
      input = `<select id="${id}" name="${f.name}" ${req} ${f.attrs || ''}>${opts}</select>`; break;
    }
    case 'textarea': input = `<textarea id="${id}" name="${f.name}" rows="2" ${f.attrs || ''}>${esc(f.value)}</textarea>`; break;
    case 'checkbox': return `<label class="check"><input type="checkbox" name="${f.name}" ${f.value ? 'checked' : ''} ${f.attrs || ''}> ${esc(f.label)}</label>${hint}`;
    case 'hidden': return `<input type="hidden" name="${f.name}" value="${esc(f.value)}">`;
    default:
      input = `<input id="${id}" name="${f.name}" type="${f.type || 'text'}" value="${esc(f.value)}" ${f.step ? `step="${f.step}"` : ''} ${req} ${f.attrs || ''}>`;
  }
  return `<div class="field">${lab}${input}${hint}</div>`;
}

export function readForm(form) {
  const o = {};
  for (const el of form.elements) {
    if (!el.name) continue;
    if (el.type === 'checkbox') o[el.name] = el.checked;
    else if (el.type === 'radio') { if (el.checked) o[el.name] = el.value; }
    else if (el.inputMode === 'decimal') o[el.name] = el.value.trim() === '' ? null : toCents(el.value);
    else o[el.name] = el.value;
  }
  return o;
}

let modalClose = null;
export function openModal(html, { onClose } = {}) {
  const root = document.getElementById('modal');
  root.innerHTML = `<div class="sheet" role="dialog" aria-modal="true"><button class="x" data-act="modal-close" aria-label="Fechar">×</button>${html}</div>`;
  root.hidden = false; document.body.classList.add('noscroll');
  modalClose = onClose || null;
  const first = root.querySelector('input:not([type=hidden]),select,textarea'); if (first && !first.closest('.noautofocus')) setTimeout(() => first.focus(), 50);
}
export function closeModal() {
  const root = document.getElementById('modal'); root.hidden = true; root.innerHTML = ''; document.body.classList.remove('noscroll');
  const f = modalClose; modalClose = null; f && f();
}
export function confirmBox(text, okLabel = 'Confirmar') {
  return new Promise((resolve) => {
    openModal(`<p class="confirm-text">${esc(text)}</p><div class="row-btns"><button class="btn ghost" data-act="cf-no">Cancelar</button><button class="btn danger" data-act="cf-yes">${esc(okLabel)}</button></div>`, { onClose: () => resolve(false) });
    const root = document.getElementById('modal');
    root.querySelector('[data-act=cf-yes]').addEventListener('click', (e) => { e.stopPropagation(); modalClose = null; closeModal(); resolve(true); });
    root.querySelector('[data-act=cf-no]').addEventListener('click', (e) => { e.stopPropagation(); closeModal(); });
  });
}
export function toast(msg) {
  const t = document.getElementById('toast'); t.textContent = msg; t.hidden = false;
  clearTimeout(toast._t); toast._t = setTimeout(() => (t.hidden = true), 2600);
}
export function download(name, text, type = 'text/plain') {
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name;
  document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
}
