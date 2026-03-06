// ---------------------------------------------------------------------------
// File Converter — Audio Engine (Node.js via FFmpeg)
// ---------------------------------------------------------------------------

import { stat } from "node:fs/promises";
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
  options: ConversionOptions = {}
): Promise<{ data: Buffer; filename: string; metadata: Record<string, unknown> }> {
  const ffmpegPath = await findFfmpeg();
  const originalName = inputPath.split(/[\\/]/).pop() || "audio";
  const outputFilename = buildOutputFilename(originalName, outputFormat);
  const outputPath = path.join(path.dirname(inputPath), outputFilename);

  const args = buildAudioArgs(inputPath, outputPath, outputFormat, options);

  const inputStat = await stat(inputPath);

  try {
    await execFileAsync(ffmpegPath, args, { timeout: 300_000 });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    throw new Error(`FFmpeg audio conversion failed: ${msg}`);
  }

  const outputStat = await stat(outputPath);
  if (outputStat.size < 256) {
    throw new Error("Audio conversion produced an unexpectedly small output (< 256 bytes)");
  }

  const { readFile } = await import("node:fs/promises");
  const data = await readFile(outputPath);

  return {
    data,
    filename: outputFilename,
    metadata: {
      originalSize: inputStat.size,
      convertedSize: outputStat.size,
    },
  };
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
      const bitDepth = (options.bitDepth as string) || "16";
      const codecMap: Record<string, string> = { "16": "pcm_s16le", "24": "pcm_s24le", "32": "pcm_f32le" };
      args.push("-acodec", codecMap[bitDepth] || "pcm_s16le");
      break;
    }
    case "audio/mp3": {
      const bitrate = (options.bitrate as string) || "192";
      args.push("-acodec", "libmp3lame", "-b:a", `${bitrate}k`);
      break;
    }
    case "audio/flac": {
      const level = (options.compressionLevel as number) ?? 5;
      args.push("-acodec", "flac", "-compression_level", String(level));
      break;
    }
    case "audio/aac":
    case "audio/m4a": {
      const bitrate = (options.bitrate as string) || "192";
      args.push("-acodec", "aac", "-b:a", `${bitrate}k`);
      break;
    }
    case "audio/opus": {
      const bitrate = (options.bitrate as string) || "128";
      args.push("-acodec", "libopus", "-b:a", `${bitrate}k`);
      break;
    }
    case "audio/aiff": {
      const bitDepth = (options.bitDepth as string) || "16";
      const codecMap: Record<string, string> = { "16": "pcm_s16be", "24": "pcm_s24be", "32": "pcm_f32be" };
      args.push("-acodec", codecMap[bitDepth] || "pcm_s16be");
      break;
    }
    default:
      throw new Error(`Unsupported audio output format: ${outputFormat}`);
  }

  args.push(outputPath);
  return args;
}
