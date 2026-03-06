// ---------------------------------------------------------------------------
// MCP Tool: merge_files
// Combine multiple files into one — PDFs, images-to-PDF, text concatenation
// ---------------------------------------------------------------------------

import { z } from "zod";
import { readFile, writeFile, access, constants, stat } from "node:fs/promises";
import path from "node:path";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { detectFormat } from "../utils/mime.js";
import { getCategory } from "../registry/format-registry.js";
import { validatePath, validatePaths, checkFileSize } from "../utils/validate.js";

export function registerMergeFiles(server: McpServer) {
  server.tool(
    "merge_files",
    "Merge multiple files into one. Supports: combining PDFs, images into a PDF, text/data file concatenation, and CSV merging.",
    {
      input_paths: z.array(z.string()).min(2).describe("Array of absolute file paths to merge (minimum 2)"),
      output_path: z.string().describe("Absolute path for the merged output file"),
      mode: z.enum(["auto", "pdf_merge", "images_to_pdf", "concatenate", "csv_merge"])
        .optional()
        .describe("Merge mode. 'auto' detects from input types (default: auto)"),
      options: z.object({
        separator: z.string().optional().describe("Separator between concatenated files (default: newline)"),
        page_size: z.enum(["a4", "letter", "legal"]).optional().describe("Page size for PDF output (default: a4)"),
        landscape: z.boolean().optional().describe("Landscape orientation for PDF (default: false)"),
      }).optional(),
    },
    async ({ input_paths, output_path, mode, options }) => {
      try {
        // Validate paths
        validatePaths(input_paths);
        validatePath(output_path);

        // Validate all input files exist and check sizes
        for (const p of input_paths) {
          await access(p, constants.R_OK);
          await checkFileSize(p);
        }

        // Detect mode if auto
        const resolvedMode = mode === "auto" || !mode ? detectMode(input_paths) : mode;

        let result: Record<string, unknown>;

        switch (resolvedMode) {
          case "pdf_merge":
            result = await mergePDFs(input_paths, output_path);
            break;
          case "images_to_pdf":
            result = await imagesToPDF(input_paths, output_path, options);
            break;
          case "csv_merge":
            result = await mergeCSVs(input_paths, output_path);
            break;
          case "concatenate":
          default:
            result = await concatenateFiles(input_paths, output_path, options?.separator);
            break;
        }

        return {
          content: [{ type: "text" as const, text: JSON.stringify(result, null, 2) }],
        };
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : String(err);
        return {
          content: [{ type: "text" as const, text: JSON.stringify({ error: true, code: "MERGE_FAILED", message }) }],
          isError: true,
        };
      }
    }
  );
}

function detectMode(paths: string[]): string {
  const formats = paths.map(p => detectFormat(p));
  const categories = formats.map(f => getCategory(f));

  if (formats.every(f => f === "application/pdf")) return "pdf_merge";
  if (categories.every(c => c === "image")) return "images_to_pdf";
  if (formats.every(f => f === "text/csv")) return "csv_merge";
  return "concatenate";
}

async function mergePDFs(
  inputPaths: string[],
  outputPath: string,
): Promise<Record<string, unknown>> {
  const { PDFDocument } = await import("pdf-lib");

  const merged = await PDFDocument.create();

  let totalPages = 0;
  for (const p of inputPaths) {
    const pdfBytes = await readFile(p);
    const doc = await PDFDocument.load(pdfBytes);
    const pages = await merged.copyPages(doc, doc.getPageIndices());
    for (const page of pages) {
      merged.addPage(page);
      totalPages++;
    }
  }

  const mergedBytes = await merged.save();
  await writeFile(outputPath, mergedBytes);

  const outputStat = await stat(outputPath);

  return {
    output_path: outputPath,
    mode: "pdf_merge",
    input_count: inputPaths.length,
    total_pages: totalPages,
    output_size: outputStat.size,
  };
}

async function imagesToPDF(
  inputPaths: string[],
  outputPath: string,
  options?: { page_size?: string; landscape?: boolean },
): Promise<Record<string, unknown>> {
  const PDFDocument = (await import("pdfkit")).default;

  const pageSizes: Record<string, [number, number]> = {
    a4: [595.28, 841.89],
    letter: [612, 792],
    legal: [612, 1008],
  };

  const size = pageSizes[options?.page_size || "a4"] || pageSizes.a4;
  const [pageW, pageH] = options?.landscape ? [size[1], size[0]] : size;

  return new Promise(async (resolve, reject) => {
    try {
      const doc = new PDFDocument({
        autoFirstPage: false,
        size: [pageW, pageH],
      });

      const chunks: Buffer[] = [];
      doc.on("data", (chunk: Buffer) => chunks.push(chunk));
      doc.on("end", async () => {
        const pdfBuf = Buffer.concat(chunks);
        await writeFile(outputPath, pdfBuf);
        const outputStat = await stat(outputPath);
        resolve({
          output_path: outputPath,
          mode: "images_to_pdf",
          input_count: inputPaths.length,
          total_pages: inputPaths.length,
          output_size: outputStat.size,
          page_size: options?.page_size || "a4",
        });
      });
      doc.on("error", reject);

      for (const imgPath of inputPaths) {
        const imgBuf = await readFile(imgPath);
        doc.addPage({ size: [pageW, pageH] });

        // Fit image within page with margins
        const margin = 36; // 0.5 inch
        const maxW = pageW - margin * 2;
        const maxH = pageH - margin * 2;

        // Get image dimensions from sharp if available, otherwise let PDFKit handle it
        let imgW = maxW;
        let imgH = maxH;
        try {
          const sharp = (await import("sharp")).default;
          const meta = await (sharp as any)(imgPath).metadata();
          if (meta.width && meta.height) {
            const scale = Math.min(maxW / meta.width, maxH / meta.height, 1);
            imgW = meta.width * scale;
            imgH = meta.height * scale;
          }
        } catch {
          // Without sharp, use fit option
        }

        const x = margin + (maxW - imgW) / 2;
        const y = margin + (maxH - imgH) / 2;

        doc.image(imgBuf, x, y, { width: imgW, height: imgH });
      }

      doc.end();
    } catch (e) {
      reject(e);
    }
  });
}

async function mergeCSVs(
  inputPaths: string[],
  outputPath: string,
): Promise<Record<string, unknown>> {
  let headerWritten = false;
  let header = "";
  const lines: string[] = [];
  let totalRecords = 0;

  for (const p of inputPaths) {
    const content = (await readFile(p, "utf-8")).replace(/\r\n/g, "\n").replace(/\r/g, "\n");
    const fileLines = content.split("\n").filter(l => l.trim());

    if (fileLines.length === 0) continue;

    if (!headerWritten) {
      header = fileLines[0];
      lines.push(header);
      headerWritten = true;
    }

    // Skip header row if it matches
    const dataStart = fileLines[0] === header ? 1 : 0;
    for (let i = dataStart; i < fileLines.length; i++) {
      lines.push(fileLines[i]);
      totalRecords++;
    }
  }

  const output = lines.join("\n") + "\n";
  await writeFile(outputPath, output, "utf-8");

  const outputStat = await stat(outputPath);

  return {
    output_path: outputPath,
    mode: "csv_merge",
    input_count: inputPaths.length,
    total_records: totalRecords,
    output_size: outputStat.size,
  };
}

async function concatenateFiles(
  inputPaths: string[],
  outputPath: string,
  separator?: string,
): Promise<Record<string, unknown>> {
  const sep = separator ?? "\n";
  const parts: string[] = [];

  for (const p of inputPaths) {
    const content = await readFile(p, "utf-8");
    parts.push(content);
  }

  const output = parts.join(sep);
  await writeFile(outputPath, output, "utf-8");

  const outputStat = await stat(outputPath);

  return {
    output_path: outputPath,
    mode: "concatenate",
    input_count: inputPaths.length,
    output_size: outputStat.size,
  };
}
