// ---------------------------------------------------------------------------
// Engine Dispatcher — routes conversions to the right engine by category
// ---------------------------------------------------------------------------

import { writeFile } from "node:fs/promises";
import path from "node:path";
import { getCategory, buildOutputFilename } from "../registry/format-registry.js";
import type { ConversionResult, ConversionOptions } from "../registry/types.js";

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
        result = await engine.convert(inputPath, inputFormat, outputFormat, options);
        break;
      }
      case "video": {
        const engine = await import("./engine-video.js");
        result = await engine.convert(inputPath, inputFormat, outputFormat, options);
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

  // Determine output path
  const finalOutputPath = outputPath || path.join(
    path.dirname(inputPath),
    result.filename
  );

  // Write the output file
  await writeFile(finalOutputPath, result.data);

  return {
    outputPath: finalOutputPath,
    inputFormat,
    outputFormat,
    inputSize: (result.metadata.originalSize as number) || 0,
    outputSize: result.data.length,
    metadata: result.metadata,
  };
}
