// ---------------------------------------------------------------------------
// File Converter — Image Engine (Node.js via sharp)
// ---------------------------------------------------------------------------

import { readFile } from "node:fs/promises";
import path from "node:path";
import { buildOutputFilename } from "../registry/format-registry.js";
import type { ConversionOptions } from "../registry/types.js";

type Sharp = typeof import("sharp");
let _sharp: Sharp | null = null;

async function getSharp(): Promise<Sharp> {
  if (_sharp) return _sharp;
  try {
    _sharp = (await import("sharp")).default as unknown as Sharp;
    return _sharp;
  } catch {
    throw new Error(
      'Image conversion requires the "sharp" package. Install it with: npm install sharp'
    );
  }
}

export async function convert(
  inputPath: string,
  inputFormat: string,
  outputFormat: string,
  options: ConversionOptions = {}
): Promise<{ data: Buffer; filename: string; metadata: Record<string, unknown> }> {
  const sharp = await getSharp();
  const inputBuf = await readFile(inputPath);
  const originalName = path.basename(inputPath);

  let pipeline = sharp(inputBuf);

  switch (outputFormat) {
    case "image/jpeg":
      pipeline = pipeline.jpeg({ quality: (options.quality as number) ?? 92 });
      break;
    case "image/webp":
      pipeline = pipeline.webp({ quality: (options.quality as number) ?? 80 });
      break;
    case "image/png":
      pipeline = pipeline.png();
      break;
    case "image/tiff":
      pipeline = pipeline.tiff();
      break;
    default:
      throw new Error(`Unsupported image output format: ${outputFormat}`);
  }

  const { data, info } = await pipeline.toBuffer({ resolveWithObject: true });

  return {
    data,
    filename: buildOutputFilename(originalName, outputFormat),
    metadata: {
      width: info.width,
      height: info.height,
      originalSize: inputBuf.length,
      convertedSize: data.length,
      channels: info.channels,
    },
  };
}
