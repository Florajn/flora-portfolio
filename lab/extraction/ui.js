import { parts, grades, colors, mass, cargo, sum } from './core.js';
import { money } from './report.js';
export function gun(g) {
  const stock = ['M8 28L50 25L60 34L10 45Z', 'M3 18H43L57 24V34L43 36L3 47Z', 'M2 15H47L55 23V37L2 45Z'][g];
  return `<svg viewBox="0 0 245 72" aria-hidden="true">
 <g stroke="#161c1c" stroke-width="1.5" stroke-linejoin="round">
 <path fill="#818c87" d="${stock}"/><path fill="#363f3c" d="M9 24H32L39 29L9 37Z"/>
 <path fill="#808b88" d="M57 31H93V40H84L83 49H73V41H66L57 60L45 55Z"/>
 <path fill="#626e69" d="M89 31H105L114 59L98 65Z"/>
 <path fill="#69716f" d="M98 25H222V30H99Z"/>
 <path fill="#abb4b1" d="M41 22H54L59 16H111V36H49V30H41Z"/>
 <path fill="#5e6a67" d="M55 22H108V33H91L86 37H55Z"/>
 <path fill="${['#87918f', '#a5ad95', '#9b987c'][g]}" d="M107 17H${[151, 185, 200][g]}V35H107Z"/>
 <path fill="#99a39f" d="M67 16V9H78V16M54 17L56 11H60V17"/>
 ${g ? '<path fill="#858e8a" d="M73 9V5H91V2H102V13H90V10Z"/><path fill="#727d76" d="M211 21H239V33H211Z"/>' : ''}
 <path stroke="#333e39" d="M62 26H83M115 23h8m4 0h8m4 0h8M115 29h33M96 41l5 18M101 41l6 16"/>
 </g><path fill="#c8ff00" d="M86 26h10v3H86z"/></svg>`;
}
const shapes = {
  ammo: '<path d="M5 21V8l3-5 3 5v13Zm10 0V8l3-5 3 5v13ZM5 17h6m4 0h6"/>',
  med: '<rect x="3" y="5" width="19" height="16" rx="3"/><path d="M9 5V2h7v3M8 13h9M12.5 9v8" stroke-width="2.5"/>',
  loot: '<path d="M12 2 22 7v11l-10 5L2 18V7Zm0 21V12L2 7m10 5 10-5M7 5l10 5v4"/>',
};
export function bagView(s, select = -1) {
  const a = [];
  for (let i = 0; i < s.kit.slots; i++) {
    const t = s.bag.find((b) => b.k === i);
    const css = `grid-area:${Math.floor(i / 4) + 1} / ${(i % 4) + 1} / span ${t?.h || 1} / span ${t?.w || 1};`;
    if (t) {
      const note = `${grades[t.r]} · ${t.name} · ${t.kg} kg · ${t.value ? money(t.value) + ' 币' : t.left + ' 份'}`;
      a.push(
        `<button class="cell item ${select === i ? 'selected' : ''}" style="${css}--c:${colors[t.r]}" data-k="${i}" draggable="true" title="${note}" aria-label="${note}"><svg viewBox="0 0 25 25" stroke="currentColor" stroke-width="1.6" fill="none">${shapes[t.kind]}</svg>${t.value ? '<span>' + t.name + '</span>' : '<b>' + t.left + '</b>'}</button>`,
      );
    } else if (
      !s.bag.some(
        (t) =>
          i % 4 >= t.k % 4 &&
          i % 4 < (t.k % 4) + t.w &&
          Math.floor(i / 4) >= Math.floor(t.k / 4) &&
          Math.floor(i / 4) < Math.floor(t.k / 4) + t.h,
      )
    ) {
      a.push(
        `<button tabindex="-1" aria-label="空位 ${i + 1}" data-k="${i}" class="cell" style="${css}"></button>`,
      );
    }
  }
  return `<div class="bag" style="--slot:${Math.max(38, Math.min(49, Math.floor(170 / (s.kit.slots / 4))))}px">${a.join('')}</div><div class="baghead"><span>负重 ${mass(s).toFixed(1)} kg</span><span>占用 ${sum(s.bag, (t) => t.w * t.h)} / ${s.kit.slots}</span></div>`;
}
export function gearRows(sel, editable) {
  const choices = [
    ...parts.map((p) => p.map((o) => o[0])),
    [0, 1, 2, 3, 4].map((v) => v + ' 个'),
    [0, 1, 2, 3, 4].map((v) => v + ' 张'),
  ];
  return ['主武器', '防具', '背包', '备用弹匣', '急救贴']
    .map(
      (k, i) =>
        `<div class="gearRow">${k}${editable ? `<select aria-label="${k}" id="part${i}" data-idx="${i}">${choices[i].map((t, j) => `<option value="${j}" ${sel[i] === j ? 'selected' : ''}>${t}</option>`).join('')}</select>` : '<strong>' + choices[i][sel[i]] + '</strong>'}</div>`,
    )
    .join('');
}
export const bar = (v, col = '#c8ff00') =>
  `<div class="bar"><div style="width:${v}%;background:${col}"></div></div>`;
export const row = (k, v) => `<div class="gearRow">${k}<strong>${v}</strong></div>`;
export const btn = (id, t, style = '', disabled = false) =>
  `<button id="${id}" class="${style}" ${disabled ? 'disabled' : ''}>${t}</button>`;
