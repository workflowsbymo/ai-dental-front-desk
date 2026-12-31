// The clinic's MCP server as one web handler, Request in and Response out, so server.mjs, Vercel and the tests all run
// the same code. It keeps no session: each POST gets its own server and transport.

import { WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js';
import { createRateLimit, tooManyRequests, visitorAddress } from './rateLimit.mjs';
import { createRequestDesk, webhookSender } from './requests.mjs';
import { clinicServer } from './tools.mjs';

const MAX_BODY_BYTES = 16_384;
// A visitor's first question takes about 6 requests and each later one 2 or 3. Mobile networks put many visitors behind
// one address, so reading is generous and sending appointment requests has a limit of its own.
const REQUESTS_PER_MINUTE = 240;
const APPOINTMENTS_PER_10_MINUTES = 20;

const refusal = (status, message, headers = {}) => Response.json(
  { jsonrpc: '2.0', id: null, error: { code: -32000, message } }, { status, headers },
);

// The page calls from the server's own origin. A client that is no browser, such as Claude or an MCP inspector, sends
// no Origin. A page on another site is refused, so it cannot send requests through its visitors' browsers.
function fromAnotherSite(request) {
  const origin = request.headers.get('origin');
  if (!origin || request.headers.get('sec-fetch-site') === 'same-origin') {
    return false;
  }
  return !URL.canParse(origin) || new URL(origin).host !== request.headers.get('host');
}

// The body as text, or null past the limit. It stops reading there, whatever length the request claims.
async function readBody(request) {
  const chunks = [];
  let size = 0;
  for await (const chunk of request.body ?? []) {
    size += chunk.byteLength;
    if (size > MAX_BODY_BYTES) {
      return null;
    }
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString('utf8');
}

export function createMcpHandler({ desk = createRequestDesk(), clockNow } = {}) {
  const take = createRateLimit({ limit: REQUESTS_PER_MINUTE });
  const takeAppointment = createRateLimit({ limit: APPOINTMENTS_PER_10_MINUTES, windowMs: 600_000 });
  return async function handle(request, { address = visitorAddress(request.headers) } = {}) {
    if (request.method !== 'POST') {
      return refusal(405, 'Use POST.', { Allow: 'POST' });
    }
    if (fromAnotherSite(request)) {
      return refusal(403, 'This origin may not call the clinic.');
    }
    const allowed = take(address);
    if (!allowed.ok) {
      return tooManyRequests(allowed.retryAfterSeconds);
    }
    const body = await readBody(request);
    if (body === null) {
      return refusal(413, 'The request is too large.');
    }
    const transport = new WebStandardStreamableHTTPServerTransport({ sessionIdGenerator: undefined });
    await clinicServer({ desk, clockNow, mayRequest: () => takeAppointment(address).ok }).connect(transport);
    return transport.handleRequest(new Request(request.url, { method: 'POST', headers: request.headers, body }));
  };
}

// The handler a deployment runs, with its webhook from the environment.
export const handleMcp = createMcpHandler({
  desk: createRequestDesk({ send: webhookSender(process.env.BOOKING_WEBHOOK_URL) }),
});
