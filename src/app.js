import './pwa.js?v=20261223-e855c22';
import {
  DIFFICULTIES, createGame, reveal, toggleFlag, chord,
  dailyConfig, serialize, deserialize,
} from './engine.js';

const $ = s => document.querySelector(s);
const LS = {
  get(k, d) { try { const v = localStorage.getItem('ms-' + k); return v ? JSON.parse(v) : d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem('ms-' + k, JSON.stringify(v)); } catch {} },
};

let mode = LS.get('mode', 'daily');
let flagMode = false;
let game = null;
let elapsed = 0;         // seconds
let timerId = null;
let startedAt = null;    // timestamp when current run segment began
let counted = false;     // stats already recorded for this game

// ---------- sound ----------
let audioCtx = null;
let muted = LS.get('muted', false);
function beep(freq, dur = 0.07, type = 'sine', gain = 0.05) {
  if (muted) return;
  try {
    audioCtx ??= new (window.AudioContext || window.webkitAudioContext)();
    const o = audioCtx.createOscillator(), g = audioCtx.createGain();
    o.type = type; o.frequency.value = freq;
    g.gain.setValueAtTime(gain, audioCtx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + dur);
    o.connect(g).connect(audioCtx.destination);
    o.start(); o.stop(audioCtx.currentTime + dur);
  } catch {}
}
const snd = {
  reveal: () => beep(520, 0.05),
  flag: () => beep(760, 0.06, 'triangle'),
  chord: () => beep(640, 0.06),
  boom: () => beep(110, 0.45, 'sawtooth', 0.09),
  win: () => [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => beep(f, 0.14), i * 110)),
};

// ---------- theme ----------
function applyTheme(t) {
  document.documentElement.dataset.theme = t;
  document.querySelector('meta[name="theme-color"]')
    .setAttribute('content', t === 'light' ? '#F1F5F9' : '#0F172A');
  LS.set('theme', t);
}
applyTheme(LS.get('theme', 'dark'));

// ---------- helpers ----------
const todayStr = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const fmt = s => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
function toast(msg) {
  const t = $('#toast');
  t.textContent = msg; t.hidden = false;
  clearTimeout(t._h); t._h = setTimeout(() => { t.hidden = true; }, 2200);
}

function stats() {
  return LS.get('stats', {
    beginner: { played: 0, won: 0, best: null, totalTime: 0 },
    intermediate: { played: 0, won: 0, best: null, totalTime: 0 },
    expert: { played: 0, won: 0, best: null, totalTime: 0 },
    daily: { played: 0, won: 0, best: null, totalTime: 0 },
  });
}
function dailyState() { return LS.get('daily', { streak: 0, lastWin: null, solved: {} }); }

// ---------- game lifecycle ----------
function newGame(m = mode) {
  mode = m; LS.set('mode', mode);
  counted = false; elapsed = 0; stopTimer();
  if (mode === 'daily') {
    const cfg = dailyConfig(todayStr());
    const d = DIFFICULTIES[cfg.difficulty];
    game = createGame({ ...d, seed: cfg.seed, fixedBoard: true });
    game.difficulty = cfg.difficulty;
  } else {
    game = createGame({ ...DIFFICULTIES[mode] });
    game.difficulty = mode;
  }
  save();
  renderAll();
}

function save() {
  if (!game) return;
  LS.set('save', { mode, difficulty: game.difficulty, elapsed, counted, game: serialize(game) });
}

function resume() {
  const s = LS.get('save', null);
  if (!s || !s.game) return false;
  // A saved daily from a previous date is stale — start today's instead.
  if (s.mode === 'daily') {
    const cfg = dailyConfig(todayStr());
    if (s.game.seed !== cfg.seed) return false;
  }
  mode = s.mode; elapsed = s.elapsed || 0; counted = !!s.counted;
  game = deserialize(s.game);
  game.difficulty = s.difficulty || mode;
  if (game.status === 'playing') startTimer();
  renderAll();
  return true;
}

function startTimer() {
  if (timerId) return;
  startedAt = Date.now();
  timerId = setInterval(() => {
    $('#hud-time').textContent = fmt(elapsed + Math.floor((Date.now() - startedAt) / 1000));
  }, 500);
}
function stopTimer() {
  if (timerId) {
    elapsed += Math.floor((Date.now() - startedAt) / 1000);
    clearInterval(timerId); timerId = null; startedAt = null;
  }
}
const currentElapsed = () =>
  elapsed + (timerId ? Math.floor((Date.now() - startedAt) / 1000) : 0);

function recordResult(won) {
  if (counted) return;
  counted = true;
  const all = stats();
  const key = mode === 'daily' ? 'daily' : game.difficulty;
  const s = all[key];
  s.played++;
  if (won) {
    s.won++;
    s.totalTime += currentElapsed();
    if (s.best === null || currentElapsed() < s.best) s.best = currentElapsed();
  }
  LS.set('stats', all);

  if (mode === 'daily' && won) {
    const d = dailyState();
    const today = todayStr();
    if (!d.solved[today]) {
      const y = new Date(); y.setDate(y.getDate() - 1);
      const yStr = `${y.getFullYear()}-${String(y.getMonth() + 1).padStart(2, '0')}-${String(y.getDate()).padStart(2, '0')}`;
      d.streak = d.lastWin === yStr ? d.streak + 1 : 1;
      d.lastWin = today;
      d.solved[today] = currentElapsed();
      LS.set('daily', d);
    }
  }
}

function onGameEnd() {
  stopTimer();
  const won = game.status === 'won';
  recordResult(won);
  save();
  if (won) snd.win(); else snd.boom();
  const label = mode === 'daily'
    ? `Daily · ${DIFFICULTIES[game.difficulty].label}`
    : DIFFICULTIES[game.difficulty].label;
  $('#end-title').textContent = won ? 'Cleared! 🎉' : 'Boom 💥';
  $('#end-detail').textContent = won
    ? `${label} cleared in ${fmt(currentElapsed())}.`
    : `${label} — that one was a mine. ${game.revealedCount} squares cleared.`;
  $('#share-btn').hidden = !won;
  setTimeout(() => { $('#end-overlay').hidden = false; }, won ? 350 : 900);
}

// ---------- rendering ----------
function cellSize() {
  const wrapW = Math.min(document.querySelector('.app-shell').clientWidth, 1080);
  const avail = wrapW - 32; // shell padding + board padding
  const fit = Math.floor((avail - (game.cols - 1) * 3) / game.cols);
  return Math.max(26, Math.min(40, fit));
}

function renderAll() {
  document.querySelectorAll('.mode-tab').forEach(t =>
    t.classList.toggle('active', t.dataset.mode === mode));
  const d = dailyState();
  const badge = $('#streak-badge');
  badge.hidden = !(d.streak > 0);
  badge.textContent = `🔥${d.streak}`;
  $('#mode-label').textContent = mode === 'daily'
    ? `Daily · ${DIFFICULTIES[game.difficulty].label} · ${game.cols}×${game.rows}`
    : `${DIFFICULTIES[game.difficulty].label} · ${game.cols}×${game.rows} · ${game.mines} mines`;
  $('#end-overlay').hidden = !(game.status === 'won' || game.status === 'lost');
  if (game.status === 'won' || game.status === 'lost') {
    const won = game.status === 'won';
    $('#end-title').textContent = won ? 'Cleared! 🎉' : 'Boom 💥';
    $('#end-detail').textContent = won
      ? `Cleared in ${fmt(currentElapsed())}.` : 'That one was a mine.';
    $('#share-btn').hidden = !won;
  }
  renderBoard();
  renderHud();
}

function renderHud() {
  $('#hud-mines').textContent = game.mines - game.flagCount;
  $('#hud-time').textContent = fmt(currentElapsed());
  $('#face-btn').textContent =
    game.status === 'won' ? '😎' : game.status === 'lost' ? '😵' : '🙂';
}

function renderBoard() {
  const board = $('#board');
  board.style.gridTemplateColumns = `repeat(${game.cols}, var(--cell-size))`;
  board.style.setProperty('--cell-size', cellSize() + 'px');
  board.innerHTML = '';
  const frag = document.createDocumentFragment();
  game.cells.forEach((cell, i) => frag.appendChild(cellEl(cell, i)));
  board.appendChild(frag);
}

function cellEl(cell, i) {
  const b = document.createElement('button');
  b.className = 'cell';
  b.dataset.idx = i;
  b.setAttribute('role', 'gridcell');
  paintCell(b, cell, i);
  return b;
}

function paintCell(b, cell, i) {
  const over = game.status === 'won' || game.status === 'lost';
  b.className = 'cell';
  b.removeAttribute('data-adj');
  b.innerHTML = '';
  if (mode === 'daily' && !cell.revealed && i === game.startIdx && game.status === 'ready') {
    b.classList.add('start-hint');
  }
  if (cell.revealed) {
    b.classList.add('open');
    if (cell.mine) {
      b.textContent = '✸';
      if (i === game.exploded) b.classList.add('exploded');
    } else if (cell.adj > 0) {
      b.dataset.adj = cell.adj;
      b.textContent = cell.adj;
    } else {
      b.dataset.adj = 0;
    }
  } else if (cell.flagged) {
    if (over && game.status === 'lost' && !cell.mine) {
      b.classList.add('open', 'wrong-flag');
      b.textContent = '✕';
    } else {
      b.innerHTML = '<span class="flag">🚩</span>';
    }
  } else if (over && game.status === 'lost' && cell.mine) {
    b.classList.add('open');
    b.textContent = '✸';
  }
}

function repaint(indexes) {
  const board = $('#board');
  if (game.status === 'lost') { renderBoard(); return; }
  for (const i of indexes) {
    const b = board.children[i];
    if (b) paintCell(b, game.cells[i], i);
  }
}

// ---------- input ----------
let pressTimer = null;
let longPressed = false;

function act(idx, kind) {
  if (game.status === 'won' || game.status === 'lost') return;
  const cell = game.cells[idx];
  let changed = [];
  if (kind === 'flag') {
    if (toggleFlag(game, idx)) { snd.flag(); repaint([idx]); }
  } else if (cell.revealed) {
    changed = chord(game, idx);
    if (changed.length) snd.chord();
    repaint(changed);
  } else if (flagMode) {
    if (toggleFlag(game, idx)) { snd.flag(); repaint([idx]); }
  } else {
    changed = reveal(game, idx);
    if (changed.length && game.status !== 'lost') snd.reveal();
    repaint(changed);
  }
  if (game.status === 'playing') startTimer();
  renderHud();
  save();
  if (game.status === 'won' || game.status === 'lost') {
    renderBoard();
    onGameEnd();
    renderHud();
  }
}

const board = $('#board');
board.addEventListener('pointerdown', e => {
  const b = e.target.closest('.cell');
  if (!b || e.button === 2) return;
  longPressed = false;
  pressTimer = setTimeout(() => {
    longPressed = true;
    act(+b.dataset.idx, 'flag');
    if (navigator.vibrate) navigator.vibrate(30);
  }, 420);
});
const cancelPress = () => { clearTimeout(pressTimer); pressTimer = null; };
board.addEventListener('pointerup', e => {
  cancelPress();
  const b = e.target.closest('.cell');
  if (!b || longPressed || e.button === 2) return;
  act(+b.dataset.idx, 'reveal');
});
board.addEventListener('pointerleave', cancelPress);
board.addEventListener('pointercancel', cancelPress);
board.addEventListener('contextmenu', e => {
  e.preventDefault();
  const b = e.target.closest('.cell');
  if (b) act(+b.dataset.idx, 'flag');
});

// ---------- controls ----------
document.querySelectorAll('.mode-tab').forEach(t =>
  t.addEventListener('click', () => newGame(t.dataset.mode)));
$('#new-btn').addEventListener('click', () => newGame());
$('#face-btn').addEventListener('click', () => newGame());
$('#again-btn').addEventListener('click', () => newGame());
$('#flag-mode-btn').addEventListener('click', e => {
  flagMode = !flagMode;
  e.currentTarget.setAttribute('aria-pressed', String(flagMode));
  toast(flagMode ? 'Flag mode on — tap to flag' : 'Flag mode off — tap to reveal');
});
$('#theme-btn').addEventListener('click', () =>
  applyTheme(document.documentElement.dataset.theme === 'light' ? 'dark' : 'light'));
const soundBtn = $('#sound-btn');
soundBtn.setAttribute('aria-pressed', String(muted));
soundBtn.addEventListener('click', () => {
  muted = !muted; LS.set('muted', muted);
  soundBtn.setAttribute('aria-pressed', String(muted));
  toast(muted ? 'Sound off' : 'Sound on');
});
$('#rules-btn').addEventListener('click', () => $('#rules-dialog').showModal());
$('#stats-btn').addEventListener('click', () => { renderStats(); $('#stats-dialog').showModal(); });
document.querySelectorAll('[data-close]').forEach(b =>
  b.addEventListener('click', () => b.closest('dialog').close()));
$('#share-btn').addEventListener('click', async () => {
  const label = mode === 'daily' ? `Daily ${todayStr()}` : DIFFICULTIES[game.difficulty].label;
  const text = `Minesweeper ${label} cleared in ${fmt(currentElapsed())} 💣 https://718labs.github.io/minesweeper/`;
  try {
    if (navigator.share) await navigator.share({ text });
    else { await navigator.clipboard.writeText(text); toast('Result copied'); }
  } catch {}
});

function renderStats() {
  const all = stats();
  const d = dailyState();
  const rows = [['daily', 'Daily'], ['beginner', 'Beginner'],
                ['intermediate', 'Intermediate'], ['expert', 'Expert']]
    .map(([k, label]) => {
      const s = all[k];
      const pct = s.played ? Math.round((s.won / s.played) * 100) + '%' : '—';
      const avg = s.won ? fmt(Math.round(s.totalTime / s.won)) : '—';
      return `<tr><td>${label}</td><td>${s.played}</td><td>${s.won}</td><td>${pct}</td>` +
             `<td>${s.best === null ? '—' : fmt(s.best)}</td><td>${avg}</td></tr>`;
    }).join('');
  $('#stats-body').innerHTML =
    `<p>Daily streak: <strong>${d.streak}</strong> 🔥</p>` +
    `<table class="stats-table"><thead><tr><th>Mode</th><th>Played</th><th>Won</th>` +
    `<th>Win %</th><th>Best</th><th>Avg win</th></tr></thead><tbody>${rows}</tbody></table>`;
}

let resizeT;
window.addEventListener('resize', () => {
  clearTimeout(resizeT);
  resizeT = setTimeout(() => { if (game) renderBoard(); }, 150);
});
document.addEventListener('visibilitychange', () => { if (document.hidden) save(); });

// ---------- boot ----------
if (!resume()) newGame(mode);
