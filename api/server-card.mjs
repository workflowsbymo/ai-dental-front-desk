// The MCP Server Card on Vercel, at /mcp/server-card through the rewrite in vercel.json.

import { serverCard } from '../lib/serverCard.mjs';

export const GET = serverCard;
