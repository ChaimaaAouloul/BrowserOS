import { beforeAll, describe, expect, it } from 'vitest';
import { openDb } from '@/os/db';
import * as fs from '@/os/fs';
import { safeParts } from '@/lib/zip';

beforeAll(async () => {
  await openDb('fs-test');
  await fs.initFs();
});

describe('virtual filesystem', () => {
  it('creates the standard folders', () => {
    expect(
      fs
        .listDir(fs.ROOT)
        .map((n) => n.name)
        .sort(),
    ).toEqual(['Desktop', 'Documents', 'Downloads', 'Music', 'Pictures', 'Projects', 'Videos']);
  });
  it('stores and reads content, and numbers duplicate names', async () => {
    const a = await fs.createFile('documents', 'a.txt', 'one');
    const b = await fs.createFile('documents', 'A.txt', 'two');
    expect(b.name).toBe('A 2.txt');
    expect(await fs.readText(a.id)).toBe('one');
    await fs.writeFile(a.id, 'changed');
    expect(await fs.readText(a.id)).toBe('changed');
    expect(await fs.readText(b.id)).toBe('two');
  });
  it('trashes, restores and deletes', async () => {
    const d = await fs.createFolder('projects', 'P');
    const f = await fs.createFile(d.id, 'x.txt', 'x');
    await fs.trash([d.id]);
    expect(fs.isTrashed(f.id)).toBe(true);
    expect(fs.search('x.txt')).toHaveLength(0);
    await fs.restore([d.id]);
    expect(fs.pathString(f.id)).toBe('/Projects/P/x.txt');
    await fs.trash([d.id]);
    await fs.emptyTrash();
    expect(fs.getNode(f.id)).toBeUndefined();
    await expect(fs.readText(f.id)).rejects.toThrow();
  });
  it('restores to Documents when the original folder is gone', async () => {
    const d = await fs.createFolder('projects', 'Gone');
    const f = await fs.createFile(d.id, 'orphan.txt', 'x');
    await fs.trash([f.id]);
    await fs.trash([d.id]);
    await fs.deleteForever([d.id]);
    await fs.restore([f.id]);
    expect(fs.getNode(f.id)?.parentId).toBe('documents');
  });
  it('copies folders deeply, even into themselves', async () => {
    const d = await fs.createFolder('projects', 'Deep');
    await fs.createFile(d.id, 'in.txt', 'content');
    const [c] = await fs.copy([d.id], d.id);
    const inner = fs.listDir(c.id);
    expect(inner).toHaveLength(1);
    expect(await fs.readText(inner[0].id)).toBe('content');
  });
  it('refuses impossible moves and protects built-in folders', async () => {
    const d = await fs.createFolder('projects', 'Loop');
    const e = await fs.createFolder(d.id, 'Child');
    await expect(fs.move([d.id], e.id)).rejects.toThrow('itself');
    await expect(fs.trash(['documents'])).rejects.toThrow('Built-in');
    await expect(fs.rename('music', 'x')).rejects.toThrow('Built-in');
  });
  it('rejects empty and path-like names', () => {
    expect(() => fs.cleanName('  ')).toThrow();
    expect(() => fs.cleanName('..')).toThrow();
    expect(fs.cleanName('a/b\\c')).toBe('abc');
  });
  it('cannot be escaped by archive paths', () => {
    expect(safeParts('../../etc/passwd')).toEqual(['etc', 'passwd']);
    expect(safeParts('/a//./b')).toEqual(['a', 'b']);
  });
});
