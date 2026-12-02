import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { staticHandler } from './static.mjs';
import { sdk, supabaseConfig, withSupabase } from './supabase-config.mjs';

const built = process.argv[2] === 'dist';
const root = new URL(built ? '../dist/' : '../web/', import.meta.url);
const config = built ? null : supabaseConfig();
const sdkContent = config ? await readFile(sdk) : null;
const port = Number(process.env.PORT ?? 3000);
const host = process.env.HOST ?? '127.0.0.1';
const serve = staticHandler(root, (html) => withSupabase(html, config));
const server = createServer((request, response) => {
  if (sdkContent && ['GET', 'HEAD'].includes(request.method) && request.url === '/assets/supabase-sdk.js') {
    response.writeHead(200, { 'Content-Type': 'text/javascript; charset=utf-8', 'X-Content-Type-Options': 'nosniff' });
    return response.end(request.method === 'HEAD' ? undefined : sdkContent);
  }
  return serve(request, response);
});
server.listen(port, host, () => {
  console.log(`Velostation frontend ready on http://${host}:${server.address().port}`);
});
