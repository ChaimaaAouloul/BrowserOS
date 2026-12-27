// i18n: all
import { strFromU8, strToU8, unzip, zip, type Zippable } from 'fflate';
import { allAppData, flush, forgetAppData } from './appdata';
import * as db from './db';
import { FOLDERS, ROOT, TRASH, useFs, type FsNode } from './fs';
import { sanitizeSettings, settings } from './settings';

/** One ZIP holding manifest.json plus one entry per file under data/. */
export async function createBackup(): Promise<Blob> {
  await flush();
  const nodes = Object.values(useFs.getState().nodes);
  const files: Zippable = {
    'manifest.json': strToU8(
      JSON.stringify({
        format: 'browseros-backup',
        version: 1,
        created: new Date().toISOString(),
        settings: settings(),
        appData: allAppData(),
        nodes,
      }),
    ),
  };
  for (const n of nodes) {
    if (n.kind !== 'file') continue;
    const b = await db.get<Blob>('blobs', n.id);
    // Level 0: most media is already compressed.
    if (b) files[`data/${n.id}`] = [new Uint8Array(await b.arrayBuffer()), { level: 0 }];
  }
  const out = await new Promise<Uint8Array>((ok, no) =>
    zip(files, { level: 6 }, (e, d) => (e ? no(e) : ok(d))),
  );
  return new Blob([out as BlobPart], { type: 'application/zip' });
}

export interface BackupInfo {
  created: string;
  files: number;
  bytes: number;
  raw: {
    nodes: FsNode[];
    appData: Record<string, unknown>;
    settings: unknown;
    data: Record<string, Uint8Array>;
  };
}

const ID = /^[a-z0-9-]{1,40}$/i;
const num = (v: unknown) => typeof v === 'number' && Number.isFinite(v);

/** Read and fully validate a backup before anything is replaced. */
export async function readBackup(file: Blob): Promise<BackupInfo> {
  const bad = (why: string) => new Error(`This backup cannot be used: ${why}.`);
  const data = await new Promise<Record<string, Uint8Array>>((ok, no) => {
    void file
      .arrayBuffer()
      .then(
        (b) => unzip(new Uint8Array(b), (e, d) => (e ? no(bad('it is not a BrowserOS backup file')) : ok(d))),
        no,
      );
  });
  if (!data['manifest.json']) throw bad('it is not a BrowserOS backup file');
  let m: Record<string, unknown>;
  try {
    m = JSON.parse(strFromU8(data['manifest.json']));
  } catch {
    throw bad('its contents are damaged');
  }
  if (m.format !== 'browseros-backup') throw bad('it is not a BrowserOS backup file');
  if (m.version !== 1) throw bad('it was made by a newer version of BrowserOS');
  if (!Array.isArray(m.nodes)) throw bad('its file list is missing');
  const nodes = new Map<string, FsNode>();
  for (const n of m.nodes as FsNode[]) {
    if (
      !n ||
      !ID.test(n.id) ||
      typeof n.name !== 'string' ||
      !n.name ||
      /[/\\]/.test(n.name) ||
      !['dir', 'file'].includes(n.kind) ||
      !num(n.size) ||
      !num(n.created) ||
      !num(n.modified) ||
      (n.parentId !== null && !ID.test(n.parentId))
    )
      throw bad('its file list is damaged');
    nodes.set(n.id, {
      id: n.id,
      parentId: n.parentId,
      name: n.name.slice(0, 200),
      kind: n.kind,
      mime: String(n.mime ?? '').slice(0, 100),
      size: n.size,
      created: n.created,
      modified: n.modified,
      ...(n.trashedFrom && ID.test(n.trashedFrom) ? { trashedFrom: n.trashedFrom } : {}),
    });
  }
  for (const id of [ROOT, TRASH, ...Object.keys(FOLDERS)])
    if (nodes.get(id)?.kind !== 'dir') throw bad('built-in folders are missing');
  for (const n of nodes.values()) {
    // Every item must reach a top folder: no orphans and no loops.
    const seen = new Set<string>();
    let c: FsNode | undefined = n;
    while (c?.parentId) {
      if (seen.has(c.id)) throw bad('its folders form a loop');
      seen.add(c.id);
      c = nodes.get(c.parentId);
      if (c?.kind !== 'dir') throw bad('some folders are missing');
    }
    if (n.kind === 'file' && !data[`data/${n.id}`]) throw bad(`the contents of “${n.name}” are missing`);
  }
  const appData =
    m.appData && typeof m.appData === 'object' && !Array.isArray(m.appData)
      ? (m.appData as Record<string, unknown>)
      : {};
  return {
    created: String(m.created),
    files: [...nodes.values()].filter((n) => n.kind === 'file').length,
    bytes: file.size,
    raw: { nodes: [...nodes.values()], appData, settings: m.settings, data },
  };
}

/** Replace everything in a single transaction: if it fails, the current data is untouched. */
export async function restoreBackup({ raw }: BackupInfo): Promise<void> {
  const ops: db.Op[] = [
    { store: 'nodes', clear: true },
    { store: 'blobs', clear: true },
    { store: 'appdata', clear: true },
  ];
  for (const n of raw.nodes) {
    ops.push({ store: 'nodes', put: [n.id, n] });
    if (n.kind === 'file')
      ops.push({
        store: 'blobs',
        put: [n.id, new Blob([raw.data[`data/${n.id}`] as BlobPart], { type: n.mime })],
      });
  }
  for (const [k, v] of Object.entries(raw.appData))
    if (!k.startsWith('@')) ops.push({ store: 'appdata', put: [k, v] });
  await db.write(ops);
  forgetAppData();
  localStorage.removeItem('browseros.session');
  localStorage.setItem(
    'browseros.settings',
    JSON.stringify({ ...sanitizeSettings(raw.settings), onboarded: true }),
  );
}

export async function eraseEverything(): Promise<void> {
  await db.write([
    { store: 'nodes', clear: true },
    { store: 'blobs', clear: true },
    { store: 'appdata', clear: true },
  ]);
  forgetAppData();
  localStorage.removeItem('browseros.session');
  localStorage.removeItem('browseros.settings');
}
