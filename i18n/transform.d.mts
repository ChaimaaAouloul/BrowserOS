import type { Plugin } from 'vite';
export function transform(
  code: string,
  id: string,
): { code: string | null; map?: unknown; keys: Set<string> } | null;
export const i18n: () => Plugin;
