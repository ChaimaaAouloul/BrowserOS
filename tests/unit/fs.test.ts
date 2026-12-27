import { beforeAll, describe, expect, it, vi } from 'vitest';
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
describe('importing many files at once', () => {
  const file = (name: string, text = name) => new File([text], name, { type: 'text/plain' });
  it('gives each its own name, across groups too', async () => {
    const dir = await fs.createFolder('documents', 'Many');
    const made = await fs.importFiles(
      [file('a.txt', 'one'), file('A.txt', 'two'), ...Array.from({ length: 210 }, () => file('b.txt'))],
      dir.id,
    );
    expect(made.slice(0, 2).map((n) => n.name)).toEqual(['a.txt', 'A 2.txt']);
    expect(new Set(made.map((n) => n.name.toLowerCase())).size).toBe(212);
    expect(made.at(-1)!.name).toBe('b 210.txt');
    expect(await fs.readText(made[1].id)).toBe('two');
    expect(fs.listDir(dir.id)).toHaveLength(212);
  });
  it('keeps what comes before a file that cannot be written', async () => {
    const dir = await fs.createFolder('documents', 'Broken');
    const spy = vi.spyOn(IDBObjectStore.prototype, 'put').mockImplementation(function (
      this: IDBObjectStore,
      value: unknown,
      key?: IDBValidKey,
    ) {
      if ((value as { name?: string }).name === 'bad.txt')
        throw new DOMException('full', 'QuotaExceededError');
      return this.add(value, key);
    });
    await expect(
      fs.importFiles([file('1.txt'), file('2.txt'), file('bad.txt'), file('3.txt')], dir.id),
    ).rejects.toThrow('no storage space');
    spy.mockRestore();
    expect(fs.listDir(dir.id).map((n) => n.name)).toEqual(['1.txt', '2.txt']);
  });
});
