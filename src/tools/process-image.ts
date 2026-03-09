// ---------------------------------------------------------------------------
// MCP Tool: process_image
// Image processing operations via sharp — resize, compress, effects, etc.
// ---------------------------------------------------------------------------

import { z } from "zod";
import { access, constants } from "node:fs/promises";
import path from "node:path";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { validatePath, checkFileSize } from "../utils/validate.js";

type Sharp = typeof import("sharp");
let _sharp: Sharp | null = null;

async function getSharp(): Promise<Sharp> {
  if (_sharp) return _sharp;
  try {
    _sharp = (await import("sharp")).default as unknown as Sharp;
    return _sharp;
  } catch {
    throw new Error(
      'Image processing requires the "sharp" package. Install it with: npm install sharp'
    );
  }
}

export function registerProcessImage(server: McpServer) {
  server.tool(
    "process_image",
    "Process an image: resize, compress, rotate, flip, blur, sharpen, grayscale, strip EXIF metadata, or change format. Outputs to a new file.",
    {
      input_path: z.string().describe("Absolute path to the source image"),
      output_path: z.string().optional().describe("Output path. If omitted, saves next to input with '_processed' suffix"),
      operations: z.array(z.object({
        type: z.enum([
          "resize", "compress", "rotate", "flip", "flop",
          "blur", "sharpen", "grayscale", "negate",
          "strip_metadata", "format",
        ]).describe("Operation type"),
        width: z.number().optional().describe("Target width in pixels (resize)"),
        height: z.number().optional().describe("Target height in pixels (resize)"),
        fit: z.enum(["cover", "contain", "fill", "inside", "outside"]).optional()
          .describe("How to fit the image into the target dimensions (resize, default: inside). 'inside' preserves aspect ratio so output may be smaller than requested. Use 'fill' to force exact dimensions (stretches), or 'cover' to crop to exact dimensions."),
        quality: z.number().min(1).max(100).optional()
          .describe("Output quality 1-100 (compress/format, default: 80)"),
        angle: z.number().optional().describe("Rotation angle in degrees (rotate)"),
        sigma: z.number().min(0.3).max(100).optional()
          .describe("Blur sigma value (blur, default: 3)"),
        format: z.enum(["jpeg", "png", "webp", "tiff", "avif"]).optional()
          .describe("Output format (format operation)"),
      })).min(1).describe("Array of operations to apply in order"),
    },
    async ({ input_path, output_path, operations }) => {
      try {
        validatePath(input_path);
        if (output_path) validatePath(output_path);
        await access(input_path, constants.R_OK);
        await checkFileSize(input_path, "image");
        const sharp = await getSharp();

        let pipeline = sharp(input_path);
        const inputMeta = await sharp(input_path).metadata();
        let outputFormat: string | undefined;

        for (const op of operations) {
          switch (op.type) {
            case "resize":
              pipeline = pipeline.resize(op.width || undefined, op.height || undefined, {
                fit: (op.fit as any) || "inside",
                withoutEnlargement: true,
              });
              break;

            case "compress":
              // Compress by re-encoding at lower quality
              // Detect current format and re-encode
              if (!outputFormat) {
                outputFormat = inputMeta.format === "png" ? "png" : "webp";
              }
              break;

            case "rotate":
              pipeline = pipeline.rotate(op.angle ?? 0);
              break;

            case "flip":
              pipeline = pipeline.flip();
              break;

            case "flop":
              pipeline = pipeline.flop();
              break;

            case "blur":
              pipeline = pipeline.blur(op.sigma ?? 3);
              break;

            case "sharpen":
              pipeline = pipeline.sharpen(op.sigma ?? 1);
              break;

            case "grayscale":
              pipeline = pipeline.grayscale();
              break;

            case "negate":
              pipeline = pipeline.negate();
              break;

            case "strip_metadata":
              // sharp strips metadata by default; no call needed.
              // Just ensure withMetadata() is NOT called later.
              break;

            case "format":
              outputFormat = op.format;
              break;
          }

          // Apply quality for compress/format operations
          if ((op.type === "compress" || op.type === "format") && op.quality) {
            const q = op.quality;
            const fmt = op.format || outputFormat || inputMeta.format;
            switch (fmt) {
              case "jpeg": pipeline = pipeline.jpeg({ quality: q }); break;
              case "webp": pipeline = pipeline.webp({ quality: q }); break;
              case "avif": pipeline = pipeline.avif({ quality: q }); break;
              case "png": pipeline = pipeline.png({ compressionLevel: Math.round(9 - (q / 100) * 9) }); break;
              case "tiff": pipeline = pipeline.tiff({ quality: q }); break;
            }
          }
        }

        // Apply final format if specified
        if (outputFormat && !operations.some(o => (o.type === "compress" || o.type === "format") && o.quality)) {
          switch (outputFormat) {
            case "jpeg": pipeline = pipeline.jpeg(); break;
            case "png": pipeline = pipeline.png(); break;
            case "webp": pipeline = pipeline.webp({ quality: 80 }); break;
            case "avif": pipeline = pipeline.avif({ quality: 50 }); break;
            case "tiff": pipeline = pipeline.tiff(); break;
          }
        }

        // Determine output path
        const ext = outputFormat ? `.${outputFormat === "jpeg" ? "jpg" : outputFormat}` : path.extname(input_path);
        const resolvedOutput = output_path || buildDefaultOutput(input_path, ext);

        await pipeline.toFile(resolvedOutput);

        // Get output metadata
        const outputMeta = await sharp(resolvedOutput).metadata();
        const { size: outputSize } = await import("node:fs/promises").then(fs => fs.stat(resolvedOutput));
        const { size: inputSize } = await import("node:fs/promises").then(fs => fs.stat(input_path));

        const result = {
          output_path: resolvedOutput,
          input_size: inputSize,
          output_size: outputSize,
          size_reduction: inputSize > 0 ? `${Math.round((1 - outputSize / inputSize) * 100)}%` : "N/A",
          width: outputMeta.width,
          height: outputMeta.height,
          format: outputMeta.format,
          operations_applied: operations.map(o => o.type),
        };

        return {
          content: [{ type: "text" as const, text: JSON.stringify(result, null, 2) }],
        };
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : String(err);
        return {
          content: [{ type: "text" as const, text: JSON.stringify({ error: true, code: "PROCESSING_FAILED", message }) }],
          isError: true,
        };
      }
    }
  );
}

function buildDefaultOutput(inputPath: string, ext: string): string {
  const dir = path.dirname(inputPath);
  const base = path.basename(inputPath, path.extname(inputPath));
  return path.join(dir, `${base}_processed${ext}`);
}
