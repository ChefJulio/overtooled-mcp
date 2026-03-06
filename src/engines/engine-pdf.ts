// ---------------------------------------------------------------------------
// File Converter — PDF Engine (Node.js via PDFKit + pdfjs-dist)
// Handles: X -> PDF generation and PDF -> text/image extraction
// ---------------------------------------------------------------------------

import { readFile, stat } from "node:fs/promises";
import path from "node:path";
import { buildOutputFilename } from "../registry/format-registry.js";
import type { ConversionOptions } from "../registry/types.js";

const XLSX_MIME = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

export async function convert(
  inputPath: string,
  inputFormat: string,
  outputFormat: string,
  options: ConversionOptions = {}
): Promise<{ data: Buffer; filename: string; metadata: Record<string, unknown> }> {
  const originalName = inputPath.split(/[\\/]/).pop() || "document";
  const inputBuf = await readFile(inputPath);

  // PDF -> something
  if (inputFormat === "application/pdf") {
    return convertFromPdf(inputBuf, originalName, outputFormat, options);
  }

  // Something -> PDF
  return convertToPdf(inputBuf, inputPath, inputFormat, originalName, options);
}

// ---------------------------------------------------------------------------
// PDF -> text / image
// ---------------------------------------------------------------------------

async function convertFromPdf(
  inputBuf: Buffer,
  originalName: string,
  outputFormat: string,
  _options: ConversionOptions
): Promise<{ data: Buffer; filename: string; metadata: Record<string, unknown> }> {
  if (outputFormat === "text/plain") {
    return extractPdfText(inputBuf, originalName);
  }

  // PDF -> image (PNG, JPEG, WebP, TIFF)
  return renderPdfToImage(inputBuf, originalName, outputFormat, _options);
}

async function extractPdfText(
  inputBuf: Buffer,
  originalName: string
): Promise<{ data: Buffer; filename: string; metadata: Record<string, unknown> }> {
  const pdfjsLib = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const doc = await pdfjsLib.getDocument({ data: new Uint8Array(inputBuf) }).promise;

  const pages: string[] = [];
  for (let i = 1; i <= doc.numPages; i++) {
    const page = await doc.getPage(i);
    const content = await page.getTextContent();
    const text = content.items
      .map((item: any) => item.str || "")
      .join(" ");
    pages.push(text);
  }

  const result = pages.join("\n\n");
  const data = Buffer.from(result, "utf-8");

  return {
    data,
    filename: buildOutputFilename(originalName, "text/plain"),
    metadata: {
      originalSize: inputBuf.length,
      convertedSize: data.length,
      pageCount: doc.numPages,
    },
  };
}

async function renderPdfToImage(
  inputBuf: Buffer,
  originalName: string,
  outputFormat: string,
  options: ConversionOptions
): Promise<{ data: Buffer; filename: string; metadata: Record<string, unknown> }> {
  // Requires both pdfjs-dist and canvas (node-canvas) for rendering
  let nodeCanvas: any;
  try {
    nodeCanvas = await import("canvas");
  } catch {
    throw new Error(
      'PDF-to-image conversion requires the "canvas" package. Install it with: npm install canvas'
    );
  }

  const pdfjsLib = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const doc = await pdfjsLib.getDocument({ data: new Uint8Array(inputBuf) }).promise;
  const page = await doc.getPage(1);

  const scale = 2; // 2x for quality
  const viewport = page.getViewport({ scale });
  const canvas = nodeCanvas.createCanvas(viewport.width, viewport.height);
  const ctx = canvas.getContext("2d");

  await page.render({
    canvasContext: ctx as any,
    viewport,
  }).promise;

  // Convert canvas to image buffer via sharp
  let sharp: any;
  try {
    sharp = (await import("sharp")).default;
  } catch {
    throw new Error(
      'PDF-to-image conversion requires the "sharp" package. Install it with: npm install sharp'
    );
  }

  const rawPixels = ctx.getImageData(0, 0, viewport.width, viewport.height);
  let pipeline = sharp(Buffer.from(rawPixels.data.buffer), {
    raw: { width: viewport.width, height: viewport.height, channels: 4 },
  });

  switch (outputFormat) {
    case "image/png": pipeline = pipeline.png(); break;
    case "image/jpeg": pipeline = pipeline.jpeg({ quality: (options.quality as number) ?? 92 }); break;
    case "image/webp": pipeline = pipeline.webp({ quality: (options.quality as number) ?? 80 }); break;
    case "image/tiff": pipeline = pipeline.tiff(); break;
    default: pipeline = pipeline.png(); break;
  }

  const data = await pipeline.toBuffer();

  return {
    data,
    filename: buildOutputFilename(originalName, outputFormat),
    metadata: {
      originalSize: inputBuf.length,
      convertedSize: data.length,
      width: viewport.width,
      height: viewport.height,
      pageCount: doc.numPages,
    },
  };
}

// ---------------------------------------------------------------------------
// X -> PDF
// ---------------------------------------------------------------------------

async function convertToPdf(
  inputBuf: Buffer,
  inputPath: string,
  inputFormat: string,
  originalName: string,
  options: ConversionOptions
): Promise<{ data: Buffer; filename: string; metadata: Record<string, unknown> }> {
  const PDFDocument = (await import("pdfkit")).default;

  const pageSize = (options.pageSize as string) || "a4";
  const orientation = (options.orientation as string) || "portrait";
  const margin = parseInt((options.margin as string) || "10") * 2.835; // mm to points

  const doc = new PDFDocument({
    size: pageSize.toUpperCase() as "A4" | "LETTER" | "LEGAL",
    layout: orientation as "portrait" | "landscape",
    margin,
  });

  const chunks: Buffer[] = [];
  doc.on("data", (chunk: Buffer) => chunks.push(chunk));

  // Route to the right converter
  switch (inputFormat) {
    case "image/png":
    case "image/jpeg":
    case "image/webp":
    case "image/gif":
    case "image/bmp":
    case "image/svg+xml":
    case "image/heic":
    case "image/heif":
    case "image/tiff":
      await imageToPdf(doc, inputBuf, inputFormat);
      break;

    case "text/markdown":
    case "text/html":
    case "text/plain":
      markupToPdf(doc, inputBuf.toString("utf-8"), inputFormat);
      break;

    case "text/json":
    case "text/csv":
    case "text/tsv":
    case "text/xml":
    case "text/yaml":
    case "text/toml":
    case "text/ini":
    case XLSX_MIME:
      await structuredDataToPdf(doc, inputBuf, inputFormat, options);
      break;

    case "application/vnd.openxmlformats-officedocument.wordprocessingml.document":
      await docxToPdf(doc, inputBuf);
      break;

    case "application/rtf":
      rtfToPdf(doc, inputBuf.toString("utf-8"));
      break;

    default:
      // Best effort: treat as plain text
      doc.fontSize(10).text(inputBuf.toString("utf-8"));
      break;
  }

  doc.end();

  const data = await new Promise<Buffer>((resolve) => {
    doc.on("end", () => resolve(Buffer.concat(chunks)));
  });

  return {
    data,
    filename: buildOutputFilename(originalName, "application/pdf"),
    metadata: {
      originalSize: inputBuf.length,
      convertedSize: data.length,
    },
  };
}

// ---------------------------------------------------------------------------
// Individual -> PDF converters
// ---------------------------------------------------------------------------

async function imageToPdf(
  doc: InstanceType<typeof import("pdfkit")>,
  inputBuf: Buffer,
  inputFormat: string
): Promise<void> {
  // For HEIC/HEIF/WebP/TIFF, convert to PNG first via sharp
  const needsConvert = ["image/heic", "image/heif", "image/webp", "image/tiff"].includes(inputFormat);
  let imgBuf = inputBuf;

  if (needsConvert) {
    try {
      const sharp = (await import("sharp")).default as unknown as typeof import("sharp");
      imgBuf = await sharp(inputBuf).png().toBuffer();
    } catch {
      throw new Error('Image format requires "sharp" for PDF conversion. Install it with: npm install sharp');
    }
  }

  doc.image(imgBuf, {
    fit: [doc.page.width - doc.page.margins.left - doc.page.margins.right,
          doc.page.height - doc.page.margins.top - doc.page.margins.bottom],
    align: "center",
    valign: "center",
  });
}

function markupToPdf(
  doc: InstanceType<typeof import("pdfkit")>,
  text: string,
  inputFormat: string
): void {
  let content = text;

  // Strip markup to plain text for PDF
  if (inputFormat === "text/html") {
    content = text
      .replace(/<br\s*\/?>/gi, "\n")
      .replace(/<\/p>/gi, "\n\n")
      .replace(/<[^>]+>/g, "")
      .replace(/&amp;/g, "&")
      .replace(/&lt;/g, "<")
      .replace(/&gt;/g, ">")
      .replace(/&quot;/g, '"')
      .trim();
  } else if (inputFormat === "text/markdown") {
    content = text
      .replace(/^#{1,6}\s+/gm, "")
      .replace(/\*\*(.+?)\*\*/g, "$1")
      .replace(/\*(.+?)\*/g, "$1")
      .replace(/`([^`]+)`/g, "$1")
      .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
      .trim();
  }

  doc.fontSize(10).text(content, { lineGap: 4 });
}

async function structuredDataToPdf(
  doc: InstanceType<typeof import("pdfkit")>,
  inputBuf: Buffer,
  inputFormat: string,
  options: ConversionOptions
): Promise<void> {
  // Import text engine to parse the data
  const textEngine = await import("./engine-text.js");

  // Write to a temp file, convert to JSON, then render
  // Simpler: just parse inline
  const text = inputFormat === XLSX_MIME ? "" : inputBuf.toString("utf-8");
  let jsonStr: string;

  if (inputFormat === XLSX_MIME) {
    const XLSX = await import("xlsx");
    const wb = XLSX.read(inputBuf, { type: "buffer" });
    const sheetName = wb.SheetNames[0];
    const data = sheetName ? XLSX.utils.sheet_to_json(wb.Sheets[sheetName]) : [];
    jsonStr = JSON.stringify(data, null, 2);
  } else {
    jsonStr = text;
    // If not already JSON, try to display as-is
    if (inputFormat !== "text/json") {
      try {
        // Parse to verify it's valid, then pretty-print
        const parsed = JSON.parse(text);
        jsonStr = JSON.stringify(parsed, null, 2);
      } catch {
        // Not JSON, just use raw text
        jsonStr = text;
      }
    }
  }

  doc.fontSize(9).font("Courier").text(jsonStr, { lineGap: 2 });
}

async function docxToPdf(
  doc: InstanceType<typeof import("pdfkit")>,
  inputBuf: Buffer
): Promise<void> {
  const mammoth = await import("mammoth");
  const result = await mammoth.extractRawText({ buffer: inputBuf });
  doc.fontSize(10).text(result.value, { lineGap: 4 });
}

function rtfToPdf(
  doc: InstanceType<typeof import("pdfkit")>,
  rtfText: string
): void {
  // Strip RTF control words to get plain text
  const plain = rtfText
    .replace(/\\[a-z]+\d*\s?/g, "")
    .replace(/[{}]/g, "")
    .replace(/\\\\/g, "\\")
    .replace(/\\'[0-9a-f]{2}/gi, "")
    .trim();
  doc.fontSize(10).text(plain, { lineGap: 4 });
}
