// ---------------------------------------------------------------------------
// FFmpeg binary resolution
// Tries ffmpeg-static (bundled), then system PATH
// ---------------------------------------------------------------------------

import { existsSync } from "node:fs";
import which from "which";

let cachedPath: string | null = null;

export async function findFfmpeg(): Promise<string> {
  if (cachedPath) return cachedPath;

  // 1. Try ffmpeg-static (bundled binary)
  try {
    const mod = await import("ffmpeg-static");
    const ffmpegStatic = String(mod.default ?? mod);
    if (ffmpegStatic && existsSync(ffmpegStatic)) {
      cachedPath = ffmpegStatic;
      return cachedPath;
    }
  } catch {
    // Not installed
  }

  // 2. Try system ffmpeg
  try {
    const systemPath = await which("ffmpeg");
    if (systemPath) {
      cachedPath = systemPath;
      return cachedPath;
    }
  } catch {
    // Not in PATH
  }

  throw new Error(
    "FFmpeg not found. Install ffmpeg-static (npm install ffmpeg-static) or ensure ffmpeg is in your PATH."
  );
}

export async function hasFfmpeg(): Promise<boolean> {
  try {
    await findFfmpeg();
    return true;
  } catch {
    return false;
  }
}
