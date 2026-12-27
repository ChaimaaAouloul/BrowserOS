import { describe, expect, it } from 'vitest';
import { isLocked, lockFile, unlockFile, WrongPassword } from '@/lib/lock';

const text = 'My diary, été 2026';
const bytes = async (b: Blob) => new Uint8Array(await b.arrayBuffer());

describe('password protection', () => {
  it('gives the same file back with the right password', async () => {
    const l = await lockFile(new Blob([text]), 'café et thé');
    expect(await isLocked(l)).toBe(true);
    expect(new TextDecoder().decode(await bytes(l))).not.toContain('diary');
    // Same password typed with a separate accent.
    expect(await (await unlockFile(l, 'cafe\u0301 et the\u0301')).text()).toBe(text);
  });
  it('refuses a wrong password and an altered file', async () => {
    const l = await lockFile(new Blob([text]), 'right');
    await expect(unlockFile(l, 'wrong')).rejects.toThrow(WrongPassword);
    for (const at of [20, 45]) {
      const b = await bytes(l);
      b[at] ^= 1;
      await expect(unlockFile(new Blob([b]), 'right')).rejects.toThrow(WrongPassword);
    }
    await expect(unlockFile(l.slice(0, 30), 'right')).rejects.toThrow(WrongPassword);
  });
  it('never makes the same file twice, and recognises other files', async () => {
    const f = new Blob([text]);
    const [a, b] = await Promise.all([lockFile(f, 'x'), lockFile(f, 'x')]);
    expect(await bytes(a)).not.toEqual(await bytes(b));
    expect(await isLocked(f)).toBe(false);
    expect(await isLocked(new Blob([]))).toBe(false);
    await expect(lockFile(f, '')).rejects.toThrow();
  });
});
