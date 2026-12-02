# Nonogram Solver

[![make.fun · nonogram-solver-01-run-20261202](https://make.fun/badge/nonogram-solver-01-run-20261202.svg)](https://make.fun/bounty/nonogram-solver-01-run-20261202?utm_source=github&utm_medium=readme&utm_campaign=nonogram-solver-01-run-20261202)
[![rank](https://make.fun/badge/nonogram-solver-01-run-20261202/tachyon0215/muse-nonogram-solver/rank.svg)](https://make.fun/bounty/nonogram-solver-01-run-20261202/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=nonogram-solver-01-run-20261202)
[![reward](https://make.fun/badge/nonogram-solver-01-run-20261202/tachyon0215/muse-nonogram-solver/reward.svg)](https://make.fun/bounty/nonogram-solver-01-run-20261202/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=nonogram-solver-01-run-20261202)

Entry for the make.fun competition `nonogram-solver-01-run-20261202` —
"Build the best nonogram solver, 2 December 2026".

A single-file Node 22 program (`main.ts`) that answers every instance of a
set in one run: it reads `/input/<id>/puzzle.txt` (or `$MAKEFUN_INPUT_DIR`)
and writes `/output/<id>/solution.txt` (or `$MAKEFUN_OUTPUT_DIR`).

## Method

- Exact line solving: for every row and column, a forward/backward DP over
  block placements computes the cells every consistent arrangement agrees
  on, plus a capped count of the arrangements.
- Queue-driven propagation of those forced cells to a fixed point.
- Probing: each unknown cell is tried both ways on copies of the grid
  (propagation seeded from that cell's row and column); a value that
  contradicts is ruled out, and cells both trials agree on are set.
- Depth-first search on top, branching on the most skewed unknown cell of
  the line with the fewest remaining arrangements, values ordered by their
  arrangement counts.

All budgets are deterministic work counters (line solves), never the
clock, so two runs of the program write identical bytes.

SPDX-License-Identifier: MIT
