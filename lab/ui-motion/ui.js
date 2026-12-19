import { icons } from './icons.js';
export const $ = (s) => document.querySelector(s);
export const all = (s) => [...document.querySelectorAll(s)];
export const esc = (s) =>
  String(s)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
export const icon = (name, size = 16) =>
  '<svg width="' +
  size +
  '" height="' +
  size +
  '" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.75" fill="none" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">' +
  icons[name] +
  '</svg>';
export const btn = (act, name, title, label = '', cls = '') =>
  `<button type="button" data-act="${act}" class="${cls}" title="${esc(title)}" aria-label="${esc(title)}">${name ? icon(name) : ''}${label}</button>`;
export const options = (list, current) =>
  list
    .map((x) => {
      let [val, label] = Array.isArray(x) ? x : [x, x];
      return `<option value="${esc(val)}" ${val == current ? 'selected' : ''}>${esc(label)}</option>`;
    })
    .join('');
export const select = (key, list, current, label) =>
  `<select aria-label="${label}" data-field="${key}">${options(list, current)}</select>`;
export const num = (key, v, min, max, step = 0.01, label = key) =>
  `<input type="number" aria-label="${label}" data-field="${key}" value="${v}" min="${min}" max="${max}" step="${step}">`;
export const color = (key, v, label) =>
  `<input type="color" aria-label="${label}" data-field="${key}" value="${v}">`;
export const check = (key, on, label) =>
  `<input type="checkbox" role="switch" aria-label="${label}" data-field="${key}" ${on ? 'checked' : ''}>`;
export const row = (label, content) => `<div class="row"><span>${label}</span>${content}</div>`;
export const heading = (name, extra = '') => `<h3>${name}${extra}</h3>`;
export const idx = (n) => String(n + 1).padStart(2, '0');
let timer;
export function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.hidden = false;
  clearTimeout(timer);
  timer = setTimeout(() => (t.hidden = true), 2400);
}
export function drag(ev, move, end) {
  ev.preventDefault();
  const stop = (e) => {
    window.removeEventListener('pointermove', move);
    window.removeEventListener('pointerup', stop);
    window.removeEventListener('pointercancel', stop);
    end?.(e);
  };
  window.addEventListener('pointermove', move);
  window.addEventListener('pointerup', stop);
  window.addEventListener('pointercancel', stop);
}
