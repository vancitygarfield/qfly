import { cp, mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { sdk, supabaseConfig, withSupabase } from './supabase-config.mjs';

const source = new URL('../web/', import.meta.url);
const assets = new URL('assets/', source);
const files = (await readdir(assets)).sort();
const config = supabaseConfig();

for (const file of files) {
  if (file.endsWith('.js')) {
    execFileSync(process.execPath, ['--check', fileURLToPath(new URL(file, assets))], { stdio: 'inherit' });
  }
}

if (process.argv.includes('--pages')) {
  const destination = new URL('../docs/', import.meta.url);
  const contents = await Promise.all(files.map(async (name) => {
    const content = await readFile(new URL(name, assets));
    if (/\.(?:js|css)$/.test(name)) {
      return { name, content: content.toString('utf8').replaceAll('\r\n', '\n') };
    }
    return { name, content };
  }));
  if (config) contents.push({ name: 'supabase-sdk.js', content: await readFile(sdk) });
  const hash = createHash('sha256');
  for (const { name, content } of contents) hash.update(name).update('\0').update(content).update('\0');
  const assetDir = `assets-${hash.digest('hex').slice(0, 12)}`;
  const pagesAssets = new URL(`${assetDir}/`, destination);
  await mkdir(pagesAssets, { recursive: true });
  await Promise.all(contents.map(({ name, content }) => writeFile(new URL(name, pagesAssets), content)));
  await writeFile(new URL('.nojekyll', destination), '');
  const index = withSupabase(await readFile(new URL('index.html', source), 'utf8'), config)
    .replace('    <meta name="velostation-mode"', '    <meta name="velostation-routing" content="hash">\n    <meta name="velostation-mode"')
    .replaceAll('="/assets/', `="./${assetDir}/`);
  await writeFile(new URL('index.html', destination), index.replaceAll('\r\n', '\n'));
  console.log(`GitHub Pages build ready in docs/ (${assetDir})`);
} else {
  const destination = new URL('../dist/', import.meta.url);
  await mkdir(destination, { recursive: true });
  await cp(source, destination, { recursive: true });
  if (config) {
    const index = new URL('index.html', destination);
    await writeFile(index, withSupabase(await readFile(index, 'utf8'), config));
    await cp(sdk, new URL('assets/supabase-sdk.js', destination));
  }
  console.log('Frontend ready in dist/');
}
