// ---------------------------------------------------------------------------
// MCP Server — tool registration
// ---------------------------------------------------------------------------

import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { registerConvertFile } from "./tools/convert-file.js";
import { registerListFormats } from "./tools/list-formats.js";
import { registerGetOptions } from "./tools/get-options.js";
import { registerAnalyzeFile } from "./tools/analyze-file.js";
import { registerProcessImage } from "./tools/process-image.js";
import { registerMergeFiles } from "./tools/merge-files.js";
import { registerGenerateFile } from "./tools/generate-file.js";

export function registerTools(server: McpServer): void {
  registerConvertFile(server);
  registerListFormats(server);
  registerGetOptions(server);
  registerAnalyzeFile(server);
  registerProcessImage(server);
  registerMergeFiles(server);
  registerGenerateFile(server);
}
