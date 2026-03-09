// ---------------------------------------------------------------------------
// ffprobe wrapper — extracts media metadata via JSON output
// ---------------------------------------------------------------------------

import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { existsSync } from "node:fs";
import { findFfmpeg } from "./ffmpeg.js";
import which from "which";

const execFileAsync = promisify(execFile);

let cachedFfprobePath: string | null = null;

async function findFfprobe(): Promise<string> {
  if (cachedFfprobePath) return cachedFfprobePath;

  // 1. Try ffprobe-static (bundled binary)
  try {
    const mod = await import("ffprobe-static");
    const probePath = String((mod.default as any)?.path ?? (mod as any).path ?? mod.default ?? mod);
    if (probePath && existsSync(probePath)) {
      cachedFfprobePath = probePath;
      return cachedFfprobePath;
    }
  } catch {
    // Not installed
  }

  // 2. Try system ffprobe
  try {
    const systemPath = await which("ffprobe");
    if (systemPath) {
      cachedFfprobePath = systemPath;
      return cachedFfprobePath;
    }
  } catch {
    // Not in PATH
  }

  // 3. Try deriving from ffmpeg path
  try {
    const ffmpegPath = await findFfmpeg();
    const derived = ffmpegPath.replace(/ffmpeg(\.exe)?$/i, "ffprobe$1");
    if (existsSync(derived)) {
      cachedFfprobePath = derived;
      return cachedFfprobePath;
    }
  } catch {
    // ffmpeg not found either
  }

  throw new Error(
    "ffprobe not found. Install ffprobe-static (npm install ffprobe-static) or ensure ffprobe is in your PATH."
  );
}

export interface MediaInfo {
  duration?: number;
  bitrate?: number;
  codec?: string;
  codecLong?: string;
  width?: number;
  height?: number;
  fps?: number;
  sampleRate?: number;
  channels?: number;
  channelLayout?: string;
  hasAudio: boolean;
  hasVideo: boolean;
  formatName?: string;
  streams: StreamInfo[];
}

interface StreamInfo {
  type: "audio" | "video" | "subtitle" | "data";
  codec: string;
  duration?: number;
  bitrate?: number;
  // video
  width?: number;
  height?: number;
  fps?: number;
  // audio
  sampleRate?: number;
  channels?: number;
}

export async function probeMedia(filePath: string): Promise<MediaInfo> {
  const ffprobePath = await findFfprobe();

  const { stdout } = await execFileAsync(ffprobePath, [
    "-v", "quiet",
    "-print_format", "json",
    "-show_format",
    "-show_streams",
    filePath,
  ], { timeout: 30_000 });

  let data: any;
  try {
    data = JSON.parse(stdout);
  } catch {
    throw new Error(`ffprobe returned invalid JSON for: ${filePath}`);
  }
  const streams: StreamInfo[] = [];
  let hasAudio = false;
  let hasVideo = false;
  let primaryVideo: any = null;
  let primaryAudio: any = null;

  for (const s of data.streams || []) {
    const type = s.codec_type as string;
    if (type === "video") {
      hasVideo = true;
      if (!primaryVideo) primaryVideo = s;
    } else if (type === "audio") {
      hasAudio = true;
      if (!primaryAudio) primaryAudio = s;
    }

    const stream: StreamInfo = {
      type: type as StreamInfo["type"],
      codec: s.codec_name || "unknown",
      duration: s.duration ? parseFloat(s.duration) : undefined,
      bitrate: s.bit_rate ? parseInt(s.bit_rate) : undefined,
    };
    if (type === "video") {
      stream.width = s.width;
      stream.height = s.height;
      if (s.r_frame_rate) {
        const [num, den] = s.r_frame_rate.split("/").map(Number);
        if (den > 0) stream.fps = Math.round((num / den) * 100) / 100;
      }
    }
    if (type === "audio") {
      stream.sampleRate = s.sample_rate ? parseInt(s.sample_rate) : undefined;
      stream.channels = s.channels;
    }
    streams.push(stream);
  }

  const format = data.format || {};

  const result: MediaInfo = {
    hasAudio,
    hasVideo,
    formatName: format.format_long_name || format.format_name,
    duration: format.duration ? parseFloat(format.duration) : undefined,
    bitrate: format.bit_rate ? parseInt(format.bit_rate) : undefined,
    streams,
  };

  if (primaryVideo) {
    result.codec = primaryVideo.codec_name;
    result.codecLong = primaryVideo.codec_long_name;
    result.width = primaryVideo.width;
    result.height = primaryVideo.height;
    if (primaryVideo.r_frame_rate) {
      const [num, den] = primaryVideo.r_frame_rate.split("/").map(Number);
      if (den > 0) result.fps = Math.round((num / den) * 100) / 100;
    }
  }

  if (primaryAudio) {
    if (!result.codec) {
      result.codec = primaryAudio.codec_name;
      result.codecLong = primaryAudio.codec_long_name;
    }
    result.sampleRate = primaryAudio.sample_rate ? parseInt(primaryAudio.sample_rate) : undefined;
    result.channels = primaryAudio.channels;
    result.channelLayout = primaryAudio.channel_layout;
  }

  return result;
}
