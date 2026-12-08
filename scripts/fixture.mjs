// Serves fixture/index.html for every path, so URLs like /apps/foo?x=1 work.
// Open it through *.localhost hosts, which Firefox resolves to loopback:
//   http://argocd.dev.shop.localhost:5555/apps/foo?x=1
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';

const port = Number(process.env.PORT ?? 5555);
const page = new URL('../fixture/index.html', import.meta.url);

createServer(async (req, res) => {
  if (req.url === '/favicon.ico') {
    res.writeHead(204).end();
    return;
  }
  res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
  res.end(await readFile(page));
}).listen(port, () => {
  console.log(`Fixture: http://argocd.dev.shop.localhost:${port}/apps/foo?x=1`);
});
