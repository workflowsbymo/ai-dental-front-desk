// The MCP server on Vercel. server.mjs serves the same handler everywhere else.

import { handleMcp } from '../lib/mcp.mjs';

const handle = (request) => handleMcp(request);

export { handle as GET, handle as POST, handle as DELETE, handle as OPTIONS };
