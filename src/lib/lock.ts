/**
 * Password protection for one file: AES-256-GCM, with the key derived by PBKDF2-SHA-256.
 * Layout: magic (8 bytes), rounds (4, big endian), salt (16), iv (12), encrypted data with its tag.
 */
const MAGIC = new TextEncoder().encode('BOSLOCK1');
const ROUNDS = 600_000;
const HEAD = 40;

export class WrongPassword extends Error {
  constructor() {
    super('The password is not right, or the file is damaged.');
  }
}
async function keyFrom(password: string, salt: Uint8Array<ArrayBuffer>, rounds: number, use: KeyUsage) {
  // The same letters can be typed as different characters on two devices: é, or e and an accent.
  const raw = new TextEncoder().encode(password.normalize('NFKC'));
  const base = await crypto.subtle.importKey('raw', raw, 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', salt, iterations: rounds },
    base,
    { name: 'AES-GCM', length: 256 },
    false,
    [use],
  );
}
export async function isLocked(file: Blob): Promise<boolean> {
  const b = new Uint8Array(await file.slice(0, MAGIC.length).arrayBuffer());
  return b.length === MAGIC.length && MAGIC.every((v, i) => b[i] === v);
}
export async function lockFile(file: Blob, password: string): Promise<Blob> {
  if (!password) throw new Error('Choose a password first.');
  const head = new Uint8Array(HEAD);
  head.set(MAGIC);
  new DataView(head.buffer).setUint32(8, ROUNDS);
  crypto.getRandomValues(head.subarray(12));
  const key = await keyFrom(password, head.slice(12, 28), ROUNDS, 'encrypt');
  // The header is authenticated too, so it cannot be altered unnoticed.
  const data = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv: head.slice(28), additionalData: head },
    key,
    await file.arrayBuffer(),
  );
  return new Blob([head, data], { type: 'application/octet-stream' });
}
export async function unlockFile(file: Blob, password: string): Promise<Blob> {
  const all = await file.arrayBuffer();
  if (all.byteLength < HEAD + 16) throw new WrongPassword();
  const head = new Uint8Array(all.slice(0, HEAD));
  const rounds = new DataView(head.buffer).getUint32(8);
  // A crafted file must not be able to freeze the browser.
  if (rounds < 1 || rounds > 10_000_000) throw new WrongPassword();
  const key = await keyFrom(password, head.slice(12, 28), rounds, 'decrypt');
  try {
    const data = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: head.slice(28), additionalData: head },
      key,
      all.slice(HEAD),
    );
    return new Blob([data], { type: 'application/zip' });
  } catch {
    throw new WrongPassword();
  }
}
