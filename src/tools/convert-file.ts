// ---------------------------------------------------------------------------
// MCP Tool: convert_file
// ---------------------------------------------------------------------------

import { z } from "zod";
import { access, constants } from "node:fs/promises";
import { convertFile } from "../engines/index.js";
import { detectFormat, resolveFormat } from "../utils/mime.js";
import { FORMATS, CONVERSION_MAP, canConvert, getCategory } from "../registry/format-registry.js";
import { validatePath, checkFileSize } from "../utils/validate.js";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";

export function registerConvertFile(server: McpServer) {
  server.tool(
    "convert_file",
    "Convert a file from one format to another. Supports images, audio, video, documents, and structured data. All processing happens locally.",
    {
      input_path: z.string().describe("Absolute path to the source file"),
      output_format: z.string().describe("Target format as extension (e.g. 'png', 'mp3', 'mp4') or MIME type (e.g. 'image/png'). For Opus audio use 'opus' or 'audio/opus' (not 'ogg'). Same-format conversion is allowed for re-encoding."),
      output_path: z.string().optional().describe("Output file path. If omitted, writes next to input with new extension"),
      options: z.record(z.union([z.string(), z.number(), z.boolean()])).optional()
        .describe("Format-specific options (e.g. { quality: 80 } for JPEG, { bitrate: '320' } for MP3)"),
    },
    async ({ input_path, output_format, output_path, options }) => {
      try {
        // Validate paths
        validatePath(input_path);
        if (output_path) validatePath(output_path);

        // Validate input file exists
        await access(input_path, constants.R_OK);

        // Detect input format and check size
        const inputFormat = detectFormat(input_path);
        await checkFileSize(input_path, getCategory(inputFormat) || undefined);
        if (inputFormat === "application/octet-stream") {
          return {
            content: [{ type: "text" as const, text: JSON.stringify({
              error: true,
              code: "UNSUPPORTED_FORMAT",
              message: `Could not detect format for: ${input_path}`,
              suggestion: "Ensure the file has a recognized extension",
            }) }],
            isError: true,
          };
        }

        // Resolve output format
        const outputFormat = resolveFormat(output_format);
        if (!FORMATS[outputFormat]) {
          return {
            content: [{ type: "text" as const, text: JSON.stringify({
              error: true,
              code: "UNSUPPORTED_FORMAT",
              message: `Unknown output format: ${output_format}`,
              suggestion: "Use the list_formats tool to see available formats",
            }) }],
            isError: true,
          };
        }

        // Check conversion path exists
        if (!canConvert(inputFormat, outputFormat)) {
          return {
            content: [{ type: "text" as const, text: JSON.stringify({
              error: true,
              code: "UNSUPPORTED_CONVERSION",
              message: `Cannot convert ${inputFormat} to ${outputFormat}`,
              suggestion: `Use list_formats with input_format="${inputFormat}" to see valid targets`,
            }) }],
            isError: true,
          };
        }

        const result = await convertFile(
          input_path,
          inputFormat,
          outputFormat,
          output_path,
          options || {}
        );

        return {
          content: [{ type: "text" as const, text: JSON.stringify(result) }],
        };
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : String(err);
        return {
          content: [{ type: "text" as const, text: JSON.stringify({
            error: true,
            code: "CONVERSION_FAILED",
            message,
          }) }],
          isError: true,
        };
      }
    }
  );
}
