// ---------------------------------------------------------------------------
// MCP Tool: get_conversion_options
// ---------------------------------------------------------------------------

import { z } from "zod";
import { FORMATS } from "../registry/format-registry.js";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";

export function registerGetOptions(server: McpServer) {
  server.tool(
    "get_conversion_options",
    "Get available options and their defaults for a specific output format.",
    {
      output_format: z.string().describe("Target format MIME type or extension (e.g. 'image/jpeg' or 'jpg')"),
    },
    async ({ output_format }) => {
      // Resolve extension to MIME if needed
      let mime = output_format;
      if (!output_format.includes("/")) {
        const ext = output_format.toLowerCase().replace(/^\./, "");
        const found = Object.entries(FORMATS).find(([, f]) => f.ext === ext);
        if (found) mime = found[0];
      }

      const fmt = FORMATS[mime];
      if (!fmt) {
        return {
          content: [{ type: "text" as const, text: JSON.stringify({
            error: true,
            code: "UNSUPPORTED_FORMAT",
            message: `Unknown format: ${output_format}`,
          }) }],
          isError: true,
        };
      }

      const options = (fmt.options || []).map(opt => ({
        name: opt.name,
        label: opt.label,
        type: opt.type,
        default: opt.default,
        ...(opt.min !== undefined && { min: opt.min }),
        ...(opt.max !== undefined && { max: opt.max }),
        ...(opt.step !== undefined && { step: opt.step }),
        ...(opt.options && { options: opt.options }),
      }));

      return {
        content: [{ type: "text" as const, text: JSON.stringify({
          format: mime,
          label: fmt.label,
          category: fmt.category,
          canOutput: fmt.canOutput,
          options,
        }, null, 2) }],
      };
    }
  );
}
