import { beforeAll, describe, expect, it, vi } from 'vitest';
import { openDb } from '@/os/db';
import * as fs from '@/os/fs';
import { extractZip, safeParts, zipNodes } from '@/lib/zip';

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
describe('many items together', () => {
  it('moves, bins and restores a folder with what is chosen inside it', async () => {
    const a = await fs.createFolder('projects', 'A');
    const b = await fs.createFolder(a.id, 'B');
    const x = await fs.createFile(b.id, 'x.txt', 'x');
    const y = await fs.createFile('projects', 'y.txt', 'y');
    const at = (id: string) => fs.pathString(id);
    await fs.move([x.id, a.id, y.id], 'downloads');
    expect([a, b, x, y].map((n) => at(n.id))).toEqual([
      '/Downloads/A',
      '/Downloads/A/B',
      '/Downloads/A/B/x.txt',
      '/Downloads/y.txt',
    ]);
    // First the file, then the folder it was in: both come back to where they were, in any order.
    await fs.trash([x.id]);
    await fs.trash([a.id]);
    await fs.restore([x.id, a.id]);
    expect([a, x].map((n) => at(n.id))).toEqual(['/Downloads/A', '/Downloads/A/B/x.txt']);
    await fs.trash([x.id]);
    await fs.trash([a.id]);
    await fs.restore([x.id]);
    expect(at(x.id)).toBe('/Documents/x.txt');
  });
  it('gives different names to things of the same name from different places', async () => {
    const [d, e, to] = [
      await fs.createFolder('projects', 'D'),
      await fs.createFolder('projects', 'E'),
      await fs.createFolder('projects', 'To'),
    ];
    const two = [await fs.createFile(d.id, 's.txt', '1'), await fs.createFile(e.id, 's.txt', '2')];
    const ids = two.map((n) => n.id);
    const copies = await fs.copy(ids, to.id);
    expect(copies.map((n) => n.name)).toEqual(['s.txt', 's 2.txt']);
    expect(await fs.readText(copies[1].id)).toBe('2');
    await fs.move(ids, to.id);
    expect(ids.map((id) => fs.getNode(id)!.name)).toEqual(['s 3.txt', 's 4.txt']);
    await expect(fs.move([to.id, ids[0]], to.id)).rejects.toThrow('into itself');
  });
});
it('puts files of the same name in one archive, and takes them out again', async () => {
  const [d, e, out] = [
    await fs.createFolder('projects', 'Z1'),
    await fs.createFolder('projects', 'Z2'),
    await fs.createFolder('projects', 'Out'),
  ];
  const ids = [
    (await fs.createFile(d.id, 'same.txt', 'one')).id,
    (await fs.createFile(e.id, 'same.txt', 'two')).id,
    e.id,
  ];
  const zip = new Uint8Array(await (await zipNodes(ids)).arrayBuffer());
  expect(await extractZip(zip, out.id)).toBe(3);
  const made = fs.listDir(out.id);
  expect(made.map((n) => n.name).sort()).toEqual(['Z2', 'same 2.txt', 'same.txt']);
  expect(await fs.readText(made.find((n) => n.name === 'same 2.txt')!.id)).toBe('two');
});
