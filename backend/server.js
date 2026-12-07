import { createServer } from 'node:http';
import worker from './worker.js';
import { openDatabase } from './sqlite.js';
const DB = openDatabase(process.env.DATABASE_PATH || 'shelfforce.sqlite');
const port = Number(process.env.PORT || 3000);
const host = '127.0.0.1'; // Demo should not be exposed on a public interface.
createServer(async (req, res) => {
  try {
    const chunks = []; let size = 0;
    for await (const chunk of req) {
      size += chunk.length;
      if (size > 1024 * 1024) { res.writeHead(413); res.end('Payload too large'); return; }
      chunks.push(chunk);
    }
    const method = req.method || 'GET';
    const request = new Request('http://' + host + ':' + port + req.url, {
      method, headers: req.headers,
      ...(['GET','HEAD'].includes(method) ? {} : {body: Buffer.concat(chunks)})
    });
    const response = await worker.fetch(request, {DB});
    res.writeHead(response.status, Object.fromEntries(response.headers));
    res.end(Buffer.from(await response.arrayBuffer()));
  } catch { res.writeHead(500); res.end('Unexpected server error'); }
}).listen(port, host, () => console.log('ShelfForce demo: http://' + host + ':' + port));
