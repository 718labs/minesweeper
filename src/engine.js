// Minesweeper engine — pure logic, no DOM. Client-only.

export const DIFFICULTIES = {
  beginner:     { label: 'Beginner',     rows: 9,  cols: 9,  mines: 10 },
  intermediate: { label: 'Intermediate', rows: 16, cols: 16, mines: 40 },
  expert:       { label: 'Expert',       rows: 16, cols: 30, mines: 99 },
};

// Deterministic RNG (mulberry32) + string seed hash, same as Sudoku daily.
export function hashSeed(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function neighbors(rows, cols, idx) {
  const r = Math.floor(idx / cols), c = idx % cols, out = [];
  for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
    if (!dr && !dc) continue;
    const nr = r + dr, nc = c + dc;
    if (nr >= 0 && nr < rows && nc >= 0 && nc < cols) out.push(nr * cols + nc);
  }
  return out;
}

// Daily board: same for everyone. Difficulty rotates by weekday; mines are
// pre-placed from the date seed with the center 3x3 kept clear as the opening.
export function dailyConfig(dateStr) {
  const day = new Date(dateStr + 'T12:00:00').getDay(); // 0 Sun … 6 Sat
  const rotation = ['beginner', 'intermediate', 'intermediate', 'intermediate',
                    'intermediate', 'intermediate', 'expert'];
  return { difficulty: rotation[day], seed: hashSeed('minesweeper-daily-' + dateStr) };
}

export function createGame({ rows, cols, mines, seed = null, fixedBoard = false }) {
  const state = {
    rows, cols, mines, seed, fixedBoard,
    cells: Array.from({ length: rows * cols }, () => ({
      mine: false, revealed: false, flagged: false, adj: 0,
    })),
    status: 'ready', // ready | playing | won | lost
    minesPlaced: false,
    revealedCount: 0,
    flagCount: 0,
    exploded: -1,
    moves: 0,
  };
  if (fixedBoard) {
    const center = Math.floor(rows / 2) * cols + Math.floor(cols / 2);
    placeMines(state, center, mulberry32(seed ?? 1));
    state.startIdx = center;
  }
  return state;
}

export function placeMines(state, safeIdx, rng) {
  const { rows, cols, mines, cells } = state;
  let excluded = new Set([safeIdx, ...neighbors(rows, cols, safeIdx)]);
  if (rows * cols - excluded.size < mines) excluded = new Set([safeIdx]);
  const pool = [];
  for (let i = 0; i < rows * cols; i++) if (!excluded.has(i)) pool.push(i);
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  for (let k = 0; k < mines; k++) cells[pool[k]].mine = true;
  for (let i = 0; i < cells.length; i++) {
    cells[i].adj = neighbors(rows, cols, i).filter(n => cells[n].mine).length;
  }
  state.minesPlaced = true;
}

function checkWin(state) {
  if (state.revealedCount === state.rows * state.cols - state.mines) {
    state.status = 'won';
    for (const cell of state.cells) if (cell.mine && !cell.flagged) {
      cell.flagged = true; state.flagCount++;
    }
    return true;
  }
  return false;
}

// Reveal one cell (flood-fills zero regions). Returns list of changed indexes.
export function reveal(state, idx, rng = Math.random) {
  const changed = [];
  if (state.status === 'won' || state.status === 'lost') return changed;
  const cell = state.cells[idx];
  if (cell.revealed || cell.flagged) return changed;
  if (!state.minesPlaced) placeMines(state, idx, rng);
  if (state.status === 'ready') state.status = 'playing';
  state.moves++;

  if (cell.mine) {
    cell.revealed = true;
    state.exploded = idx;
    state.status = 'lost';
    changed.push(idx);
    return changed;
  }

  const stack = [idx];
  while (stack.length) {
    const i = stack.pop();
    const c = state.cells[i];
    if (c.revealed || c.flagged || c.mine) continue;
    c.revealed = true;
    state.revealedCount++;
    changed.push(i);
    if (c.adj === 0) {
      for (const n of neighbors(state.rows, state.cols, i)) {
        if (!state.cells[n].revealed) stack.push(n);
      }
    }
  }
  checkWin(state);
  return changed;
}

export function toggleFlag(state, idx) {
  if (state.status === 'won' || state.status === 'lost') return false;
  const cell = state.cells[idx];
  if (cell.revealed) return false;
  cell.flagged = !cell.flagged;
  state.flagCount += cell.flagged ? 1 : -1;
  if (state.status === 'ready') state.status = 'playing';
  return true;
}

// Chord: on a revealed number whose flagged neighbors equal the number,
// reveal the rest. Returns changed indexes (may include a mine → loss).
export function chord(state, idx) {
  const changed = [];
  if (state.status !== 'playing') return changed;
  const cell = state.cells[idx];
  if (!cell.revealed || cell.adj === 0) return changed;
  const ns = neighbors(state.rows, state.cols, idx);
  const flags = ns.filter(n => state.cells[n].flagged).length;
  if (flags !== cell.adj) return changed;
  for (const n of ns) {
    if (state.status === 'lost') break;
    changed.push(...reveal(state, n));
  }
  return changed;
}

export function serialize(state) {
  return {
    rows: state.rows, cols: state.cols, mines: state.mines,
    seed: state.seed, fixedBoard: state.fixedBoard,
    status: state.status, minesPlaced: state.minesPlaced,
    revealedCount: state.revealedCount, flagCount: state.flagCount,
    exploded: state.exploded, moves: state.moves,
    startIdx: state.startIdx ?? -1,
    cells: state.cells.map(c =>
      (c.mine ? 1 : 0) | (c.revealed ? 2 : 0) | (c.flagged ? 4 : 0)),
  };
}

export function deserialize(data) {
  const state = createGame({
    rows: data.rows, cols: data.cols, mines: data.mines,
    seed: data.seed, fixedBoard: false,
  });
  Object.assign(state, {
    fixedBoard: data.fixedBoard, status: data.status,
    minesPlaced: data.minesPlaced, revealedCount: data.revealedCount,
    flagCount: data.flagCount, exploded: data.exploded, moves: data.moves,
    startIdx: data.startIdx,
  });
  data.cells.forEach((bits, i) => {
    state.cells[i].mine = !!(bits & 1);
    state.cells[i].revealed = !!(bits & 2);
    state.cells[i].flagged = !!(bits & 4);
  });
  for (let i = 0; i < state.cells.length; i++) {
    state.cells[i].adj =
      neighbors(state.rows, state.cols, i).filter(n => state.cells[n].mine).length;
  }
  return state;
}
