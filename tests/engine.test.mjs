import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  DIFFICULTIES, createGame, reveal, toggleFlag, chord,
  dailyConfig, mulberry32, neighbors, serialize, deserialize,
} from '../src/engine.js';

test('difficulty presets match classic sizes', () => {
  assert.deepEqual(
    [DIFFICULTIES.beginner, DIFFICULTIES.intermediate, DIFFICULTIES.expert]
      .map(d => [d.rows, d.cols, d.mines]),
    [[9, 9, 10], [16, 16, 40], [16, 30, 99]]);
});

test('mine count exact and adjacency correct', () => {
  const g = createGame({ ...DIFFICULTIES.expert });
  reveal(g, 0, mulberry32(42));
  assert.equal(g.cells.filter(c => c.mine).length, 99);
  g.cells.forEach((c, i) => {
    if (!c.mine) {
      assert.equal(c.adj, neighbors(g.rows, g.cols, i).filter(n => g.cells[n].mine).length);
    }
  });
});

test('first click is always safe with a clear opening', () => {
  for (let seed = 0; seed < 50; seed++) {
    const g = createGame({ ...DIFFICULTIES.beginner });
    const idx = 40; // center
    reveal(g, idx, mulberry32(seed));
    assert.notEqual(g.status, 'lost');
    assert.equal(g.cells[idx].mine, false);
    assert.equal(g.cells[idx].adj, 0, 'opening cell has no adjacent mines');
    assert.ok(g.revealedCount > 1, 'flood opened more than one cell');
  }
});

test('flood reveal opens zero region plus numbered border', () => {
  const g = createGame({ rows: 5, cols: 5, mines: 1 });
  // Force a known layout: mine at corner 0.
  g.cells[0].mine = true;
  g.cells.forEach((c, i) => {
    c.adj = neighbors(5, 5, i).filter(n => g.cells[n].mine).length;
  });
  g.minesPlaced = true;
  reveal(g, 24);
  assert.equal(g.status, 'won');
  assert.equal(g.revealedCount, 24);
});

test('revealing a mine loses and marks explosion', () => {
  const g = createGame({ rows: 3, cols: 3, mines: 1 });
  g.cells[4].mine = true; g.minesPlaced = true;
  reveal(g, 4);
  assert.equal(g.status, 'lost');
  assert.equal(g.exploded, 4);
});

test('flags toggle, count, and block reveal', () => {
  const g = createGame({ ...DIFFICULTIES.beginner });
  assert.equal(toggleFlag(g, 0), true);
  assert.equal(g.flagCount, 1);
  reveal(g, 0, mulberry32(7));
  assert.equal(g.cells[0].revealed, false, 'flagged cell not revealed');
  assert.equal(toggleFlag(g, 0), true);
  assert.equal(g.flagCount, 0);
});

test('chord reveals neighbors only when flags satisfy the number', () => {
  const g = createGame({ rows: 3, cols: 3, mines: 1 });
  g.cells[0].mine = true; g.minesPlaced = true;
  g.cells.forEach((c, i) => {
    c.adj = neighbors(3, 3, i).filter(n => g.cells[n].mine).length;
  });
  reveal(g, 4); // center, adj 1
  assert.deepEqual(chord(g, 4), [], 'no flags yet — chord does nothing');
  toggleFlag(g, 0);
  const changed = chord(g, 4);
  assert.ok(changed.length > 0);
  assert.equal(g.status, 'won');
});

test('chord with a wrong flag detonates', () => {
  const g = createGame({ rows: 3, cols: 3, mines: 1 });
  g.cells[0].mine = true; g.minesPlaced = true;
  g.cells.forEach((c, i) => {
    c.adj = neighbors(3, 3, i).filter(n => g.cells[n].mine).length;
  });
  reveal(g, 4);
  toggleFlag(g, 1); // wrong flag
  chord(g, 4);
  assert.equal(g.status, 'lost');
});

test('win detection auto-flags remaining mines', () => {
  const g = createGame({ rows: 2, cols: 2, mines: 1 });
  g.cells[0].mine = true; g.minesPlaced = true;
  g.cells.forEach((c, i) => {
    c.adj = neighbors(2, 2, i).filter(n => g.cells[n].mine).length;
  });
  reveal(g, 1); reveal(g, 2); reveal(g, 3);
  assert.equal(g.status, 'won');
  assert.equal(g.cells[0].flagged, true);
  assert.equal(g.flagCount, 1);
});

test('daily config is deterministic and board identical for everyone', () => {
  const a = dailyConfig('2026-12-23');
  const b = dailyConfig('2026-12-23');
  assert.deepEqual(a, b);
  const d = DIFFICULTIES[a.difficulty];
  const g1 = createGame({ ...d, seed: a.seed, fixedBoard: true });
  const g2 = createGame({ ...d, seed: b.seed, fixedBoard: true });
  assert.deepEqual(
    g1.cells.map(c => c.mine), g2.cells.map(c => c.mine));
  assert.equal(g1.cells.filter(c => c.mine).length, d.mines);
  // Center opening is guaranteed clear.
  assert.equal(g1.cells[g1.startIdx].mine, false);
  assert.equal(g1.cells[g1.startIdx].adj, 0);
  reveal(g1, g1.startIdx);
  assert.notEqual(g1.status, 'lost');
  // Different date → different seed.
  assert.notEqual(dailyConfig('2026-12-24').seed, a.seed);
});

test('serialize/deserialize round-trips a game in progress', () => {
  const g = createGame({ ...DIFFICULTIES.intermediate });
  reveal(g, 100, mulberry32(99));
  toggleFlag(g, 0);
  const restored = deserialize(JSON.parse(JSON.stringify(serialize(g))));
  assert.equal(restored.status, g.status);
  assert.equal(restored.revealedCount, g.revealedCount);
  assert.equal(restored.flagCount, g.flagCount);
  assert.deepEqual(restored.cells.map(c => c.mine), g.cells.map(c => c.mine));
  assert.deepEqual(restored.cells.map(c => c.adj), g.cells.map(c => c.adj));
});
