// The MCP Server Card, which tells an app that opens the site, such as the TensorPass app, where the clinic's tools are.

export const SERVER_CARD_TYPE = 'application/mcp-server-card+json; charset=utf-8';

export function serverCard(request) {
  const proto = request.headers.get('x-forwarded-proto')?.split(',')[0].trim() === 'https' ? 'https:' : new URL(request.url).protocol;
  const { host } = new URL(request.url);
  return new Response(`${JSON.stringify({
    $schema: 'https://static.modelcontextprotocol.io/schemas/v1/server-card.schema.json',
    name: 'dental-front-desk',
    title: 'Dental front desk',
    version: '1.0.0',
    description: 'Services, prices, opening hours, open times and appointment requests of a demo dental clinic.',
    remotes: [{ type: 'streamable-http', url: `${proto}//${host}/api/mcp` }],
  }, null, 2)}\n`, { headers: { 'content-type': SERVER_CARD_TYPE } });
}
