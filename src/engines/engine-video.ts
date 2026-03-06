// ---------------------------------------------------------------------------
// File Converter — Video Engine (Node.js via FFmpeg)
// ---------------------------------------------------------------------------

import { stat, readFile } from "node:fs/promises";
import path from "node:path";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { buildOutputFilename } from "../registry/format-registry.js";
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
  const originalName = inputPath.split(/[\\/]/).pop() || "video";
  const outputFilename = buildOutputFilename(originalName, outputFormat);
  const outputPath = path.join(path.dirname(inputPath), outputFilename);

  const inputStat = await stat(inputPath);

  const args = outputFormat === "video/gif"
    ? buildGifArgs(inputPath, outputPath, options)
    : buildVideoArgs(inputPath, outputPath, outputFormat, options);

  try {
    await execFileAsync(ffmpegPath, args, { timeout: 600_000, maxBuffer: 50 * 1024 * 1024 });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    throw new Error(`FFmpeg video conversion failed: ${msg}`);
  }

  const outputStat = await stat(outputPath);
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

function buildVideoArgs(
  inputPath: string,
  outputPath: string,
  outputFormat: string,
  options: ConversionOptions
): string[] {
  const args = ["-y", "-i", inputPath];

  const crf = (options.crf as number) ?? 28;
  const preset = (options.preset as string) || "fast";
  const maxHeight = (options.maxHeight as string) || "original";
  const stripAudio = (options.stripAudio as string) === "strip";

  // Codec selection based on container
  switch (outputFormat) {
    case "video/mp4":
    case "video/quicktime":
    case "video/mp2t":
      args.push("-c:v", "libx264", "-crf", String(crf), "-preset", preset);
      if (!stripAudio) args.push("-c:a", "aac", "-b:a", "192k");
      break;
    case "video/webm":
      args.push("-c:v", "libvpx-vp9", "-crf", String(crf), "-b:v", "0");
      if (!stripAudio) args.push("-c:a", "libopus", "-b:a", "128k");
      break;
    case "video/x-matroska":
      args.push("-c:v", "libx264", "-crf", String(crf), "-preset", preset);
      if (!stripAudio) args.push("-c:a", "aac", "-b:a", "192k");
      break;
    default:
      throw new Error(`Unsupported video output format: ${outputFormat}`);
  }

  if (stripAudio) {
    args.push("-an");
  }

  // Resolution scaling
  if (maxHeight !== "original") {
    args.push("-vf", `scale=-2:min(ih\\,${maxHeight})`);
  }

  args.push(outputPath);
  return args;
}

function buildGifArgs(
  inputPath: string,
  outputPath: string,
  options: ConversionOptions
): string[] {
  const fps = (options.fps as number) ?? 10;
  const maxHeight = (options.maxHeight as string) || "480";

  const scaleFilter = maxHeight === "original"
    ? `fps=${fps}`
    : `fps=${fps},scale=-1:min(ih\\,${maxHeight}):flags=lanczos`;

  // Two-pass GIF with palette generation for quality
  const args = [
    "-y", "-i", inputPath,
    "-vf", `${scaleFilter},split[s0][s1];[s0]palettegen[p];[s1][p]paletteuse`,
    "-loop", "0",
    outputPath,
  ];

  return args;
}
