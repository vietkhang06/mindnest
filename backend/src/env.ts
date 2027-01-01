import { readFileSync } from 'node:fs';

export function envValue(name: string): string | undefined {
  const filePath = process.env[`${name}_FILE`];
  if (filePath) return readFileSync(filePath, 'utf8').trimEnd();
  return process.env[name];
}
