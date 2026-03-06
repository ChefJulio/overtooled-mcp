// ---------------------------------------------------------------------------
// MCP Server — tool registration
// ---------------------------------------------------------------------------

import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { registerConvertFile } from "./tools/convert-file.js";
import { registerListFormats } from "./tools/list-formats.js";
import { registerGetOptions } from "./tools/get-options.js";

export function registerTools(server: McpServer): void {
  registerConvertFile(server);
  registerListFormats(server);
  registerGetOptions(server);
}
