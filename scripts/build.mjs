import { cp, mkdir, readdir } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const source = new URL('../web/', import.meta.url);
const destination = new URL('../dist/', import.meta.url);

for (const file of await readdir(new URL('assets/', source), { recursive: true })) {
  if (file.endsWith('.js')) {
    execFileSync(process.execPath, ['--check', fileURLToPath(new URL(`assets/${file}`, source))], { stdio: 'inherit' });
  }
}

await mkdir(destination, { recursive: true });
await cp(source, destination, { recursive: true });
console.log('Frontend ready in dist/');
