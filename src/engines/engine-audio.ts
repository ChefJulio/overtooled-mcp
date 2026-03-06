// ---------------------------------------------------------------------------
// File Converter — Audio Engine (Node.js via FFmpeg)
// ---------------------------------------------------------------------------

import { stat, unlink, rename } from "node:fs/promises";
import path from "node:path";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { buildOutputFilename, FORMATS } from "../registry/format-registry.js";
import { findFfmpeg } from "../utils/ffmpeg.js";
import type { ConversionOptions } from "../registry/types.js";

const execFileAsync = promisify(execFile);

export async function convert(
  inputPath: string,
  _inputFormat: string,
  outputFormat: string,
  options: ConversionOptions = {},
  finalOutputPath?: string,
): Promise<{ data: Buffer; filename: string; metadata: Record<string, unknown> }> {
  const ffmpegPath = await findFfmpeg();
  const originalName = inputPath.split(/[\\/]/).pop() || "audio";
  const outputFilename = buildOutputFilename(originalName, outputFormat);
  // Use a temp suffix to avoid collision when input and output share the same name
  const tempFilename = outputFilename.replace(/\.([^.]+)$/, `.tmp.$1`);
  const tempPath = path.join(path.dirname(inputPath), tempFilename);

  const args = buildAudioArgs(inputPath, tempPath, outputFormat, options);

  const inputStat = await stat(inputPath);

  try {
    await execFileAsync(ffmpegPath, args, { timeout: 300_000 });
  } catch (err: unknown) {
    try { await unlink(tempPath); } catch { /* may not exist */ }
    const msg = err instanceof Error ? err.message : String(err);
    throw new Error(`FFmpeg audio conversion failed: ${msg}`);
  }

  const tempStat = await stat(tempPath);
  if (tempStat.size < 256) {
    throw new Error("Audio conversion produced an unexpectedly small output (< 256 bytes)");
  }

  // Move to final destination if specified (avoids buffering into RAM)
  if (finalOutputPath && finalOutputPath !== tempPath) {
    await rename(tempPath, finalOutputPath);
  }
  const resolvedPath = finalOutputPath || tempPath;
  const outputStat = await stat(resolvedPath);

  return {
    data: Buffer.alloc(0), // not used -- dispatcher uses outputPath directly
    filename: outputFilename,
    metadata: {
      originalSize: inputStat.size,
      convertedSize: outputStat.size,
      outputPath: resolvedPath,
    },
  };
}

const VALID_BITRATES = new Set(["64", "128", "192", "256", "320"]);
const VALID_BIT_DEPTHS = new Set(["16", "24", "32"]);

function clampInt(val: unknown, min: number, max: number, fallback: number): number {
  const n = typeof val === "number" ? val : parseInt(String(val), 10);
  if (isNaN(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

function buildAudioArgs(
  inputPath: string,
  outputPath: string,
  outputFormat: string,
  options: ConversionOptions
): string[] {
  const args = ["-y", "-i", inputPath];

  switch (outputFormat) {
    case "audio/wav": {
      const bitDepth = VALID_BIT_DEPTHS.has(String(options.bitDepth)) ? String(options.bitDepth) : "16";
      const codecMap: Record<string, string> = { "16": "pcm_s16le", "24": "pcm_s24le", "32": "pcm_f32le" };
      args.push("-acodec", codecMap[bitDepth]);
      break;
    }
    case "audio/mp3": {
      const bitrate = VALID_BITRATES.has(String(options.bitrate)) ? String(options.bitrate) : "192";
      args.push("-acodec", "libmp3lame", "-b:a", `${bitrate}k`);
      break;
    }
    case "audio/flac": {
      const level = clampInt(options.compressionLevel, 0, 8, 5);
      args.push("-acodec", "flac", "-compression_level", String(level));
      break;
    }
    case "audio/aac":
    case "audio/m4a": {
      const bitrate = VALID_BITRATES.has(String(options.bitrate)) ? String(options.bitrate) : "192";
      args.push("-acodec", "aac", "-b:a", `${bitrate}k`);
      break;
    }
    case "audio/opus": {
      const bitrate = VALID_BITRATES.has(String(options.bitrate)) ? String(options.bitrate) : "128";
      args.push("-acodec", "libopus", "-b:a", `${bitrate}k`);
      break;
    }
    case "audio/aiff": {
      const bitDepth = VALID_BIT_DEPTHS.has(String(options.bitDepth)) ? String(options.bitDepth) : "16";
      const codecMap: Record<string, string> = { "16": "pcm_s16be", "24": "pcm_s24be", "32": "pcm_f32be" };
      args.push("-acodec", codecMap[bitDepth]);
      break;
    }
    default:
      throw new Error(`Unsupported audio output format: ${outputFormat}`);
  }

  args.push(outputPath);
  return args;
}
