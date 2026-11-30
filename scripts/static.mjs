import { readFile } from 'node:fs/promises';

const mediaTypes = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.webp': 'image/webp',
};

export function staticHandler(root, transformIndex) {
  return async (request, response) => {
    if (!['GET', 'HEAD'].includes(request.method)) {
      response.writeHead(405, { Allow: 'GET, HEAD' }).end();
      return;
    }
    const pathname = new URL(request.url, 'http://localhost').pathname;
    const assetRequest = pathname.startsWith('/assets/');
    const assetPath = /^\/assets\/[a-z0-9-]+\.(js|css|webp)$/i.test(pathname);
    if ((assetRequest && !assetPath) || (!assetRequest && pathname.includes('.'))) {
      response.writeHead(404).end();
      return;
    }
    const file = assetRequest ? pathname.slice(1) : 'index.html';
    try {
      const content = await readFile(new URL(file, root));
      const body = file === 'index.html' && transformIndex ? transformIndex(content.toString('utf8')) : content;
      const extension = file.slice(file.lastIndexOf('.'));
      response.writeHead(200, {
        'Content-Type': mediaTypes[extension],
        'X-Content-Type-Options': 'nosniff',
        'Cache-Control': 'no-cache',
      });
      response.end(request.method === 'HEAD' ? undefined : body);
    } catch (error) {
      response.writeHead(error.code === 'ENOENT' ? 404 : 500).end();
    }
  };
}
