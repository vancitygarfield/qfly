import { cp, mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { basename } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { sdk, supabaseConfig, withSupabase } from './supabase-config.mjs';
import { publicFiles } from './static.mjs';
import { heroPhotoSizes, heroPhotoSources } from '../web/assets/hero-photo.js';

const source = new URL('../web/', import.meta.url);
const assets = new URL('assets/', source);
const files = (await readdir(assets)).sort();
const config = supabaseConfig();
const separateScripts = new Set(['jsqr.js', 'model-viewer-v4-4-0.js']);
for (const file of [...files.map(name => 'assets/' + name), ...publicFiles]) {
  if (file.endsWith('.js')) {
    execFileSync(process.execPath, ['--check', fileURLToPath(new URL(file, source))], { stdio: 'inherit' });
  }
}

const bundle = await build({
  entryPoints: [fileURLToPath(new URL('app.js', assets))],
  outdir: fileURLToPath(assets),
  bundle: true,
  format: 'esm',
  platform: 'browser',
  target: 'es2022',
  splitting: true,
  external: ['./jsqr.js'],
  minify: true,
  legalComments: 'inline',
  write: false,
});
const contents = await Promise.all(files.filter(name => !name.endsWith('.js') || separateScripts.has(name)).map(async name => {
  const content = await readFile(new URL(name, assets));
  return { name, content: /\.(?:js|css)$/.test(name) ? content.toString('utf8').replaceAll('\r\n', '\n') : content };
}));
for (const file of bundle.outputFiles) contents.push({ name: basename(file.path), content: file.contents });
contents.sort((a, b) => a.name < b.name ? -1 : a.name > b.name ? 1 : 0);
if (config) contents.push({ name: 'supabase-sdk.js', content: await readFile(sdk) });

async function writeAssets(destination) {
  await mkdir(destination, { recursive: true });
  await Promise.all(contents.map(({ name, content }) => writeFile(new URL(name, destination), content)));
}
async function writePublicFiles(destination) {
  await Promise.all(publicFiles.map(name => cp(new URL(name, source), new URL(name, destination))));
}

function preloadHomePhoto(index, assetPath, hashRoutes) {
  const isHome = hashRoutes ? `!location.hash || location.hash === '#/'` : `location.pathname === '/'`;
  return index.replace('<!-- home-photo-preload -->', `<script>
      if (${isHome}) {
        const photo = document.createElement('link');
        if ('imageSrcset' in photo) {
          photo.rel = 'preload';
          photo.as = 'image';
          photo.imageSrcset = ${JSON.stringify(heroPhotoSources(assetPath))};
          photo.imageSizes = ${JSON.stringify(heroPhotoSizes)};
          photo.fetchPriority = 'high';
          document.head.append(photo);
        }
      }
    </script>`);
}

const html = withSupabase(await readFile(new URL('index.html', source), 'utf8'), config);

if (process.argv.includes('--pages')) {
  const destination = new URL('../docs/', import.meta.url);
  const hash = createHash('sha256');
  for (const { name, content } of contents) hash.update(name).update('\0').update(content).update('\0');
  const assetDir = `assets-${hash.digest('hex').slice(0, 12)}`;
  await writeAssets(new URL(`${assetDir}/`, destination));
  await writePublicFiles(destination);
  await writeFile(new URL('.nojekyll', destination), '');
  let index = html
    .replace('    <meta name="velostation-mode"', '    <meta name="velostation-routing" content="hash">\n    <meta name="velostation-mode"')
    .replaceAll('="/assets/', `="./${assetDir}/`);
  for (const name of publicFiles) index = index.replaceAll(`href="/${name}"`, `href="./${name}"`);
  index = preloadHomePhoto(index, `./${assetDir}/`, true);
  await writeFile(new URL('index.html', destination), index.replaceAll('\r\n', '\n'));
  console.log(`GitHub Pages build ready in docs/ (${assetDir})`);
} else {
  const destination = new URL('../dist/', import.meta.url);
  await writeAssets(new URL('assets/', destination));
  await writePublicFiles(destination);
  await writeFile(new URL('index.html', destination), preloadHomePhoto(html, '/assets/', false));
  console.log('Frontend ready in dist/');
}
