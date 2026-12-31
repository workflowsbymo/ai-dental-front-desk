// Serves the page, the MCP server at /api/mcp and its discovery files. It runs on your computer, on StackBlitz and on
// any Node host.

import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { handleMcp } from './lib/mcp.mjs';
import { serverCard } from './lib/serverCard.mjs';

const PORT = Number(process.env.PORT) || 7107;
const TRUST_PROXY = process.env.TRUST_PROXY === '1';

// Only these files are public, so no path in a request can reach another one.
const FILES = {
  '/': ['index.html', 'text/html; charset=utf-8'],
  '/styles.css': ['styles.css', 'text/css; charset=utf-8'],
  '/app.js': ['app.js', 'text/javascript; charset=utf-8'],
  '/clinic-data.js': ['clinic-data.js', 'text/javascript; charset=utf-8'],
  '/chat-policy.js': ['chat-policy.js', 'text/javascript; charset=utf-8'],
  '/site-config.js': ['site-config.js', 'text/javascript; charset=utf-8'],
  '/.well-known/ai-catalog.json': ['.well-known/ai-catalog.json', 'application/ai-catalog+json; charset=utf-8'],
};

function toWebRequest(request) {
  const hasBody = !['GET', 'HEAD'].includes(request.method);
  return new Request(new URL(request.url, `http://${request.headers.host ?? `localhost:${PORT}`}`), {
    method: request.method,
    headers: Object.entries(request.headers).map(([name, value]) => [name, String(value)]),
    ...(hasBody ? { body: Readable.toWeb(request), duplex: 'half' } : {}),
  });
}

async function answer(request) {
  const { pathname } = new URL(request.url, 'http://localhost');
  if (pathname === '/api/mcp') {
    return handleMcp(toWebRequest(request), TRUST_PROXY ? {} : { address: request.socket.remoteAddress ?? 'unknown' });
  }
  if (pathname === '/mcp/server-card') {
    return serverCard(toWebRequest(request));
  }
  const file = Object.hasOwn(FILES, pathname) ? FILES[pathname] : null;
  if (!file) {
    return new Response('Not found', { status: 404 });
  }
  return new Response(await readFile(new URL(`./public/${file[0]}`, import.meta.url)), { headers: { 'content-type': file[1] } });
}

createServer(async (request, response) => {
  try {
    const result = await answer(request);
    response.writeHead(result.status, Object.fromEntries(result.headers));
    if (result.body && request.method !== 'HEAD') {
      await pipeline(Readable.fromWeb(result.body), response);
    } else {
      response.end();
    }
  } catch (error) {
    // A visitor who closes the page mid-answer ends the stream early, which is not a fault.
    if (error?.code !== 'ERR_STREAM_PREMATURE_CLOSE') {
      console.error(error);
    }
    if (!response.headersSent) {
      response.writeHead(500);
    }
    response.end();
  }
}).listen(PORT, () => console.log(`Dental front desk on http://localhost:${PORT}`));
