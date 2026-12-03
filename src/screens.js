// Menu screens for the first-person game: title, controls, level intro, dead and level complete.
// Everything is drawn over the live 3D scene, so overlays are translucent. The look is the 2D game's: magenta and
// cyan neon on near-black, heavy type, rounded buttons, dark-comedy wording.
// buttons(mode, view, state) is the single source of truth for button rectangles (hit testing and drawing).

import { text, rrect, drawSkyline, hash } from './draw.js';
import { outlined, fit, wrapLines, paragraph, weaponIcon, panel, corners, circle } from './hud.js';
import { RECORDS, DIFFICULTY, DIFFICULTY_ORDER } from './data.js';

const MAGENTA = '#ff2e93';
const CYAN = '#22d3ee';
const AMBER = '#fbbf24';
const ZERO_SAFE = { top: 0, bottom: 0, left: 0, right: 0 };

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const num = (v, d = 0) => (Number.isFinite(v) ? v : d);
const str = (v) => (v === null || v === undefined ? '' : String(v));
const safe = (view) => view.safe || ZERO_SAFE;
const pad2 = (n) => String(n).padStart(2, '0');
// The label a run's difficulty carries on screen: '' for normal (and for anything unknown), else 'HARD' or 'EXTRA HARD'.
const modeTag = (id) => (DIFFICULTY[id] && DIFFICULTY[id].tag) || '';
const resumeLabel = (st) => `CONTINUE: LEVEL ${st.resumeLevel}${modeTag(st.difficulty) ? ` (${modeTag(st.difficulty)})` : ''}`;

// Short lines for the integrator to pick from if it wants first-person-specific death lines.
export const DEATH_LINES_3D = [
  'Reviewed: one star. "Dead on arrival."',
  'Beaten by a fizzy drink. In your own club.',
  'The robots were not feeling the set.',
  'Last orders, Freddie.',
  'Not the first DJ to get booed off in Edinburgh.',
  'Aye, it is like that on a Saturday.',
  'You have had worse Fringe gigs.',
  'That bottle was only meant to be recycled.',
];

const landscape = (view) => view.w > view.h * 1.05;

// Where words and buttons go. Portrait: one centred column. Landscape: words in a left block, buttons stacked on the
// right, both clear of the notch.
function frame(view) {
  if (!landscape(view)) return { land: false, cx: view.w / 2, w: view.w, bx: view.w / 2, bw: Math.min(view.w - 48, 300) };
  const sl = num(safe(view).left);
  const sr = num(safe(view).right);
  const W = view.w - sl - sr;
  const x0 = sl + 16;
  const x1 = sl + W * 0.6;
  return { land: true, cx: (x0 + x1) / 2, w: x1 - x0, x0, x1, bx: sl + W * 0.8, bw: Math.min(300, W * 0.32) };
}

// Title block geometry, shared by buttons() and drawTitle() so short screens never stack buttons on the tagline.
function titleGeom(view) {
  const top = num(safe(view).top);
  if (landscape(view)) {
    const size = clamp(view.h * 0.12, 34, 50);
    const cy = top + view.h * 0.27;
    return { size, cy, bottom: cy + size * 2 + 14 + 24 + 12 };
  }
  const short = view.h < 560;
  const size = short ? 46 : 52;
  const cy = top + view.h * (short ? 0.14 : 0.15) + 22;
  return { size, cy, bottom: cy + size * 2 + 14 + 24 + 12 };
}

// ---- buttons ----

function baseButtons(mode, view, state) {
  const st = state || {};
  const t = num(st.t);
  const sb = num(safe(view).bottom);
  const list = [];
  const F = frame(view);
  const w = F.bw;
  const x = F.bx - w / 2;
  const add = (id, label, y, primary = true, h = 52, accent = null) => list.push({ id, label, x, y, w, h, primary, accent });
  if (F.land) {
    // landscape: a stack in the right-hand column, centred on the screen (the controls page uses a bottom row instead)
    const specs = [];
    if (mode === 'title') {
      if (st.resumeLevel) specs.push(['resume', resumeLabel(st), true, 52, null]);
      specs.push(['new', 'NEW GAME', !st.resumeLevel, st.resumeLevel ? 44 : 52, null], ['settings', 'SETTINGS', false, 44, null]);
      specs.push(['debug', `DEBUG MODE: ${st.debugMode ? 'ON' : 'OFF'}`, false, 40, st.debugMode ? AMBER : null]);
    } else if (mode === 'settings') {
      specs.push(['input', `CONTROLS: ${st.input === 'mobile' ? 'MOBILE' : 'PC'}`, true, 52, null]);
      if (st.input !== 'mobile') specs.push(['sens', `MOUSE SENSITIVITY: ${str(st.sensLabel) || 'MEDIUM'}`, false, 44, null]);
      specs.push(['reset', st.resetArmed ? 'TAP AGAIN TO ERASE' : 'RESET PROGRESS', false, 44, st.resetArmed ? AMBER : null], ['back', 'BACK', false, 44, null]);
    }
    else if (mode === 'dead' && t > 0.9) specs.push(['retry', 'RETRY LEVEL', true, 52, null], ['menu', 'MAIN MENU', false, 44, null]);
    else if (mode === 'complete' && t > 1) {
      if (st.hasNext) specs.push(['next', 'NEXT LEVEL', true, 52, null]);
      specs.push(['again', 'PLAY AGAIN', !st.hasNext, 44, null], ['menu', 'MAIN MENU', false, 40, null]);
    } else if (mode === 'voicemail' && t > 0.8) specs.push(['continue', 'CONTINUE', true, 52, null]);
    else if (mode === 'controls') {
      const sl = num(safe(view).left);
      const sr = num(safe(view).right);
      const W = view.w - sl - sr;
      const sw = Math.min(260, W * 0.36);
      const bw2 = Math.min(140, W * 0.2);
      const x0 = sl + (W - (sw + 12 + bw2)) / 2;
      const y = view.h - sb - 14 - 44;
      list.push({ id: 'start', label: 'START GAME', x: x0, y, w: sw, h: 44, primary: true, accent: null });
      list.push({ id: 'back', label: 'BACK', x: x0 + sw + 12, y, w: bw2, h: 44, primary: false, accent: null });
      return list;
    }
    const gap = 14;
    const extra = mode === 'title' && st.debugMode ? 44 : 0; // the two-line note under the debug button
    const total = specs.reduce((a, q) => a + q[3], 0) + gap * (specs.length - 1) + extra;
    let y = Math.max(num(safe(view).top) + 14, (view.h - sb - total) / 2);
    for (const [id, label, primary, h, accent] of specs) {
      add(id, label, y, primary, h, accent);
      y += h + gap;
    }
    return list;
  }
  if (mode === 'title') {
    const y = Math.max(view.h * 0.46, titleGeom(view).bottom);
    let yy = y;
    if (st.resumeLevel) {
      add('resume', resumeLabel(st), yy);
      yy += 62;
      add('new', 'NEW GAME', yy, false, 44);
      yy += 56;
    } else {
      add('new', 'NEW GAME', yy);
      yy += 64;
    }
    add('settings', 'SETTINGS', yy, false, 44);
    add('debug', `DEBUG MODE: ${st.debugMode ? 'ON' : 'OFF'}`, yy + 52, false, 40, st.debugMode ? AMBER : null);
  } else if (mode === 'settings') {
    const pc = st.input !== 'mobile';
    const y = view.h - sb - 24 - (pc ? 52 + 12 + 44 * 3 + 12 * 2 + 8 : 52 + 12 + 44 * 2 + 12 + 8); // a stack at the bottom, words above
    let yy = y;
    add('input', `CONTROLS: ${pc ? 'PC' : 'MOBILE'}`, yy);
    yy += 64;
    if (pc) {
      add('sens', `MOUSE SENSITIVITY: ${str(st.sensLabel) || 'MEDIUM'}`, yy, false, 44);
      yy += 56;
    }
    add('reset', st.resetArmed ? 'TAP AGAIN TO ERASE' : 'RESET PROGRESS', yy, false, 44, st.resetArmed ? AMBER : null);
    add('back', 'BACK', yy + 56, false, 44);
  } else if (mode === 'controls') {
    if (view.h < 560) {
      const y = view.h - sb - 100;
      add('start', 'START GAME', y, true, 46);
      add('back', 'BACK', y + 52, false, 38);
    } else {
      const y = view.h - sb - 126;
      add('start', 'START GAME', y);
      add('back', 'BACK', y + 60, false, 44);
    }
  } else if (mode === 'dead' && t > 0.9) {
    add('retry', 'RETRY LEVEL', view.h * 0.6);
    add('menu', 'MAIN MENU', view.h * 0.6 + 64, false, 44);
  } else if (mode === 'complete' && t > 1) {
    if (st.hasNext) {
      const y = Math.min(view.h * 0.7, view.h - sb - 164); // three buttons: keep them on short screens
      add('next', 'NEXT LEVEL', y);
      add('again', 'PLAY AGAIN', y + 62, false, 44);
      add('menu', 'MAIN MENU', y + 114, false, 40);
    } else {
      add('again', 'PLAY AGAIN', view.h * 0.7);
      add('menu', 'MAIN MENU', view.h * 0.7 + 64, false, 44);
    }
  } else if (mode === 'voicemail' && t > 0.8) {
    add('continue', 'CONTINUE', view.h - sb - 96);
  }
  return list;
}

// The difficulty page: three large choices (each carries `sub`, the one line saying what changes, and `n`, its number key)
// and BACK. Portrait stacks the choices in one column; landscape sets them side by side, so a 320 pt tall screen still has room.
// The geometry is shared with drawDifficulty() through these rectangles, like every other screen.
function difficultyButtons(view, st) {
  const sl = num(safe(view).left);
  const sr = num(safe(view).right);
  const top = num(safe(view).top);
  const sb = num(safe(view).bottom);
  const land = landscape(view);
  const short = view.h < 560;
  const selected = DIFFICULTY[st.difficulty] ? st.difficulty : 'normal';
  const bh = land || short ? 40 : 44;
  const backW = Math.min(land ? 220 : 300, view.w - 48 - sl - sr);
  const back = { id: 'back', label: 'BACK', x: sl + (view.w - sl - sr - backW) / 2, y: view.h - sb - (land ? 12 : short ? 14 : 22) - bh, w: backW, h: bh, primary: false, accent: null };
  const titleY = top + Math.max(land ? 26 : short ? 26 : 36, view.h * (land ? 0.08 : 0.07));
  const y0 = titleY + (land ? 40 : short ? 44 : 54);
  const yb = back.y - (land ? 12 : 14);
  const accents = [CYAN, AMBER, MAGENTA];
  const list = DIFFICULTY_ORDER.map((id, i) => ({
    id: `mode:${id}`, mode: id, n: i + 1, label: DIFFICULTY[id].name, sub: DIFFICULTY[id].line, primary: false, accent: accents[i], selected: id === selected,
  }));
  if (land) {
    const W = view.w - sl - sr - 32;
    const gap = 12;
    const cw = Math.min(300, (W - gap * 2) / 3);
    const ch = clamp(yb - y0, 72, 150);
    const x0 = sl + (view.w - sl - sr - (cw * 3 + gap * 2)) / 2;
    const y = y0 + Math.max(0, (yb - y0 - ch) / 2);
    list.forEach((b, i) => Object.assign(b, { x: x0 + i * (cw + gap), y, w: cw, h: ch }));
  } else {
    const gap = short ? 10 : 14;
    const cw = Math.min(view.w - 48 - sl - sr, 340);
    const ch = clamp((yb - y0 - gap * 2) / 3, 52, 104);
    const x = sl + (view.w - sl - sr - cw) / 2;
    const yTop = y0 + Math.max(0, (yb - y0 - ch * 3 - gap * 2) / 2) * 0.5; // spare height: half of it above, the rest below
    list.forEach((b, i) => Object.assign(b, { x, y: yTop + i * (ch + gap), w: cw, h: ch }));
  }
  list.push(back);
  return list;
}

// The menu buttons for a mode. The title gains a SETLIST button beside SETTINGS once a record has been found (it shares
// SETTINGS' row, so the stack never grows taller on a short screen); the setlist page has one BACK button at the bottom.
export function buttons(mode, view, state) {
  const st = state || {};
  if (mode === 'setlist') {
    const sl = num(safe(view).left);
    const sr = num(safe(view).right);
    const bw = Math.min(240, view.w - 48 - sl - sr);
    const h = 44;
    return [{ id: 'back', label: 'BACK', x: sl + (view.w - sl - sr - bw) / 2, y: view.h - num(safe(view).bottom) - (landscape(view) ? 12 : 22) - h, w: bw, h, primary: true, accent: null }];
  }
  if (mode === 'difficulty') return difficultyButtons(view, st);
  const list = baseButtons(mode, view, state);
  if (mode === 'title' && num(st.records) > 0) {
    const i = list.findIndex((b) => b.id === 'settings');
    if (i >= 0) {
      const b = list[i];
      const gap = 10;
      const half = (b.w - gap) / 2;
      list[i] = { ...b, w: half };
      list.splice(i + 1, 0, { id: 'setlist', label: `SETLIST ${Math.floor(num(st.records))}/${RECORDS.length}`, x: b.x + half + gap, y: b.y, w: half, h: b.h, primary: false, accent: null });
    }
  }
  return list;
}

function drawButton(ctx, b, alpha = 1) {
  ctx.globalAlpha = alpha;
  rrect(ctx, b.x, b.y + 3, b.w, b.h, 12);
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.fill();
  rrect(ctx, b.x, b.y, b.w, b.h, 12);
  ctx.fillStyle = b.primary ? MAGENTA : b.accent ? 'rgba(251,191,36,0.16)' : 'rgba(255,255,255,0.1)';
  ctx.fill();
  if (b.primary) {
    rrect(ctx, b.x + 3, b.y + 3, b.w - 6, b.h * 0.4, 9);
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    ctx.fill();
  }
  rrect(ctx, b.x, b.y, b.w, b.h, 12);
  ctx.strokeStyle = b.primary ? '#ff7ab8' : b.accent || 'rgba(255,255,255,0.32)';
  ctx.lineWidth = 2;
  ctx.stroke();
  const small = b.h < 48;
  const f = fit(ctx, b.label, b.w - 20, small ? 14 : 17, 700, 10);
  text(ctx, f.str, b.x + b.w / 2, b.y + b.h / 2 + 0.5, f.size, b.accent || '#ffffff', 'center', 700);
  ctx.globalAlpha = 1;
}

function drawButtons(ctx, list, t, delay) {
  for (const b of list) drawButton(ctx, b, delay === undefined ? 1 : clamp((t - delay) / 0.3, 0, 1));
}

// Chunky title type: dark drop, outline, fill.
function heavy(ctx, s, x, y, size, colour, outline = 'rgba(4,2,8,0.8)') {
  text(ctx, s, x, y + Math.max(2, size * 0.07), size, 'rgba(0,0,0,0.5)', 'center', 800);
  outlined(ctx, s, x, y, size, colour, 'center', 800, outline);
}

function dim(ctx, view, a, colour = '4,2,8') {
  ctx.fillStyle = `rgba(${colour},${a})`;
  ctx.fillRect(0, 0, view.w, view.h);
}

// ---- title ----

export function drawTitle(ctx, view, state) {
  const st = state || {};
  const t = num(st.t);
  const F = frame(view);
  const cx = F.cx;
  const { cy, size: big } = titleGeom(view);
  dim(ctx, view, 0.55);
  ctx.globalAlpha = 0.92;
  drawSkyline(ctx, view.w, view.h);
  ctx.globalAlpha = 1;

  const f = fit(ctx, "FREDDIE'S", F.w - 40, big, 800, 28);
  heavy(ctx, "FREDDIE'S", cx, cy, f.size, MAGENTA);
  // the neon sign stutters now and then
  const flick = Math.floor(t * 14) % 41 === 0 || Math.floor(t * 14) % 41 === 2 ? 0.55 : 1;
  ctx.globalAlpha = flick;
  heavy(ctx, 'LAST SET', cx, cy + f.size + 2, f.size, CYAN);
  ctx.globalAlpha = 1;
  const y1 = cy + f.size * 2 + 14;
  outlined(ctx, 'Edinburgh. 2am. Everyone is dead.', cx, y1, 15, '#c9c2e0', 'center', 500);

  // "Level 1: the Cowgate" with the best score on the same line, so short screens do not collide
  const lvl = st.levelName ? `Level ${Math.floor(num(st.levelNumber, 1))}: ${str(st.levelName).toLowerCase().replace(/(^| )\w/g, (c) => c.toUpperCase())}` : 'Level 1: the Cowgate';
  const tag = modeTag(st.difficulty);
  const best = num(st.best) > 0 ? `${tag ? `${tag} · ` : ''}BEST ${Math.floor(num(st.best))}` : tag; // the mode rides along with the best score
  ctx.font = '700 13px system-ui, -apple-system, sans-serif';
  const lw = ctx.measureText(lvl).width;
  const bw = best ? ctx.measureText(best).width : 0;
  const gap = best ? 22 : 0;
  const x0 = cx - (lw + bw + gap) / 2;
  outlined(ctx, lvl, x0, y1 + 24, 13, CYAN, 'left', 700);
  if (best) outlined(ctx, best, x0 + lw + gap, y1 + 24, 13, '#c9c2e0', 'left', 700);

  const list = buttons('title', view, st);
  drawButtons(ctx, list);
  if (st.debugMode) {
    const d = list.find((b) => b.id === 'debug') || list[list.length - 1];
    outlined(ctx, '2x fire rate, 2x damage, 2x health', d.x + d.w / 2, d.y + d.h + 18, 12, AMBER, 'center', 600);
    outlined(ctx, 'Scores are not recorded', d.x + d.w / 2, d.y + d.h + 36, 12, 'rgba(251,191,36,0.75)', 'center', 500);
  }
  const hint = fit(ctx, st.input === 'mobile' ? 'Left thumb moves. Right thumb aims and fires. Drag anywhere else to aim.' : 'W A S D to move. Mouse to aim. Left click to fire.', view.w - 24, 12, 500, 8);
  outlined(ctx, hint.str, view.w / 2, view.h - num(safe(view).bottom) - 16, hint.size, 'rgba(255,255,255,0.6)', 'center', 500);
}

// ---- difficulty ----

export function drawDifficulty(ctx, view, state) {
  const st = state || {};
  const land = landscape(view);
  const top = num(safe(view).top);
  const sl = num(safe(view).left);
  const sr = num(safe(view).right);
  const cx = sl + (view.w - sl - sr) / 2;
  const short = view.h < 560;
  dim(ctx, view, 0.8);
  const titleY = top + Math.max(land ? 26 : short ? 26 : 36, view.h * (land ? 0.08 : 0.07));
  heavy(ctx, 'DIFFICULTY', cx, titleY, land || short ? 26 : 30, MAGENTA);
  const sub = fit(ctx, 'One pick for the whole run. Scores are kept for each.', view.w - 32 - sl - sr, 13, 600, 9);
  outlined(ctx, sub.str, cx, titleY + (land || short ? 22 : 28), sub.size, '#c9c2e0', 'center', 600);
  const list = buttons('difficulty', view, st);
  const pc = st.input !== 'mobile';
  for (const b of list) {
    if (!b.mode) continue;
    const tall = b.h >= 76;
    rrect(ctx, b.x, b.y + 3, b.w, b.h, 14);
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.fill();
    rrect(ctx, b.x, b.y, b.w, b.h, 14);
    ctx.fillStyle = b.selected ? 'rgba(255,255,255,0.17)' : 'rgba(255,255,255,0.09)';
    ctx.fill();
    ctx.lineWidth = b.selected ? 3 : 1.8;
    ctx.strokeStyle = b.accent;
    ctx.globalAlpha = b.selected ? 1 : 0.55;
    rrect(ctx, b.x, b.y, b.w, b.h, 14);
    ctx.stroke();
    ctx.globalAlpha = 1;
    const inner = b.w - 28;
    if (pc) keycap(ctx, b.x + 20, b.y + (tall ? 22 : 17), 20, 20, String(b.n), b.selected);
    const nx = b.x + b.w / 2;
    if (tall) {
      const f = fit(ctx, b.label, inner - (pc ? 44 : 0), land ? 21 : 24, 800, 13);
      const size = land ? 12.5 : 13.5;
      const lines = wrapLines(ctx, b.sub, inner, size, 500, 3);
      const lh = size + 4;
      const block = f.size + 10 + lines.length * lh; // name and line(s), centred in the card
      const yn = b.y + (b.h - block) / 2 + f.size / 2;
      heavy(ctx, f.str, nx, yn, f.size, b.accent);
      lines.forEach((ln, i) => outlined(ctx, ln, nx, yn + f.size / 2 + 10 + size / 2 + i * lh, size, '#e5e0f5', 'center', 500));
    } else { // a short screen: the name and the line each on one row
      const f = fit(ctx, b.label, inner - (pc ? 44 : 0), 16, 800, 11);
      outlined(ctx, f.str, nx, b.y + b.h * 0.32, f.size, b.accent, 'center', 800);
      const g = fit(ctx, b.sub, inner, 11.5, 500, 8);
      outlined(ctx, g.str, nx, b.y + b.h * 0.7, g.size, '#e5e0f5', 'center', 500);
    }
  }
  drawButtons(ctx, list.filter((b) => !b.mode));
}

// ---- settings ----

// What each control mode does, in words.
const INPUT_HELP = {
  pc: [
    ['PC MODE', 'The grey touch boxes are hidden. Click the game once to capture the mouse, then move it to aim: no button held. Left click fires, the wheel swaps weapon, Esc lets go.'],
    ['KEYS', 'W A S D to move, R to reload, Q to swap, F for the torch. Arrow keys and space also work.'],
  ],
  mobile: [
    ['MOBILE MODE', 'Two grey boxes: the left thumb moves, the right thumb aims and fires. Drag anywhere else to aim without firing.'],
  ],
};

export function drawSettings(ctx, view, state) {
  const st = state || {};
  const t = num(st.t);
  const F = frame(view);
  const top = num(safe(view).top);
  dim(ctx, view, 0.8);
  const titleY = top + Math.max(F.land ? 28 : 36, view.h * 0.07);
  heavy(ctx, 'SETTINGS', F.cx, titleY, F.land ? 26 : 30, MAGENTA);
  const list = buttons('settings', view, st);
  const w = F.w - (F.land ? 16 : 56);
  let y = titleY + 38;
  const size = view.h < 600 ? 13 : 14;
  const limit = F.land ? view.h - num(safe(view).bottom) - 10 : list[0].y - 10;
  const sections = [...INPUT_HELP[st.input === 'mobile' ? 'mobile' : 'pc'], ['CHOSEN FOR YOU', 'A phone or tablet starts in mobile mode and a computer in PC mode. Change it here and it is remembered.'], ['SAVED PROGRESS', 'Your furthest level and best scores are kept in a cookie in this browser (and local storage). Clearing the site data clears them.']];
  for (const [head, body] of sections) {
    outlined(ctx, head, F.cx, y, 12, CYAN, 'center', 800);
    y += 10 + size * 0.9;
    const lines = wrapLines(ctx, body, w, size, 500, 6).length;
    if (y + lines * (size + 4) > limit) break; // never run under the buttons on a short screen
    y += paragraph(ctx, body, F.cx, y, w, size, '#e5e0f5', 'center', 500, size + 4) + 12;
  }
  if (st.saved) outlined(ctx, fit(ctx, str(st.saved), w, 12, 600, 8).str, F.cx, Math.min(y + 4, limit - 4), 12, '#9fb3c8', 'center', 600);
  void t;
  drawButtons(ctx, list);
}

// ---- controls ----

// Animated knob in a grey box: moves round the ring, lighting the chevron it leans towards.
function moveDiagram(ctx, cx, cy, bs, t) {
  const x = cx - bs / 2;
  const y = cy - bs / 2;
  panel(ctx, x, y, bs, bs, 14, 'rgba(120,124,138,0.4)', '#ffffff');
  ctx.strokeStyle = 'rgba(255,255,255,0.7)';
  ctx.lineWidth = 1.6;
  ctx.lineCap = 'round';
  corners(ctx, x, y, bs, bs, 6, 8);
  ctx.globalAlpha = 0.3;
  ctx.lineWidth = 1.2;
  circle(ctx, cx, cy, bs * 0.3);
  ctx.stroke();
  ctx.globalAlpha = 1;
  const a = t * 1.5;
  const r = 0.62 + 0.38 * Math.sin(t * 0.8);
  const reach = bs / 2 - bs * 0.17 - 6;
  const kx = cx + Math.cos(a) * r * reach;
  const ky = cy + Math.sin(a) * r * reach;
  ctx.fillStyle = '#ffffff';
  for (let i = 0; i < 4; i++) {
    const ang = (i * Math.PI) / 2;
    const near = Math.max(0, Math.cos(a - ang));
    ctx.globalAlpha = 0.25 + 0.75 * near * near * near;
    const px = cx + Math.cos(ang) * bs * 0.37;
    const py = cy + Math.sin(ang) * bs * 0.37;
    const ux = Math.cos(ang);
    const uy = Math.sin(ang);
    ctx.beginPath();
    ctx.moveTo(px + ux * 4, py + uy * 4);
    ctx.lineTo(px - ux * 4 - uy * 4, py - uy * 4 + ux * 4);
    ctx.lineTo(px - ux * 4 + uy * 4, py - uy * 4 - ux * 4);
    ctx.closePath();
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  ctx.strokeStyle = 'rgba(255,255,255,0.4)';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.lineTo(kx, ky);
  ctx.stroke();
  circle(ctx, kx, ky, bs * 0.17);
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = 'rgba(0,0,0,0.5)';
  ctx.stroke();
}

// Finger dot dragging inside a cyan-lit box, with blast arcs flying off in the aim direction.
function lookDiagram(ctx, cx, cy, bs, t) {
  const x = cx - bs / 2;
  const y = cy - bs / 2;
  panel(ctx, x, y, bs, bs, 14, 'rgba(120,124,138,0.4)', '#ffffff');
  rrect(ctx, x, y, bs, bs, 14);
  ctx.fillStyle = CYAN;
  ctx.globalAlpha = 0.14;
  ctx.fill();
  ctx.globalAlpha = 0.85;
  ctx.strokeStyle = CYAN;
  ctx.lineWidth = 2.5;
  ctx.stroke();
  ctx.globalAlpha = 1;
  ctx.lineCap = 'round';
  ctx.lineWidth = 1.6;
  corners(ctx, x, y, bs, bs, 6, 8);
  const reach = bs / 2 - bs * 0.1 - 8;
  const pos = (tt, out) => {
    out.x = cx + Math.sin(tt * 1.1) * 0.7 * reach;
    out.y = cy + Math.sin(tt * 1.7 + 1) * 0.45 * reach;
  };
  const p = { x: 0, y: 0 };
  // fading drag trail
  for (let i = 5; i >= 1; i--) {
    pos(t - i * 0.07, p);
    ctx.globalAlpha = 0.5 - i * 0.08;
    circle(ctx, p.x, p.y, bs * 0.06);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  pos(t, p);
  // blast arcs leave the dot, upwards
  ctx.strokeStyle = CYAN;
  ctx.lineWidth = 2.5;
  for (let i = 0; i < 3; i++) {
    const k = (t * 1.6 + i / 3) % 1;
    ctx.globalAlpha = (1 - k) * 0.9;
    ctx.beginPath();
    ctx.arc(p.x, p.y, bs * 0.12 + k * bs * 0.28, -Math.PI / 2 - 0.55, -Math.PI / 2 + 0.55);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  circle(ctx, p.x, p.y, bs * 0.1);
  ctx.fillStyle = CYAN;
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = 'rgba(0,0,0,0.55)';
  ctx.stroke();
  circle(ctx, p.x, p.y, bs * 0.04);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
}

// A small button the same shape as the in-game ones.
function miniButton(ctx, x, y, w, h, label, fillA, edge, textColour) {
  panel(ctx, x, y, w, h, 10, fillA, edge);
  outlined(ctx, label, x + w / 2, y + h / 2 + 0.5, 12.5, textColour, 'center', 800);
}

// RELOAD: six pips empty out, the button pulses amber, a fill sweeps across, the pips come back.
function reloadDiagram(ctx, cx, cy, w, t) {
  const bh = 32;
  const bx = cx - w / 2;
  const by = cy - bh / 2 + 9;
  const cyc = (t % 4.2) / 4.2;
  let clip = 6;
  let prog = -1;
  if (cyc < 0.4) clip = 6 - Math.floor((cyc / 0.4) * 7);
  else if (cyc < 0.55) clip = 0;
  else if (cyc < 0.9) {
    prog = (cyc - 0.55) / 0.35;
    clip = 0;
  }
  clip = Math.max(0, Math.min(6, clip));
  const empty = clip === 0 && prog < 0;
  const pulse = 0.5 + 0.5 * Math.sin(t * 9);
  const pw = 9;
  const px0 = cx - (6 * pw + 5 * 4) / 2;
  for (let i = 0; i < 6; i++) {
    rrect(ctx, px0 + i * (pw + 4), cy - 25, pw, 10, 3);
    ctx.fillStyle = i < clip ? '#ffffff' : 'rgba(255,255,255,0.15)';
    ctx.fill();
  }
  miniButton(ctx, bx, by, w, bh, prog >= 0 ? 'RELOADING' : 'RELOAD', empty ? 'rgba(251,191,36,0.3)' : 'rgba(120,124,138,0.4)', empty ? AMBER : '#ffffff', empty ? '#ffe9a8' : '#ffffff');
  if (empty) {
    rrect(ctx, bx, by, w, bh, 10);
    ctx.fillStyle = AMBER;
    ctx.globalAlpha = 0.1 + 0.28 * pulse;
    ctx.fill();
    ctx.globalAlpha = 1;
  }
  if (prog >= 0) {
    const fw = (w - 6) * prog;
    if (fw > 1) {
      rrect(ctx, bx + 3, by + 3, fw, bh - 6, Math.min(7, fw / 2));
      ctx.fillStyle = CYAN;
      ctx.globalAlpha = 0.55;
      ctx.fill();
      ctx.globalAlpha = 1;
    }
    outlined(ctx, 'RELOADING', bx + w / 2, by + bh / 2 + 0.5, 12.5, '#ffffff', 'center', 800);
  }
}

const SWAP_ICONS = ['pistol', 'shotgun', 'smg'];
const SWAP_COLOURS = [CYAN, AMBER, '#a78bfa'];

// SWAP: a thumb taps the button and the highlighted weapon moves along.
function swapDiagram(ctx, cx, cy, w, t) {
  const bh = 32;
  const bx = cx - w / 2;
  const by = cy - bh / 2 + 9;
  const step = t / 1.3;
  const idx = Math.floor(step) % 3;
  const k = step % 1;
  const tap = k < 0.25 ? 1 - k / 0.25 : 0;
  const iw = 34;
  for (let i = 0; i < 3; i++) {
    const x = cx + (i - 1) * (iw + 6) - iw / 2;
    const on = i === idx;
    rrect(ctx, x, cy - 30, iw, 20, 6);
    ctx.fillStyle = on ? 'rgba(34,211,238,0.28)' : 'rgba(4,2,8,0.45)';
    ctx.fill();
    ctx.lineWidth = on ? 2 : 1;
    ctx.strokeStyle = on ? CYAN : 'rgba(255,255,255,0.25)';
    ctx.stroke();
    ctx.globalAlpha = on ? 1 : 0.5;
    weaponIcon(ctx, SWAP_ICONS[i], x + iw / 2, cy - 20, 20, SWAP_COLOURS[i]);
    ctx.globalAlpha = 1;
  }
  miniButton(ctx, bx, by, w, bh, 'SWAP', 'rgba(120,124,138,0.4)', '#ffffff', '#ffffff');
  if (tap > 0) {
    rrect(ctx, bx, by, w, bh, 10);
    ctx.fillStyle = '#ffffff';
    ctx.globalAlpha = tap * 0.3;
    ctx.fill();
    ctx.globalAlpha = 1;
    circle(ctx, cx, by + bh / 2, 6 + (1 - tap) * 16);
    ctx.strokeStyle = '#ffffff';
    ctx.globalAlpha = tap * 0.7;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.globalAlpha = 1;
  }
}

const CELLS = [
  { kind: 'move', sub: 'LEFT THUMB', head: 'MOVE', cap: 'Drag in the box to walk. Up is forwards.' },
  { kind: 'look', sub: 'RIGHT THUMB', head: 'AIM AND FIRE', cap: 'Hold to fire. Drag to aim. Dragging anywhere outside the boxes aims too, without firing. No aim assist.' },
  { kind: 'swap', sub: 'UNDER THE LEFT BOX', subW: 'BESIDE THE LEFT BOX', head: 'SWAP', cap: 'Walk over weapons to pick them up. Tap one in the row at the top to use it, or SWAP to cycle.' },
  { kind: 'reload', sub: 'UNDER THE RIGHT BOX', subW: 'BESIDE THE RIGHT BOX', head: 'RELOAD', cap: 'Reloads on its own when the clip is empty. Tap RELOAD to do it early. Ammo is unlimited, clips are not.' },
];
const TIP = 'Clear every robot in an area to unlock the next door.';
// Keyboard play on a computer (the same keys as readControls in game3d.js).

// The tip strip: one line in a rounded box. h is the box height.
function tipStrip(ctx, x, y, w, h, cx, text = TIP) {
  rrect(ctx, x, y, w, h, 10);
  ctx.fillStyle = 'rgba(255,46,147,0.14)';
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = 'rgba(255,46,147,0.6)';
  ctx.stroke();
  const tf = fit(ctx, text, w - 24, 13, 700, 9);
  outlined(ctx, tf.str, cx, y + h / 2 + 0.5, tf.size, '#ffe0ef', 'center', 700, 'rgba(4,2,8,0)');
}

// Landscape: the four cells in one row, the tip strip and the two buttons along the bottom.
function drawControlsWide(ctx, view, st) {
  const t = num(st.t);
  const top = num(safe(view).top);
  const sl = num(safe(view).left);
  const sr = num(safe(view).right);
  const W = view.w - sl - sr;
  const cx = sl + W / 2;
  dim(ctx, view, 0.8);
  const titleY = top + 24;
  heavy(ctx, 'CONTROLS', cx, titleY, 24, MAGENTA);
  const list = buttons('controls', view, st);
  const tipH = 30;
  const tipY = list[0].y - 10 - (tipH - 6);
  const pad = 16;
  const gap = 10;
  const cw = (W - pad * 2 - gap * 3) / 4;
  const capSize = cw < 175 ? 11.5 : 12.5;
  const capLh = capSize + 3.5;
  const capLines = Math.max(...CELLS.map((c) => wrapLines(ctx, c.cap, cw - 6, capSize, 500, 8).length));
  const areaTop = titleY + 20;
  const avail = tipY - 8 - areaTop;
  const textH = 16 + 19 + capLines * capLh + 8;
  const ds = clamp(avail - textH - 8, 50, Math.min(cw * 0.6, 130));
  const lead = clamp((avail - textH - ds - 8) / 2, 0, 70); // centre the row when there is room (an iPad)
  const dcy = areaTop + 4 + lead + ds / 2;
  CELLS.forEach((c, i) => {
    const ccx = sl + pad + cw / 2 + i * (cw + gap);
    if (c.kind === 'move') moveDiagram(ctx, ccx, dcy, ds, t);
    else if (c.kind === 'look') lookDiagram(ctx, ccx, dcy, ds, t);
    else if (c.kind === 'swap') swapDiagram(ctx, ccx, dcy, Math.min(cw - 24, 104), t);
    else reloadDiagram(ctx, ccx, dcy, Math.min(cw - 24, 104), t);
    let ty = areaTop + 4 + lead + ds + 12;
    outlined(ctx, c.subW || c.sub, ccx, ty, 10.5, '#9fb3c8', 'center', 600);
    ty += 16;
    const hf = fit(ctx, c.head, cw - 6, 17, 800, 11);
    outlined(ctx, hf.str, ccx, ty, hf.size, c.kind === 'look' ? CYAN : '#ffffff', 'center', 800);
    paragraph(ctx, c.cap, ccx, ty + 19, cw - 6, capSize, '#d6d0ea', 'center', 500, capLh);
  });
  tipStrip(ctx, sl + pad, tipY, W - pad * 2, tipH - 6, cx);
  drawButtons(ctx, list);
}

// ---- PC controls page ----

// A keyboard key: a rounded cap with a label, lit when `on`.
function keycap(ctx, cx, cy, w, h, label, on, minFont = 10) {
  rrect(ctx, cx - w / 2, cy - h / 2 + 2, w, h, 6);
  ctx.fillStyle = 'rgba(0,0,0,0.4)';
  ctx.fill();
  panel(ctx, cx - w / 2, cy - h / 2, w, h, 6, on ? 'rgba(34,211,238,0.45)' : 'rgba(120,124,138,0.4)', on ? CYAN : '#ffffff', on ? 0.9 : 0.4);
  outlined(ctx, label, cx, cy + 0.5, Math.max(minFont, Math.min(w * 0.55, 18)), '#ffffff', 'center', 800, 'rgba(4,2,8,0.6)');
}

function wasdDiagram(ctx, cx, cy, ds, t) {
  const k = ds * 0.3;
  const lit = Math.floor(t * 1.6) % 4;
  keycap(ctx, cx, cy - k * 0.55, k, k, 'W', lit === 0);
  keycap(ctx, cx - k * 1.1, cy + k * 0.55, k, k, 'A', lit === 3);
  keycap(ctx, cx, cy + k * 0.55, k, k, 'S', lit === 2);
  keycap(ctx, cx + k * 1.1, cy + k * 0.55, k, k, 'D', lit === 1);
}

// A mouse that drifts, a crosshair that follows it, and the left button pulsing as it fires.
function mouseDiagram(ctx, cx, cy, ds, t) {
  const w = ds * 0.46;
  const h = ds * 0.7;
  const dx = Math.sin(t * 1.3) * ds * 0.12;
  const dy = Math.cos(t * 1.7) * ds * 0.05;
  const x = cx - w / 2 + dx;
  const y = cy - h / 2 + dy;
  panel(ctx, x, y, w, h, w / 2, 'rgba(120,124,138,0.42)', '#ffffff');
  const pulse = 0.5 + 0.5 * Math.sin(t * 9);
  ctx.save();
  rrect(ctx, x, y, w, h, w / 2);
  ctx.clip();
  ctx.fillStyle = `rgba(34,211,238,${0.35 + 0.35 * pulse})`;
  ctx.fillRect(x, y, w / 2, h * 0.42);
  ctx.restore();
  ctx.strokeStyle = 'rgba(255,255,255,0.7)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(x, y + h * 0.42);
  ctx.lineTo(x + w, y + h * 0.42);
  ctx.moveTo(x + w / 2, y);
  ctx.lineTo(x + w / 2, y + h * 0.42);
  ctx.stroke();
  rrect(ctx, x + w / 2 - 2, y + h * 0.12, 4, h * 0.16, 2);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  const ax = cx + ds * 0.42 + dx * 1.6;
  const ay = cy - ds * 0.1 + dy * 3;
  ctx.strokeStyle = CYAN;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(ax - 8, ay);
  ctx.lineTo(ax + 8, ay);
  ctx.moveTo(ax, ay - 8);
  ctx.lineTo(ax, ay + 8);
  ctx.stroke();
}

// Choosing a weapon on a computer: the number keys 1 to 8 (two rows of four, one lit at a time), Q for the last weapon and the wheel.
function swapKeysDiagram(ctx, cx, cy, ds, t) {
  const k = ds * 0.2;
  const step = k * 1.18;
  const lit = Math.floor(t * 1.4) % 8;
  for (let i = 0; i < 8; i++) {
    const col = i % 4;
    const row = Math.floor(i / 4);
    keycap(ctx, cx + (col - 1.5) * step, cy - ds * 0.31 + row * step, k, k, String(i + 1), i === lit, 7);
  }
  const qy = cy + ds * 0.3;
  keycap(ctx, cx - ds * 0.26, qy, ds * 0.3, ds * 0.3, 'Q', Math.floor(t * 1.2) % 2 === 0, 8);
  const w = ds * 0.2;
  const h = ds * 0.36;
  panel(ctx, cx + ds * 0.26 - w / 2, qy - h / 2, w, h, w / 2, 'rgba(120,124,138,0.42)', '#ffffff');
  const roll = (Math.floor(t * 2.4) % 2) * 5;
  rrect(ctx, cx + ds * 0.26 - 1.5, qy - h * 0.34 + roll * 0.3, 3, h * 0.2, 1.5);
  ctx.fillStyle = CYAN;
  ctx.fill();
}

function reloadKeyDiagram(ctx, cx, cy, ds, t) {
  const cyc = (t % 3) / 3;
  keycap(ctx, cx, cy, ds * 0.38, ds * 0.38, 'R', cyc < 0.25);
  const pw = ds * 0.7;
  rrect(ctx, cx - pw / 2, cy + ds * 0.3, pw, 5, 2.5);
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.fill();
  const p = clamp((cyc - 0.25) / 0.6, 0, 1);
  if (p > 0.03) {
    rrect(ctx, cx - pw / 2, cy + ds * 0.3, pw * p, 5, 2.5);
    ctx.fillStyle = CYAN;
    ctx.fill();
  }
}

const PC_CELLS = [
  { kind: 'move', sub: 'W A S D', head: 'MOVE', cap: 'Walk with W A S D.' },
  { kind: 'aim', sub: 'MOUSE', head: 'AIM AND FIRE', cap: 'Move the mouse to aim, with no button held. Left click fires. Click the game once to capture the mouse; Esc lets go. No aim assist.' },
  { kind: 'swap', sub: '1 TO 8, Q, WHEEL', head: 'WEAPONS', cap: 'Keys 1 to 8 pick a slot (shown on the weapon row). Q flips back to the last weapon. The wheel steps through them.' },
  { kind: 'reload', sub: 'R', head: 'RELOAD', cap: 'Reloads on its own when the clip is empty. Press R to do it early. Ammo is unlimited, clips are not. F switches the torch.' },
];
const PC_TIP = 'Clear the robots to open the next door. Arrows and Space work too.'; // short enough for a 360 px portrait window

// PC mode: the same four cells as the touch page, with keys and a mouse. One row of four in landscape, two by two in portrait.
function drawControlsPc(ctx, view, st) {
  const t = num(st.t);
  const top = num(safe(view).top);
  const sl = num(safe(view).left);
  const sr = num(safe(view).right);
  const W = view.w - sl - sr;
  const land = landscape(view);
  const cx = sl + W / 2;
  dim(ctx, view, 0.8);
  const titleY = top + (land ? 24 : Math.max(30, view.h * 0.055));
  heavy(ctx, 'CONTROLS', cx, titleY, land ? 24 : 28, MAGENTA);
  const list = buttons('controls', view, st);
  const tipH = 30;
  const tipY = list[0].y - 10 - (tipH - 6);
  const cols = land ? 4 : 2;
  const rows = 4 / cols;
  const pad = 16;
  const gap = 12;
  const cw = (W - pad * 2 - gap * (cols - 1)) / cols;
  const capSize = cw < 175 ? 11.5 : 12.5;
  const capLh = capSize + 3.5;
  const capLines = Math.max(...PC_CELLS.map((c) => wrapLines(ctx, c.cap, cw - 6, capSize, 500, 8).length));
  const areaTop = titleY + 20;
  const rowH = (tipY - 8 - areaTop) / rows;
  const textH = 16 + 19 + capLines * capLh + 8;
  const ds = clamp(rowH - textH - 8, 44, Math.min(cw * 0.7, 110));
  PC_CELLS.forEach((c, i) => {
    const col = i % cols;
    const row = Math.floor(i / cols);
    const ccx = sl + pad + cw / 2 + col * (cw + gap);
    const y0 = areaTop + row * rowH + Math.max(0, (rowH - textH - ds - 8) / 2);
    const dcy = y0 + 4 + ds / 2;
    if (c.kind === 'move') wasdDiagram(ctx, ccx, dcy, ds, t);
    else if (c.kind === 'aim') mouseDiagram(ctx, ccx, dcy, ds, t);
    else if (c.kind === 'swap') swapKeysDiagram(ctx, ccx, dcy, ds, t);
    else reloadKeyDiagram(ctx, ccx, dcy, ds, t);
    let ty = y0 + 4 + ds + 12;
    outlined(ctx, c.sub, ccx, ty, 10.5, '#9fb3c8', 'center', 600);
    ty += 16;
    const hf = fit(ctx, c.head, cw - 6, 17, 800, 11);
    outlined(ctx, hf.str, ccx, ty, hf.size, c.kind === 'aim' ? CYAN : '#ffffff', 'center', 800);
    paragraph(ctx, c.cap, ccx, ty + 19, cw - 6, capSize, '#d6d0ea', 'center', 500, capLh);
  });
  tipStrip(ctx, sl + pad, tipY, W - pad * 2, tipH - 6, cx, PC_TIP);
  drawButtons(ctx, list);
}

export function drawControls(ctx, view, state) {
  const st = state || {};
  const t = num(st.t);
  if (st.input !== 'mobile') return drawControlsPc(ctx, view, st);
  if (landscape(view)) return drawControlsWide(ctx, view, st);
  const cx = view.w / 2;
  const top = num(safe(view).top);
  dim(ctx, view, 0.8);
  const titleY = top + Math.max(view.h < 560 ? 22 : 30, view.h * 0.055);
  heavy(ctx, 'CONTROLS', cx, titleY, view.h < 560 ? 24 : 28, MAGENTA);

  const list = buttons('controls', view, st);
  const startY = list[0].y;
  const colGap = 12;
  const cw = (view.w - 32 - colGap) / 2;
  const capSize = view.w < 380 ? 11.5 : view.w < 420 ? 12.5 : 13.5;
  const capLh = capSize + 3.5;
  const capLines = (c) => wrapLines(ctx, c.cap, cw - 6, capSize, 500, 6).length;
  const cap1 = Math.max(capLines(CELLS[0]), capLines(CELLS[1])) * capLh;
  const cap2 = Math.max(capLines(CELLS[2]), capLines(CELLS[3])) * capLh;
  const tipH = view.h < 560 ? 30 : 34;
  const headH = 11 + 20 + 4;
  const avail = startY - 10 - tipH - (titleY + 18);
  const diagH2 = view.h < 560 ? 50 : 56;
  const fixed = headH * 2 + cap1 + cap2 + diagH2 + 5 * 7;
  const bs = clamp(avail - fixed, view.h < 560 ? 44 : 58, Math.min(cw * 0.62, 132));
  const total = bs + diagH2 + headH * 2 + cap1 + cap2;
  const gap = clamp((avail - total) / 3, 7, 56);
  const lead = Math.max(0, (avail - total - gap * 3) / 2);

  let y = titleY + 18 + lead + gap * 0.7;
  const rows = [
    { h: bs, cap: cap1, cells: [CELLS[0], CELLS[1]] },
    { h: diagH2, cap: cap2, cells: [CELLS[2], CELLS[3]] },
  ];
  for (const row of rows) {
    for (let i = 0; i < 2; i++) {
      const c = row.cells[i];
      const ccx = 16 + cw / 2 + i * (cw + colGap);
      const dcy = y + row.h / 2;
      if (c.kind === 'move') moveDiagram(ctx, ccx, dcy, bs, t);
      else if (c.kind === 'look') lookDiagram(ctx, ccx, dcy, bs, t);
      else if (c.kind === 'swap') swapDiagram(ctx, ccx, dcy, Math.min(cw - 24, 104), t);
      else reloadDiagram(ctx, ccx, dcy, Math.min(cw - 24, 104), t);
      let ty = y + row.h + 12;
      outlined(ctx, c.sub, ccx, ty, 10.5, '#9fb3c8', 'center', 600);
      ty += 16;
      const hf = fit(ctx, c.head, cw - 6, 17, 800, 11);
      outlined(ctx, hf.str, ccx, ty, hf.size, c.kind === 'look' ? CYAN : '#ffffff', 'center', 800);
      paragraph(ctx, c.cap, ccx, ty + 19, cw - 6, capSize, '#d6d0ea', 'center', 500, capLh);
    }
    y += row.h + headH + row.cap + gap;
  }

  // tip strip, just above the buttons
  const ty = startY - 10 - tipH + 4;
  tipStrip(ctx, 16, ty, view.w - 32, tipH - 6, cx);
  drawButtons(ctx, list);
}

// ---- intro ----

// clock may be a ready-made string, minutes after midnight, or the 2D game's [start, end] pair.
function clockText(c) {
  if (typeof c === 'string') return c;
  const m = Math.floor(num(Array.isArray(c) ? c[0] : c, -1));
  if (m < 0) return '';
  return `${pad2(Math.floor(m / 60) % 24)}:${pad2(m % 60)}`;
}

export function drawIntro(ctx, view, state) {
  const st = state || {};
  const t = num(st.t);
  const lv = st.level || {};
  const cx = view.w / 2;
  const top = num(safe(view).top);
  const compact = landscape(view) || view.h < 480; // a short screen: tighter stack, same words
  const textW = Math.min(view.w - 64, 560);
  const y0 = compact ? top + Math.max(26, view.h * 0.1) : Math.max(view.h * 0.3, top + 80);
  dim(ctx, view, 0.62);
  const a = clamp(t / 0.4, 0, 1);
  ctx.globalAlpha = a;
  const slide = (1 - a) * 12;
  outlined(ctx, `LEVEL ${Math.floor(num(lv.number, 1))}`, cx, y0 + slide, 14, '#9fb3c8', 'center', 600);
  const f = fit(ctx, str(lv.name), view.w - 40, compact ? 34 : 38, 800, 18);
  heavy(ctx, f.str, cx, y0 + (compact ? 36 : 44) + slide, f.size, MAGENTA);
  let y = y0 + (compact ? 72 : 88);
  const clock = clockText(lv.clock);
  if (clock) {
    outlined(ctx, clock, cx, y, compact ? 22 : 24, CYAN, 'center', 700);
    y += compact ? 32 : 44;
  }
  if (lv.sub) y += paragraph(ctx, str(lv.sub), cx, y, textW, 16, '#e5e0f5', 'center', 600);
  if (lv.line) paragraph(ctx, str(lv.line), cx, y + 10, textW, 15, '#b8c6d6', 'center', 500);
  const tapY = compact ? Math.min(view.h - num(safe(view).bottom) - 22, y + 70) : Math.max(view.h * 0.72, y + 70);
  if (t > 0.7 && Math.floor(t * 1.6) % 2 === 0) outlined(ctx, 'TAP TO START', cx, tapY, 18, '#ffffff', 'center', 700);
  ctx.globalAlpha = 1;
}

// ---- voicemail ----

// A voicemail from Cheryl, shown between levels: dark card, a caller strip, her lines one after another.
export function drawVoicemail(ctx, view, state) {
  const st = state || {};
  const t = num(st.t);
  const mail = st.mail || {};
  const lines = Array.isArray(mail.lines) ? mail.lines : [];
  const F = frame(view);
  const cx = F.cx;
  const top = num(safe(view).top);
  dim(ctx, view, 0.86);
  const a = clamp(t / 0.5, 0, 1);
  ctx.globalAlpha = a;
  const y0 = F.land ? top + 30 : Math.max(view.h * 0.16, top + 60);
  outlined(ctx, 'NEW VOICEMAIL', cx, y0, 13, CYAN, 'center', 700);
  const pulse = 0.5 + 0.5 * Math.sin(t * 5);
  circle(ctx, cx - 78, y0 + 34, 5 + pulse * 1.5);
  ctx.fillStyle = '#ff5a7a';
  ctx.fill();
  outlined(ctx, str(mail.from).toUpperCase() || 'UNKNOWN CALLER', cx + 8, y0 + 34, 17, '#ffffff', 'center', 800);
  outlined(ctx, `0:${pad2(Math.min(59, 12 + lines.length * 4))}`, cx, y0 + 60, 12, '#9fb3c8', 'center', 600);
  let y = y0 + (F.land ? 88 : 104);
  const w = (F.land ? F.w : view.w) - 56;
  lines.forEach((ln, i) => {
    const la = clamp((t - 0.7 - i * 1.1) / 0.5, 0, 1);
    if (la <= 0) return;
    ctx.globalAlpha = a * la;
    y += paragraph(ctx, `"${str(ln)}"`, cx, y + (1 - la) * 6, w, F.land ? 15 : 16, i % 2 ? '#e5e0f5' : '#ffffff', 'center', 500, 22) + 14;
  });
  ctx.globalAlpha = 1;
  drawButtons(ctx, buttons('voicemail', view, st), t, 0.8);
}

// ---- dead ----

export function drawDead(ctx, view, state) {
  const st = state || {};
  const t = num(st.t);
  const F = frame(view);
  const cx = F.cx;
  const top = num(safe(view).top);
  dim(ctx, view, 0.66 * clamp(t / 0.5, 0, 1), '14,2,8');
  const a = clamp((t - 0.1) / 0.4, 0, 1);
  ctx.globalAlpha = a;
  const y0 = F.land ? top + Math.max(46, view.h * 0.14) : Math.max(view.h * 0.2, top + 70);
  const f = fit(ctx, 'THE SET IS OVER', F.w - 40, 34, 800, 20);
  heavy(ctx, f.str, cx, y0 + (1 - a) * -10, f.size, MAGENTA);
  if (st.levelName) {
    const lf = fit(ctx, str(st.levelName) + (modeTag(st.difficulty) ? ` · ${modeTag(st.difficulty)}` : ''), F.w - 40, 14, 600, 10);
    outlined(ctx, lf.str, cx, y0 + 36, lf.size, '#9fb3c8', 'center', 600);
  }
  let y = y0 + 70;
  if (st.line) y += paragraph(ctx, str(st.line), cx, y, F.w - 48, 16, '#e5e0f5', 'center', 500, 22);
  y = Math.max(F.land ? 0 : view.h * 0.46, y + 18);
  outlined(ctx, `Score ${Math.floor(num(st.score))}`, cx, y, 20, '#ffffff', 'center', 700);
  if (st.debugMode) outlined(ctx, 'DEBUG RUN: not recorded', cx, y + 28, 14, AMBER, 'center', 600);
  else outlined(ctx, st.newBest ? 'NEW BEST' : `Best ${Math.floor(num(st.best))}`, cx, y + 28, 14, st.newBest ? CYAN : '#c9c2e0', 'center', 600);
  ctx.globalAlpha = 1;
  drawButtons(ctx, buttons('dead', view, st), t, 0.9);
}

// ---- complete ----

const CONFETTI = [MAGENTA, CYAN, AMBER, '#a78bfa'];

function fmtTime(sec) {
  const s = Math.floor(clamp(num(sec), 0, 5999 * 60 + 59));
  return `${Math.floor(s / 60)}:${pad2(s % 60)}`;
}

export function drawComplete(ctx, view, state) {
  const st = state || {};
  const t = num(st.t);
  const F = frame(view);
  const cx = F.cx;
  const top = num(safe(view).top);
  dim(ctx, view, 0.5);
  dim(ctx, view, 0.14, '255,170,90');

  // confetti, cheap: a few dozen tumbling rectangles
  for (let i = 0; i < 30; i++) {
    const hv = hash(i, 9, 3);
    const speed = 50 + (hv % 60);
    const x = ((hv >> 3) % 1000) / 1000 * view.w + Math.sin(t * 1.5 + i) * 14;
    const y = ((t * speed + ((hv >> 12) % 1000)) % (view.h + 40)) - 20;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(t * 3 + i);
    ctx.globalAlpha = clamp(t / 0.6, 0, 1) * 0.85;
    ctx.fillStyle = CONFETTI[hv % 4];
    ctx.fillRect(-3, -2, 6, 4);
    ctx.restore();
  }
  ctx.globalAlpha = 1;

  const a = clamp(t / 0.5, 0, 1);
  ctx.globalAlpha = a;
  const y0 = F.land ? top + Math.max(44, view.h * 0.13) : Math.max(view.h * 0.2, top + 70);
  const f = fit(ctx, str(st.title) || 'CLEARED.', F.w - 40, F.land ? 46 : 54, 800, 28);
  heavy(ctx, f.str, cx, y0 - (1 - a) * 12, f.size, AMBER);
  let y = y0 + (F.land ? 38 : 44);
  y += paragraph(ctx, str(st.line) || 'The Cowgate is quiet. Mostly.', cx, y, F.w - 48, 18, '#ffffff', 'center', 600);
  y += paragraph(ctx, str(st.sub) || 'Freddie gets paid in exposure.', cx, y + 4, F.w - 48, 15, '#e5e0f5', 'center', 500);

  // stats row
  const kills = Math.floor(num(st.kills));
  const total = Math.floor(num(st.totalEnemies));
  const ease = 1 - (1 - clamp((t - 0.3) / 0.9, 0, 1)) ** 3;
  const sy = Math.max(F.land ? 0 : view.h * 0.42, y + 28);
  const cw = (F.w - (F.land ? 0 : 32)) / 3;
  const cells = [
    ['ROBOTS', total > 0 ? `${kills} / ${total}` : String(kills)],
    ['TIME', fmtTime(st.timeSec)],
    ['SCORE', String(Math.round(num(st.score) * ease))],
  ];
  for (let i = 0; i < 3; i++) {
    const x = (F.land ? F.x0 : 16) + cw * (i + 0.5);
    outlined(ctx, cells[i][0], x, sy, 11, '#9fb3c8', 'center', 600);
    const vf = fit(ctx, cells[i][1], cw - 8, 24, 800, 12);
    outlined(ctx, vf.str, x, sy + 26, vf.size, '#ffffff', 'center', 800);
  }
  let ny = sy + 62;
  if (total > 0 && kills >= total) {
    outlined(ctx, 'Every last robot. Nobody asked.', cx, ny, 13, AMBER, 'center', 600);
    ny += 22;
  }
  if (st.debugMode) outlined(ctx, 'DEBUG RUN: not recorded', cx, ny, 14, AMBER, 'center', 600);
  else outlined(ctx, `${st.newBest ? 'NEW BEST' : `Best ${Math.floor(num(st.best))}`}${modeTag(st.difficulty) ? ` · ${modeTag(st.difficulty)}` : ''}`, cx, ny, 14, st.newBest ? CYAN : '#c9c2e0', 'center', 600);
  ctx.globalAlpha = 1;
  drawButtons(ctx, buttons('complete', view, st), t, 1);
}

// ---- setlist ----

const RECORD_LABELS = ['#e8d34a', '#e0357c', '#22b8d4', '#7ac943']; // the label colours of the record models, in order

// A 12 inch record seen face on: black vinyl with grooves and a coloured label, or a grey blank for a slot not yet found.
function recordDisc(ctx, cx, cy, r, found, i) {
  circle(ctx, cx, cy, r);
  ctx.fillStyle = found ? '#101014' : 'rgba(120,124,138,0.35)';
  ctx.fill();
  if (found) {
    ctx.strokeStyle = 'rgba(255,255,255,0.12)';
    ctx.lineWidth = 1;
    for (const k of [0.62, 0.78, 0.92]) {
      circle(ctx, cx, cy, r * k);
      ctx.stroke();
    }
  }
  circle(ctx, cx, cy, r * 0.36);
  ctx.fillStyle = found ? RECORD_LABELS[i % RECORD_LABELS.length] : 'rgba(200,196,220,0.25)';
  ctx.fill();
  circle(ctx, cx, cy, Math.max(1.2, r * 0.07));
  ctx.fillStyle = found ? '#101014' : 'rgba(30,26,44,0.8)';
  ctx.fill();
}

// The found records with the joke each one carries, and a locked slot for each one still out there. One column in
// portrait, two in landscape (three if the list ever gets long), always above the BACK button.
export function drawSetlist(ctx, view, state) {
  const st = state || {};
  const found = new Set(Array.isArray(st.found) ? st.found.filter((x) => typeof x === 'string') : []);
  const n = RECORDS.length;
  const have = RECORDS.filter((r) => found.has(r.id)).length;
  const F = frame(view);
  const top = num(safe(view).top);
  const sl = num(safe(view).left);
  const sr = num(safe(view).right);
  dim(ctx, view, 0.82);
  const titleY = top + Math.max(F.land ? 24 : 36, view.h * (F.land ? 0.07 : 0.06));
  heavy(ctx, 'SETLIST', view.w / 2, titleY, F.land ? 26 : 30, MAGENTA);
  outlined(ctx, `${have} of ${n} records found`, view.w / 2, titleY + (F.land ? 24 : 30), 13, have === n ? '#86efac' : '#c9c2e0', 'center', 700);

  const back = buttons('setlist', view, st)[0];
  const y0 = titleY + (F.land ? 40 : 50);
  const yb = back.y - 10;
  const cols = F.land ? (n > 12 ? 3 : 2) : (n > 12 ? 2 : 1);
  const perCol = Math.ceil(n / cols);
  const gap = 6;
  const rowH = clamp((yb - y0 - gap * (perCol - 1)) / perCol, 18, 64);
  const W = view.w - sl - sr - 32;
  const colW = (W - 10 * (cols - 1)) / cols;
  for (let i = 0; i < n; i++) {
    const r = RECORDS[i];
    const isFound = found.has(r.id);
    const col = Math.floor(i / perCol);
    const x = sl + 16 + col * (colW + 10);
    const y = y0 + (i % perCol) * (rowH + gap);
    rrect(ctx, x, y, colW, rowH, 10);
    ctx.fillStyle = isFound ? 'rgba(255,255,255,0.09)' : 'rgba(255,255,255,0.04)';
    ctx.fill();
    ctx.lineWidth = 1.4;
    ctx.strokeStyle = isFound ? 'rgba(255,46,147,0.55)' : 'rgba(255,255,255,0.12)';
    ctx.stroke();
    const dr = Math.min(rowH / 2 - 4, 17);
    recordDisc(ctx, x + 10 + dr, y + rowH / 2, dr, isFound, i);
    const tx = x + 20 + dr * 2;
    const tw = colW - (tx - x) - 10;
    const head = isFound ? str(r.title) : 'LOCKED';
    const body = isFound ? str(r.line) : 'Still out there somewhere.';
    const tall = rowH >= 44;
    const hs = rowH >= 34 ? 13 : 11.5;
    const ft = fit(ctx, `${pad2(i + 1)}  ${head}`, tw, hs, 800, 8);
    if (rowH < 30) { // one line only: title and joke together
      const f1 = fit(ctx, `${pad2(i + 1)}  ${head}${isFound ? `: ${body}` : ''}`, tw, 11.5, 700, 8);
      outlined(ctx, f1.str, tx, y + rowH / 2, f1.size, isFound ? '#ffffff' : 'rgba(255,255,255,0.4)', 'left', 700);
    } else {
      outlined(ctx, ft.str, tx, y + (tall ? 14 : rowH * 0.33), ft.size, isFound ? '#ffffff' : 'rgba(255,255,255,0.45)', 'left', 800);
      const size = tall ? 12 : 11;
      const cap = tall ? 2 : 1;
      const all = wrapLines(ctx, body, tw, size, 500, 8);
      const lines = all.slice(0, cap);
      if (all.length > cap) lines[cap - 1] = fit(ctx, `${lines[cap - 1]}…`, tw, size, 500, size).str; // too long for the room: an ellipsis
      for (let k = 0; k < lines.length; k++) {
        outlined(ctx, lines[k], tx, y + (tall ? 30 : rowH * 0.7) + k * (size + 2), size, isFound ? '#d9d2ee' : 'rgba(255,255,255,0.3)', 'left', 500);
      }
    }
  }
  drawButtons(ctx, [back]);
}
