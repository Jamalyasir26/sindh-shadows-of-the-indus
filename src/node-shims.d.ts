// Minimal Node typings for vite.config.ts only (avoids @types/node dependency).
declare module 'node:fs' {
  export function readFileSync(path: string, encoding: string): string;
  export function writeFileSync(path: string, data: string): void;
  export function readdirSync(path: string): string[];
}
declare module 'node:crypto' {
  export function createHash(algorithm: string): { update(data: string): { digest(encoding: string): string } };
}
declare const Buffer: { from(data: string, encoding: string): Uint8Array };
