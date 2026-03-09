// ---------------------------------------------------------------------------
// File Converter — Video Engine (Node.js via FFmpeg)
// ---------------------------------------------------------------------------

import { stat, unlink, rename } from "node:fs/promises";
import path from "node:path";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { buildOutputFilename } from "../registry/format-registry.js";
import { findFfmpeg, detectHwEncoder, type HwEncoder } from "../utils/ffmpeg.js";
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
  const originalName = path.basename(inputPath);
  const outputFilename = buildOutputFilename(originalName, outputFormat);
  // Write to a temp location next to input, then move to final path
  // Use a temp suffix to avoid collision when input and output share the same name
  const tempFilename = outputFilename.replace(/\.([^.]+)$/, `.tmp.$1`);
  const tempPath = path.join(path.dirname(inputPath), tempFilename);

  const inputStat = await stat(inputPath);
  const hwEncoder = await detectHwEncoder();

  const args = outputFormat === "video/gif"
    ? buildGifArgs(inputPath, tempPath, options)
    : buildVideoArgs(inputPath, tempPath, outputFormat, options, hwEncoder);

  try {
    await execFileAsync(ffmpegPath, args, { timeout: 600_000, maxBuffer: 50 * 1024 * 1024 });
  } catch (err: unknown) {
    // Clean up partial output file on failure
    try { await unlink(tempPath); } catch { /* may not exist */ }
    const msg = err instanceof Error ? err.message : String(err);
    throw new Error(`FFmpeg video conversion failed: ${msg}`);
  }

  // Move to final destination if specified (avoids buffering into RAM)
  if (finalOutputPath && finalOutputPath !== tempPath) {
    await rename(tempPath, finalOutputPath);
  }
  const resolvedPath = finalOutputPath || tempPath;
  const outputStat = await stat(resolvedPath);

  // Report the actual encoder used for this output format
  const isWebm = outputFormat === "video/webm";
  const isGif = outputFormat === "video/gif";
  const actualEncoder = isGif ? "gif" : isWebm ? "libvpx-vp9" : hwEncoder.h264;
  const actualHwAccel = isGif ? false : isWebm ? false : hwEncoder.isHardware;

  return {
    data: Buffer.alloc(0), // not used — dispatcher uses outputPath directly
    filename: outputFilename,
    metadata: {
      originalSize: inputStat.size,
      convertedSize: outputStat.size,
      outputPath: resolvedPath,
      encoder: actualEncoder,
      hardwareAccelerated: actualHwAccel,
    },
  };
}

const VALID_PRESETS = new Set(["ultrafast", "fast", "medium", "slow"]);
const VALID_HEIGHTS = new Set(["original", "2160", "1440", "1080", "720", "480", "360"]);

function buildVideoArgs(
  inputPath: string,
  outputPath: string,
  outputFormat: string,
  options: ConversionOptions,
  hw: HwEncoder,
): string[] {
  const args = ["-y", "-i", inputPath];

  const maxCrf = outputFormat === "video/webm" ? 63 : 51;
  const rawCrf = (options.crf as number) ?? 28;
  const crf = Math.max(0, Math.min(maxCrf, Math.round(rawCrf)));
  const preset = VALID_PRESETS.has(String(options.preset)) ? String(options.preset) : "fast";
  const maxHeight = VALID_HEIGHTS.has(String(options.maxHeight)) ? String(options.maxHeight) : "original";
  const stripAudio = (options.stripAudio as string) === "strip";

  // Codec selection based on container
  // WebM always uses VP9 (no HW encoder path); H.264 containers use detected encoder
  switch (outputFormat) {
    case "video/mp4":
    case "video/quicktime":
    case "video/mp2t":
    case "video/x-matroska":
      args.push("-c:v", hw.h264, ...hw.qualityArgs(crf), ...hw.presetArgs(preset));
      if (!stripAudio) args.push("-c:a", "aac", "-b:a", "192k");
      break;
    case "video/webm":
      args.push("-c:v", "libvpx-vp9", "-crf", String(crf), "-b:v", "0");
      if (!stripAudio) args.push("-c:a", "libopus", "-b:a", "128k");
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
