// ---------------------------------------------------------------------------
// Engine Dispatcher — routes conversions to the right engine by category
// ---------------------------------------------------------------------------

import { writeFile } from "node:fs/promises";
import path from "node:path";
import { getCategory, buildOutputFilename } from "../registry/format-registry.js";
import type { ConversionResult, ConversionOptions } from "../registry/types.js";

// Categories where ffmpeg writes directly to disk (no RAM buffering)
const DIRECT_WRITE_CATEGORIES = new Set(["audio", "video"]);

export async function convertFile(
  inputPath: string,
  inputFormat: string,
  outputFormat: string,
  outputPath: string | undefined,
  options: ConversionOptions = {}
): Promise<ConversionResult> {
  const inputCategory = getCategory(inputFormat);
  const outputCategory = getCategory(outputFormat);

  let result: { data: Buffer; filename: string; metadata: Record<string, unknown> };

  // Determine output path early so ffmpeg engines can write directly
  const buildFinalPath = (filename: string) =>
    outputPath || path.join(path.dirname(inputPath), filename);

  // PDF hub: anything involving 'document' category routes to PDF engine
  if (inputCategory === "document" || outputCategory === "document") {
    const engine = await import("./engine-pdf.js");
    result = await engine.convert(inputPath, inputFormat, outputFormat, options);
  } else {
    switch (inputCategory) {
      case "image": {
        const engine = await import("./engine-image.js");
        result = await engine.convert(inputPath, inputFormat, outputFormat, options);
        break;
      }
      case "audio": {
        const engine = await import("./engine-audio.js");
        const outputFilename = buildOutputFilename(inputPath.split(/[\\/]/).pop() || "audio", outputFormat);
        result = await engine.convert(inputPath, inputFormat, outputFormat, options, buildFinalPath(outputFilename));
        break;
      }
      case "video": {
        const engine = await import("./engine-video.js");
        const outputFilename = buildOutputFilename(inputPath.split(/[\\/]/).pop() || "video", outputFormat);
        result = await engine.convert(inputPath, inputFormat, outputFormat, options, buildFinalPath(outputFilename));
        break;
      }
      case "text": {
        const engine = await import("./engine-text.js");
        result = await engine.convert(inputPath, inputFormat, outputFormat, options);
        break;
      }
      default:
        throw new Error(`No engine for input category: ${inputCategory}`);
    }
  }

  const finalOutputPath = buildFinalPath(result.filename);

  // Audio/video engines write directly to disk; others need writeFile
  if (!DIRECT_WRITE_CATEGORIES.has(inputCategory || "")) {
    await writeFile(finalOutputPath, result.data);
  }

  const outputSize = (result.metadata.convertedSize as number) || result.data.length;

  return {
    outputPath: (result.metadata.outputPath as string) || finalOutputPath,
    inputFormat,
    outputFormat,
    inputSize: (result.metadata.originalSize as number) || 0,
    outputSize,
    metadata: result.metadata,
  };
}
