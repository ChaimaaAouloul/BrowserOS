import { describe, expect, it } from 'vitest';
import { plan, safeName } from '@/lib/mirror';
import type { FsNode } from '@/os/fs';

const node = (
  id: string,
  parentId: string | null,
  name: string,
  kind: 'dir' | 'file' = 'file',
  created = 1,
) => ({ id, parentId, name, kind, mime: '', size: 1, created, modified: 1 }) satisfies FsNode;
const all = (...n: FsNode[]) => Object.fromEntries(n.map((x) => [x.id, x]));

describe('copy to a folder', () => {
  it('makes names every system accepts', () => {
    expect(safeName('Plan: a/b?.txt')).toBe('Plan_ a_b_.txt');
    expect(safeName('CON.txt')).toBe('_CON.txt');
    expect(safeName('notes. ')).toBe('notes_');
    expect(safeName('..')).toBe('_');
    expect(safeName('Été.md')).toBe('Été.md');
  });
  it('keeps the folders, skips the Trash and never puts two files in one place', () => {
    const p = plan(
      all(
        node('root', null, 'Home', 'dir'),
        node('trash', null, 'Trash', 'dir'),
        node('documents', 'root', 'Documents', 'dir'),
        node('a1', 'documents', 'a?.txt', 'file', 1),
        node('b1', 'documents', 'A_.txt', 'file', 2),
        node('c1', 'trash', 'gone.txt'),
      ),
    );
    expect([...p.keys()]).toEqual(['Documents/a_.txt', 'Documents/A_ (b1).txt']);
  });
});
