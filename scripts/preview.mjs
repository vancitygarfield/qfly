import { createServer } from 'node:http';
import { staticHandler } from './static.mjs';

const root = new URL(process.argv[2] === 'dist' ? '../dist/' : '../web/', import.meta.url);
const port = Number(process.env.PORT ?? 3000);
const host = process.env.HOST ?? '127.0.0.1';
const server = createServer(staticHandler(root));
server.listen(port, host, () => {
  console.log(`QFly frontend ready on http://${host}:${server.address().port}`);
});
