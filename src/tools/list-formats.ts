// ---------------------------------------------------------------------------
// MCP Tool: list_formats
// ---------------------------------------------------------------------------

import { z } from "zod";
import { FORMATS, getOutputFormats } from "../registry/format-registry.js";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";

export function registerListFormats(server: McpServer) {
  server.tool(
    "list_formats",
    "List all supported file formats, optionally filtered by category or by what a given input format can convert to.",
    {
      category: z.enum(["image", "audio", "video", "text", "document"]).optional()
        .describe("Filter by category"),
      input_format: z.string().optional()
        .describe("Show only formats this input can convert to (MIME or extension)"),
    },
    async ({ category, input_format }) => {
      let formats: { key: string; ext: string; label: string; category: string; canInput: boolean; canOutput: boolean }[];

      if (input_format) {
        // Resolve extension to MIME if needed
        let mime = input_format;
        if (!input_format.includes("/")) {
          const ext = input_format.toLowerCase().replace(/^\./, "");
          const found = Object.entries(FORMATS).find(([, f]) => f.ext === ext);
          if (found) mime = found[0];
        }

        formats = getOutputFormats(mime).map(f => ({
          key: f.key,
          ext: f.ext,
          label: f.label,
          category: f.category,
          canInput: f.canInput,
          canOutput: f.canOutput,
        }));
      } else {
        formats = Object.entries(FORMATS).map(([key, f]) => ({
          key,
          ext: f.ext,
          label: f.label,
          category: f.category,
          canInput: f.canInput,
          canOutput: f.canOutput,
        }));

        if (category) {
          formats = formats.filter(f => f.category === category);
        }
      }

      return {
        content: [{ type: "text" as const, text: JSON.stringify(formats, null, 2) }],
      };
    }
  );
}
