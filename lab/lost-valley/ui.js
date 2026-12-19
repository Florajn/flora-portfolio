import { questions, cueNames, debugNames, modes } from './study.js';
const icons = {
  fov: 'M3 4l9 17 9-17Q12 0 3 4Zm6 10q3-2 6 0',
  nodes: 'M3 3h6v6H3zM15 15h6v6h-6zM9 6h9v9M6 9v9h9',
  route: 'M5 20V4l13 4-13 5',
  trace: 'M2 17l6-8 7 5 7-10',
  over: 'M3 9l9-6 9 6-9 5zM3 13l9 5 9-5M3 17l9 5 9-5',
  back: 'M20 12H4m7-7-7 7 7 7',
  sliders: 'M3 6h4m4 0h10M3 12h12m4 0h2M3 18h5m4 0h9M7 4h4v4H7zM15 10h4v4h-4zM8 16h4v4H8z',
  eye: 'M2 12Q12-3 22 12Q12 27 2 12ZM15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
  full: 'M9 4H4v5m11-5h5v5M4 15v5h5m6 0h5v-5',
  pulse: 'M2 12h5l3-9 4 18 3-9h5',
  play: 'M6 3l14 9-14 9Z',
  pause: 'M7 5v14m10-14v14',
  reset: 'M4 4v6h6M4 10a8.2 8.2 0 1 1 1 7',
  map: 'M3 6l6-3 6 3 6-3v15l-6 3-6-3-6 3ZM9 3v15m6-12v15',
  keyboard: 'M2 5h20v14H2ZM5 9h1m3 0h1m3 0h1m3 0h1M5 12h1m3 0h1m3 0h1m3 0h1M8 15h8',
  target: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0M12 11v2',
  terminal: 'M3 5l7 7-7 7m10-1h8',
  chart: 'M4 20V9h4v11m2 0V4h4v16m2 0v-7h4v7M2 20h20',
  beacon: 'M3 20h18M7 20l2-11h6l2 11M7 9h10V6l-5-4-5 4ZM3 5l2 1m14 0 2-1',
  light: 'M9 17v-1C0 7 10 2 12 2s12 5 3 14v1ZM9 21h6',
  color: 'M12 2C9 6 5 10 5 14a7 7 0 1 0 14 0c0-4-4-8-7-12ZM9 14q0 3 3 3',
  sound: 'M3 9h4l5-5v16l-5-5H3ZM16 8q4 4 0 8m3-11q7 7 0 14',
  sign: 'M12 3v18M4 5h14l3 3-3 3H4Zm14 9H6l-3 3 3 3h12z',
  road: 'M4 21 9 3m6 0 5 18M12 5v3m0 3v3m0 3v4',
};
const $ = (s) => document.getElementById(s);
export function setup(onMode, onFlag) {
  $('modes').innerHTML = Object.entries(modes)
    .map(([k, m]) => '<button data-mode="' + k + '"><strong>' + k + '</strong>' + m + '</button>')
    .join('');
  for (const b of $('modes').children) b.onclick = () => onMode(b.dataset.mode);
  for (const [group, options] of [
    ['cues', cueNames],
    ['debug', debugNames],
  ]) {
    $(group).innerHTML = Object.entries(options)
      .map(
        ([k, label]) =>
          '<button class="switch" data-key="' +
          k +
          '" aria-pressed="false"><span><b data-icon="' +
          (k === 'frame' ? 'full' : k) +
          '"></b>' +
          label +
          '</span><i></i></button>',
      )
      .join('');
    for (const b of $(group).children) b.onclick = () => onFlag(group, b.dataset.key);
  }
  $('survey').innerHTML = questions
    .map(
      (q, k) =>
        '<fieldset aria-label="' +
        q +
        '"><span>' +
        q +
        '</span>' +
        [1, 2, 3, 4, 5]
          .map(
            (i) =>
              '<label><input type="radio" name="q' +
              k +
              '" required value="' +
              i +
              '"><b>' +
              i +
              '</b></label>',
          )
          .join('') +
        '</fieldset>',
    )
    .join('');
  for (const b of document.querySelectorAll('[data-icon]')) {
    b.innerHTML =
      '<svg viewBox="0 0 24 24" aria-hidden="true" stroke="currentColor" stroke-width="1.8" fill="' +
      (b.dataset.icon === 'play' ? 'currentColor' : 'none') +
      '" stroke-linecap="round" stroke-linejoin="round"><path d="' +
      (icons[b.dataset.icon] || icons.eye) +
      '"/></svg>';
  }
}
export function tabs(name, select) {
  const buttons = [...$(name).children];
  buttons.forEach(
    (b, i) =>
      (b.onclick = () => {
        buttons.forEach((button, j) => button.setAttribute('aria-pressed', String(i === j)));
        select(i);
      }),
  );
}
export function touch(keys, jump, interact, pause) {
  const stick = $('stick');
  const reset = () => {
    for (const k of ['KeyW', 'KeyA', 'KeyS', 'KeyD']) keys.delete(k);
    stick.firstElementChild.style.transform = '';
  };
  const drag = (e) => {
    if (!stick.hasPointerCapture(e.pointerId)) return;
    reset();
    const rect = stick.getBoundingClientRect(),
      x = e.clientX - rect.x - rect.width / 2,
      y = e.clientY - rect.y - rect.height / 2;
    const s = Math.max(1, Math.hypot(x, y) / 33);
    if (Math.abs(x / s) > 11) keys.add(x > 0 ? 'KeyD' : 'KeyA');
    if (Math.abs(y / s) > 11) keys.add(y > 0 ? 'KeyS' : 'KeyW');
    stick.firstElementChild.style.transform = 'translate(' + x / s + 'px,' + y / s + 'px)';
  };
  stick.onpointerdown = (e) => {
    stick.setPointerCapture(e.pointerId);
    drag(e);
  };
  stick.onpointermove = drag;
  stick.onlostpointercapture = reset;
  $('hop').onpointerdown = jump;
  $('break').onclick = pause;
  $('interact').onpointerdown = interact;
  $('sprint').onpointerdown = (e) => {
    e.target.setPointerCapture(e.pointerId);
    keys.add('ShiftLeft');
  };
  $('sprint').onlostpointercapture = () => keys.delete('ShiftLeft');
}
