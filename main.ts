// Nonogram solver for make.fun nonogram-solver-01-run-20261202.
// Strategy: exact line DP (forward/backward feasibility + capped arrangement counts),
// queue-driven line propagation, then depth-first search that branches on the
// whole line (row or column) with the fewest remaining arrangements, enumerating
// that line's placements. All budgets are work counters (line solves), never the
// clock, so two runs write identical bytes.
// SPDX-License-Identifier: MIT
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const UNKNOWN = 0, FILLED = 1, EMPTY = 2;
const CAP = 1e9;

// ---- one line: DP over block placements -------------------------------------
// Returns { ok, out, count }: out[c] = forced value or UNKNOWN; count = number
// of arrangements consistent with the line's current cells (capped at CAP).
function solveLine(line, clue, out, scratch) {
  const L = line.length, k = clue.length;
  const { fwd, bwd, fc, bc, emptyBefore, filledBefore, fillMark, canEmpty } = scratch;
  for (let i = 0; i < L; i++) {
    emptyBefore[i + 1] = emptyBefore[i] + (line[i] === EMPTY ? 1 : 0);
    filledBefore[i + 1] = filledBefore[i] + (line[i] === FILLED ? 1 : 0);
  }
  emptyBefore[0] = 0; filledBefore[0] = 0;
  for (let i = 0; i < L; i++) {
    emptyBefore[i + 1] = emptyBefore[i] + (line[i] === EMPTY ? 1 : 0);
    filledBefore[i + 1] = filledBefore[i] + (line[i] === FILLED ? 1 : 0);
  }
  const noEmpty = (a, b) => emptyBefore[b] - emptyBefore[a] === 0;
  const noFilled = (a, b) => filledBefore[b] - filledBefore[a] === 0;
  const W1 = L + 1, W2 = L + 2;
  for (let i = 0; i <= L; i++) { fwd[i] = noFilled(0, i) ? 1 : 0; fc[i] = fwd[i]; }
  for (let j = 1; j <= k; j++) {
    const len = clue[j - 1];
    fwd[j * W1] = 0; fc[j * W1] = 0;
    for (let i = 1; i <= L; i++) {
      let ok = 0, cnt = 0;
      if (fwd[j * W1 + i - 1] === 1 && line[i - 1] !== FILLED) { ok = 1; cnt += fc[j * W1 + i - 1]; }
      const s = i - len;
      if (s >= 0 && noEmpty(s, i)) {
        if (j === 1) { if (fwd[s] === 1) { ok = 1; cnt += fc[s]; } }
        else if (s >= 1 && line[s - 1] !== FILLED && fwd[(j - 1) * W1 + s - 1] === 1) { ok = 1; cnt += fc[(j - 1) * W1 + s - 1]; }
      }
      fwd[j * W1 + i] = ok; fc[j * W1 + i] = Math.min(CAP, cnt);
    }
  }
  if (fwd[k * W1 + L] !== 1) return { ok: false, count: 0 };
  const count = fc[k * W1 + L];
  for (let i = 0; i <= L; i++) { bwd[k * W2 + i] = noFilled(i, L) ? 1 : 0; bc[k * W2 + i] = bwd[k * W2 + i]; }
  for (let j = k - 1; j >= 0; j--) {
    const len = clue[j];
    bwd[j * W2 + L] = 0; bc[j * W2 + L] = 0;
    for (let i = L - 1; i >= 0; i--) {
      let ok = 0, cnt = 0;
      if (line[i] !== FILLED && bwd[j * W2 + i + 1] === 1) { ok = 1; cnt += bc[j * W2 + i + 1]; }
      const e = i + len;
      if (e <= L && noEmpty(i, e)) {
        if (j === k - 1) { if (bwd[k * W2 + e] === 1) { ok = 1; cnt += bc[k * W2 + e]; } }
        else if (e < L && line[e] !== FILLED && bwd[(j + 1) * W2 + e + 1] === 1) { ok = 1; cnt += bc[(j + 1) * W2 + e + 1]; }
      }
      bwd[j * W2 + i] = ok; bc[j * W2 + i] = Math.min(CAP, cnt);
    }
  }
  canEmpty.fill(0); fillMark.fill(0);
  for (let c = 0; c < L; c++) {
    if (line[c] === FILLED) continue;
    for (let j = 0; j <= k; j++) if (fwd[j * W1 + c] === 1 && bwd[j * W2 + c + 1] === 1) { canEmpty[c] = 1; break; }
  }
  for (let j = 0; j < k; j++) {
    const len = clue[j];
    for (let s = 0; s + len <= L; s++) {
      if (!noEmpty(s, s + len)) continue;
      const left = j === 0 ? fwd[s] === 1 : s >= 1 && line[s - 1] !== FILLED && fwd[j * W1 + s - 1] === 1;
      if (!left) continue;
      const e = s + len;
      const right = j === k - 1 ? bwd[k * W2 + e] === 1 : e < L && line[e] !== FILLED && bwd[(j + 1) * W2 + e + 1] === 1;
      if (!right) continue;
      fillMark[s]++; fillMark[e]--;
    }
  }
  let run = 0;
  for (let c = 0; c < L; c++) {
    run += fillMark[c];
    const f = run > 0, e = canEmpty[c] === 1;
    if (!f && !e) return { ok: false, count: 0 };
    out[c] = f && e ? UNKNOWN : f ? FILLED : EMPTY;
  }
  return { ok: true, count };
}

function makeScratch(maxL, maxK) {
  const n1 = (maxK + 1) * (maxL + 1), n2 = (maxK + 1) * (maxL + 2);
  return {
    fwd: new Uint8Array(n1), bwd: new Uint8Array(n2),
    fc: new Float64Array(n1), bc: new Float64Array(n2),
    emptyBefore: new Int32Array(maxL + 1), filledBefore: new Int32Array(maxL + 1),
    fillMark: new Int32Array(maxL + 1), canEmpty: new Uint8Array(maxL),
  };
}

// ---- puzzle solver -----------------------------------------------------------
function solvePuzzle(puzzle, budget) {
  const { width: W, height: H, rows, cols } = puzzle;
  const scratch = makeScratch(Math.max(W, H), Math.max(...rows.map(r => r.length), ...cols.map(c => c.length), 1));
  const rowBuf = new Int8Array(W), rowOut = new Int8Array(W);
  const colBuf = new Int8Array(H), colOut = new Int8Array(H);
  const rowCount = new Float64Array(H).fill(CAP), colCount = new Float64Array(W).fill(CAP);
  let work = 0;

  // Propagate from dirty lines; returns 'solved' | 'stuck' | 'contradiction'.
  function propagate(grid, dirtyR, dirtyC) {
    const rowDirty = dirtyR ?? new Uint8Array(H).fill(1);
    const colDirty = dirtyC ?? new Uint8Array(W).fill(1);
    for (let more = true; more;) {
      more = false;
      for (let y = 0; y < H; y++) {
        if (!rowDirty[y]) continue;
        rowDirty[y] = 0;
        let unknown = 0;
        for (let x = 0; x < W; x++) { rowBuf[x] = grid[y * W + x]; if (rowBuf[x] === UNKNOWN) unknown++; }
        if (unknown === 0) { rowCount[y] = 1; continue; }
        if (++work > budget) return 'stuck';
        const r = solveLine(rowBuf, rows[y], rowOut, scratch);
        if (!r.ok) return 'contradiction';
        rowCount[y] = r.count;
        for (let x = 0; x < W; x++) if (rowOut[x] !== rowBuf[x]) { grid[y * W + x] = rowOut[x]; colDirty[x] = 1; more = true; }
      }
      for (let x = 0; x < W; x++) {
        if (!colDirty[x]) continue;
        colDirty[x] = 0;
        let unknown = 0;
        for (let y = 0; y < H; y++) { colBuf[y] = grid[y * W + x]; if (colBuf[y] === UNKNOWN) unknown++; }
        if (unknown === 0) { colCount[x] = 1; continue; }
        if (++work > budget) return 'stuck';
        const r = solveLine(colBuf, cols[x], colOut, scratch);
        if (!r.ok) return 'contradiction';
        colCount[x] = r.count;
        for (let y = 0; y < H; y++) if (colOut[y] !== colBuf[y]) { grid[y * W + x] = colOut[y]; rowDirty[y] = 1; more = true; }
      }
    }
    for (let i = 0; i < grid.length; i++) if (grid[i] === UNKNOWN) return 'stuck';
    return verify(puzzle, grid) ? 'solved' : 'contradiction';
  }

  // Per-cell filled-arrangement counts for one line (capped), via the same
  // forward/backward DP: filledWays[c] over total arrangements gives a
  // data-driven value ordering and branch-cell choice.
  function cellWays(line, clue) {
    const L = line.length, k = clue.length;
    const r = solveLine(line, clue, new Int8Array(L), scratch);
    if (!r.ok) return null;
    const { fc, bc } = scratch;
    const W1 = L + 1, W2 = L + 2;
    const filledWays = new Float64Array(L);
    const diff = new Float64Array(L + 1);
    for (let j = 0; j < k; j++) {
      const len = clue[j];
      for (let s = 0; s + len <= L; s++) {
        let left;
        if (j === 0) left = fc[s];
        else { if (s < 1 || line[s - 1] === FILLED) continue; left = fc[j * W1 + s - 1]; }
        if (left === 0) continue;
        const e = s + len;
        let right;
        if (j === k - 1) right = bc[k * W2 + e];
        else { if (e >= L || line[e] === FILLED) continue; right = bc[(j + 1) * W2 + e + 1]; }
        if (right === 0) continue;
        // the placement itself must not cover an EMPTY cell
        let bad = false;
        for (let c = s; c < e; c++) if (line[c] === EMPTY) { bad = true; break; }
        if (bad) continue;
        const w = Math.min(CAP, left * right);
        diff[s] += w; diff[e] -= w;
      }
    }
    let run = 0;
    for (let c = 0; c < L; c++) { run += diff[c]; filledWays[c] = run; }
    return { filledWays, total: r.count };
  }

  // Probing: for each unknown cell, propagate both values on copies (seeded
  // with just that cell's row and column, since `grid` is at a fixed point).
  // A contradicting value is ruled out; cells both trials agree on are set.
  // Returns 'solved' | 'stuck' | 'contradiction'.
  function probe(grid) {
    let status = propagate(grid);
    if (status !== 'stuck') return status;
    let unknowns = 0;
    for (let i = 0; i < grid.length; i++) if (grid[i] === UNKNOWN) unknowns++;
    if (unknowns > 2600) return 'stuck'; // probing pays only once the grid is fairly determined
    for (let moved = true; moved;) {
      moved = false;
      for (let cell = 0; cell < grid.length; cell++) {
        if (grid[cell] !== UNKNOWN) continue;
        if (work > budget) return 'stuck';
        const cx = cell % W, cy = (cell / W) | 0;
        const trialOf = (v) => {
          const g = grid.slice();
          g[cell] = v;
          const dr = new Uint8Array(H); dr[cy] = 1;
          const dc = new Uint8Array(W); dc[cx] = 1;
          return { g, s: propagate(g, dr, dc) };
        };
        const a = trialOf(FILLED);
        if (a.s === 'solved') { grid.set(a.g); return 'solved'; }
        const b = trialOf(EMPTY);
        if (b.s === 'solved' && a.s === 'contradiction') { grid.set(b.g); return 'solved'; }
        if (a.s === 'contradiction' && b.s === 'contradiction') return 'contradiction';
        let changed = false;
        if (a.s === 'contradiction') { grid.set(b.g); changed = true; }
        else if (b.s === 'contradiction') { grid.set(a.g); changed = true; }
        else {
          for (let i = 0; i < grid.length; i++) {
            if (grid[i] === UNKNOWN && a.g[i] !== UNKNOWN && a.g[i] === b.g[i]) { grid[i] = a.g[i]; changed = true; }
          }
          if (changed) { status = propagate(grid); if (status !== 'stuck') return status; }
        }
        if (changed) moved = true;
      }
    }
    if (process.env.NONOGRAM_DEBUG) { let u = 0; for (let i = 0; i < grid.length; i++) if (grid[i] === UNKNOWN) u++; console.error(`probe done work=${work} unknowns=${u}`); }
    return 'stuck';
  }

  let bestPartial = null, bestKnown = -1;
  let aborted = false;
  function notePartial(grid) {
    let known = 0;
    for (let i = 0; i < grid.length; i++) if (grid[i] !== UNKNOWN) known++;
    if (known > bestKnown) { bestKnown = known; bestPartial = grid.slice(); }
  }
  function dfs(grid, depth) {
    if (work > budget) { aborted = true; notePartial(grid); return null; }
    let status = propagate(grid);
    if (status === 'stuck' && work <= budget) {
      let unknowns = 0;
      for (let i = 0; i < grid.length; i++) if (grid[i] === UNKNOWN) unknowns++;
      if (depth === 0 || unknowns <= 120) { status = probe(grid); if (status === 'stuck') status = propagate(grid); } // refresh line counts probe may have left stale
    }
    if (status === 'solved') return grid;
    if (status === 'contradiction') { notePartial(grid); return null; }
    if (work > budget) { aborted = true; notePartial(grid); return null; }
    notePartial(grid);
    // Pick the incomplete line with the fewest arrangements; inside it, the
    // unknown cell whose arrangement split is most skewed.
    let kind = -1, idx = -1, cnt = Infinity;
    for (let y = 0; y < H; y++) if (rowCount[y] > 1 && rowCount[y] < cnt) { cnt = rowCount[y]; kind = 0; idx = y; }
    for (let x = 0; x < W; x++) if (colCount[x] > 1 && colCount[x] < cnt) { cnt = colCount[x]; kind = 1; idx = x; }
    if (idx < 0) return null;
    const L = kind === 0 ? W : H;
    const line = new Int8Array(L);
    if (kind === 0) { for (let x = 0; x < W; x++) line[x] = grid[idx * W + x]; }
    else { for (let y = 0; y < H; y++) line[y] = grid[y * W + idx]; }
    const ways = cellWays(line, kind === 0 ? rows[idx] : cols[idx]);
    if (!ways) return null;
    let cell = -1, cellVal = FILLED, bestSkew = -1;
    for (let c = 0; c < L; c++) {
      if (line[c] !== UNKNOWN) continue;
      const f = Math.min(ways.filledWays[c], ways.total), e = ways.total - f;
      if (f <= 0 || e <= 0) continue; // would have been forced by propagation
      const skew = Math.max(f, e) / ways.total;
      if (skew > bestSkew) { bestSkew = skew; cell = c; cellVal = f >= e ? FILLED : EMPTY; }
    }
    if (cell < 0) { // counts hit the cap: fall back to the first unknown cell of the line
      for (let c = 0; c < L; c++) if (line[c] === UNKNOWN) { cell = c; cellVal = FILLED; break; }
      if (cell < 0) return null;
    }
    const pos = kind === 0 ? idx * W + cell : cell * W + idx;
    for (const v of [cellVal, cellVal === FILLED ? EMPTY : FILLED]) {
      const g = grid.slice();
      g[pos] = v;
      const r = dfs(g, depth + 1);
      if (r) return r;
      if (aborted) return null;
    }
    return null;
  }

  const solved = dfs(new Int8Array(W * H), 0);
  if (process.env.NONOGRAM_DEBUG) console.error(`work=${work} aborted=${aborted} solved=${!!solved}`);
  return solved ?? bestPartial ?? new Int8Array(W * H);
}

function verify(puzzle, grid) {
  const { width: W, height: H, rows, cols } = puzzle;
  const clueOf = (cells) => { const o = []; let r = 0; for (const c of cells) { if (c === FILLED) r++; else if (r) { o.push(r); r = 0; } } if (r) o.push(r); return o; };
  const same = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);
  for (let y = 0; y < H; y++) if (!same(clueOf(grid.subarray(y * W, (y + 1) * W)), rows[y])) return false;
  for (let x = 0; x < W; x++) { const col = []; for (let y = 0; y < H; y++) col.push(grid[y * W + x]); if (!same(clueOf(col), cols[x])) return false; }
  return true;
}

// ---- io ----------------------------------------------------------------------
const I = process.env.MAKEFUN_INPUT_DIR ?? '/input';
const O = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
const ids = readdirSync(I).sort();
// Work budget per puzzle (line solves): generous for small puzzles, scaled so
// the whole set stays far inside the 60 s wall on one core.
const BUDGETS = [60000, 60000, 90000, 90000, 320000, 320000, 25000, 25000, 25000, 25000];
ids.forEach((id, n) => {
  const lines = readFileSync(join(I, id, 'puzzle.txt'), 'utf8').trim().split('\n');
  const [width, height] = lines[0].split(' ').map(Number);
  const clue = (l) => (l.trim() === '0' ? [] : l.trim().split(/\s+/).map(Number));
  const puzzle = { width, height, rows: lines.slice(1, 1 + height).map(clue), cols: lines.slice(1 + height, 1 + height + width).map(clue) };
  const grid = solvePuzzle(puzzle, process.env.NONOGRAM_BUDGET_ALL ? Number(process.env.NONOGRAM_BUDGET_ALL) : (BUDGETS[n] ?? 2000000));
  const out = [];
  for (let y = 0; y < height; y++) { let row = ''; for (let x = 0; x < width; x++) row += grid[y * width + x] === FILLED ? '#' : '.'; out.push(row); }
  mkdirSync(join(O, id), { recursive: true });
  writeFileSync(join(O, id, 'solution.txt'), out.join('\n') + '\n');
});
