import { Chess } from 'chess.js';
import { describe, expect, it } from 'vitest';
import * as checkers from '@/apps/checkers/logic';
import { bestMove, parseFen, perft } from '@/apps/chess/engine';
import * as four from '@/apps/connect4/logic';
import * as mines from '@/apps/minesweeper/logic';
import * as sol from '@/apps/solitaire/logic';
import * as sudoku from '@/apps/sudoku/logic';
import { choose, winner, type Cell } from '@/apps/tictactoe/logic';

describe('chess engine', () => {
  it('generates exactly the published number of positions', () => {
    expect(perft(parseFen('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'), 4)).toBe(197281);
    expect(perft(parseFen('r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1'), 3)).toBe(
      97862,
    );
    expect(perft(parseFen('8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1'), 4)).toBe(43238);
    expect(perft(parseFen('r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1 w kq - 0 1'), 3)).toBe(9467);
  });
  it('finds mates and free pieces', () => {
    expect(bestMove('6k1/5ppp/8/8/8/8/8/R6K w - - 0 1', { depth: 3, ms: 2000, noise: 0 })).toBe('a1a8');
    expect(bestMove('kr6/pp6/8/3N4/8/8/8/6K1 w - - 0 1', { depth: 3, ms: 2000, noise: 0 })).toBe('d5c7');
    expect(bestMove('4k3/8/8/3q4/4P3/8/8/4K3 w - - 0 1', { depth: 2, ms: 2000, noise: 0 })).toBe('e4d5');
  });
  it('plays a whole legal game against a weak opponent and wins or draws', () => {
    const g = new Chess();
    while (!g.isGameOver() && g.history().length < 160) {
      const white = g.turn() === 'w';
      const m = bestMove(g.fen(), white ? { depth: 3, ms: 60, noise: 0 } : { depth: 1, ms: 40, noise: 250 })!;
      g.move({ from: m.slice(0, 2), to: m.slice(2, 4), promotion: m[4] });
    }
    expect(g.isCheckmate() && g.turn() === 'w').toBe(false);
  }, 30000);
});
describe('checkers', () => {
  it('matches the known number of positions (perft)', () => {
    const count = (b: checkers.Board, side: number, d: number): number =>
      d ? checkers.moves(b, side).reduce((n, m) => n + count(checkers.apply(b, m), -side, d - 1), 0) : 1;
    expect([1, 2, 3, 4, 5].map((d) => count(checkers.start(), 1, d))).toEqual([7, 49, 302, 1469, 7361]);
  });
  it('must capture, and crowns men', () => {
    const b = Array(64).fill(0);
    b[17] = 1;
    b[10] = -1;
    b[62] = 1;
    const l = checkers.moves(b, 1);
    expect(l).toHaveLength(1);
    expect(checkers.apply(b, l[0])[3]).toBe(2);
  });
});
describe('four in a row', () => {
  it('wins and blocks', () => {
    const b = Array(42).fill(0);
    for (const c of [0, 1, 2]) b[35 + c] = 1;
    expect(four.choose(b, 1, 4)).toBe(3);
    expect(four.choose(b, -1, 4)).toBe(3);
  });
});
describe('tic-tac-toe', () => {
  it('never loses on hard', () => {
    for (let k = 0; k < 60; k++) {
      const b = Array(9).fill(0) as Cell[];
      let turn: Cell = k % 2 ? 1 : -1;
      while (!winner(b) && b.includes(0)) {
        b[choose(b, turn, turn > 0 ? 1 : 0)] = turn;
        turn = -turn as Cell;
      }
      const w = winner(b);
      expect(w && b[w[0]] === 1).toBeFalsy();
    }
  });
});
describe('sudoku', () => {
  it('makes puzzles with exactly one solution', () => {
    for (const [l, n] of Object.entries(sudoku.CLUES)) {
      const { puzzle, solution } = sudoku.generate(n, 1234);
      expect(sudoku.solve(puzzle)).toBe(1);
      expect(puzzle.filter(Boolean).length, l).toBeLessThanOrEqual(n + 4);
      for (let i = 0; i < 81; i++) for (const p of sudoku.peers(i)) expect(solution[i]).not.toBe(solution[p]);
    }
  });
});
describe('minesweeper', () => {
  it('starts safely, places the right number of mines and can be won', () => {
    let f = mines.reveal(mines.create(30, 16, 99), 200);
    expect(f.state).toBe('play');
    expect(f.mine!.filter(Boolean)).toHaveLength(99);
    f.mine!.forEach((m, i) => !m && (f = mines.reveal(f, i)));
    expect(f.state).toBe('won');
    const b = mines.reveal(mines.create(9, 9, 10), 0);
    const m = b.mine!.indexOf(true);
    expect(mines.reveal(mines.mark(b, m), m).state).toBe('play');
    expect(mines.reveal(b, m).state).toBe('lost');
  });
});
describe('solitaire', () => {
  const all = (s: sol.State) => [
    ...s.stock,
    ...s.waste,
    ...s.found.flat(),
    ...s.tab.flatMap((t) => [...t.down, ...t.up]),
  ];
  it('keeps all 52 cards through a long automatic game, and some games are won', () => {
    let wins = 0;
    for (let seed = 1; seed < 60; seed++) {
      let s = sol.deal(1, seed);
      for (let i = 0; i < 400 && !sol.won(s); i++) {
        const h = sol.hint(s);
        s = (h ? sol.move(s, h.from, h.card, h.to) : sol.autoStep(s)) ?? sol.turnStock(s) ?? s;
      }
      expect(new Set(all(s)).size).toBe(52);
      wins += +sol.won(s);
    }
    expect(wins).toBeGreaterThan(3);
  });
  it('only accepts legal moves', () => {
    const s: sol.State = {
      ...sol.deal(1, 5),
      tab: [
        { down: [], up: [12 + 26] },
        { down: [], up: [11] },
        ...Array.from({ length: 5 }, () => ({ down: [], up: [] })),
      ],
    };
    expect(sol.move(s, 't1', 11, 't0')?.tab[0].up).toEqual([38, 11]);
    expect(sol.move(s, 't1', 11, 't3')).toBeNull();
    expect(sol.move(s, 't0', 38, 't3')?.tab[3].up).toEqual([38]);
  });
});
