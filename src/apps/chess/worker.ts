import { bestMove } from './engine';

self.onmessage = (e: MessageEvent<{ id: number; fen: string; o: Parameters<typeof bestMove>[1] }>) =>
  self.postMessage({ id: e.data.id, move: bestMove(e.data.fen, e.data.o) });
