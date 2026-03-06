// ---------------------------------------------------------------------------
// FFmpeg binary resolution
// Tries ffmpeg-static (bundled), then system PATH
// ---------------------------------------------------------------------------

import { existsSync } from "node:fs";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import which from "which";

const execFileAsync = promisify(execFile);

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

// ---------------------------------------------------------------------------
// Hardware encoder detection
// ---------------------------------------------------------------------------

export interface HwEncoder {
  h264: string;    // encoder name for H.264 (e.g. "h264_nvenc", "libx264")
  hevc?: string;   // encoder name for HEVC if available
  qualityArgs: (crf: number) => string[]; // quality flags for this encoder
  presetArgs: (preset: string) => string[]; // preset/speed flags
  isHardware: boolean;
}

// Preset mapping: our presets -> encoder-specific presets
const NVENC_PRESETS: Record<string, string> = {
  ultrafast: "p1", fast: "p4", medium: "p5", slow: "p7",
};
const QSV_PRESETS: Record<string, string> = {
  ultrafast: "veryfast", fast: "fast", medium: "medium", slow: "slow",
};
const AMF_PRESETS: Record<string, string> = {
  ultrafast: "speed", fast: "speed", medium: "balanced", slow: "quality",
};
const VT_PRESETS: Record<string, string> = {
  // VideoToolbox doesn't have traditional presets, use realtime flag
  ultrafast: "realtime", fast: "realtime", medium: "default", slow: "default",
};

const HW_ENCODER_PRIORITY: {
  name: string;
  h264: string;
  qualityArgs: (crf: number) => string[];
  presetArgs: (preset: string) => string[];
}[] = [
  {
    name: "nvenc",
    h264: "h264_nvenc",
    qualityArgs: (crf) => ["-cq", String(crf), "-b:v", "0"],
    presetArgs: (preset) => ["-preset", NVENC_PRESETS[preset] || "p4"],
  },
  {
    name: "qsv",
    h264: "h264_qsv",
    qualityArgs: (crf) => ["-global_quality", String(crf)],
    presetArgs: (preset) => ["-preset", QSV_PRESETS[preset] || "fast"],
  },
  {
    name: "amf",
    h264: "h264_amf",
    qualityArgs: (crf) => ["-qp_i", String(crf), "-qp_p", String(crf), "-qp_b", String(crf)],
    presetArgs: (preset) => ["-quality", AMF_PRESETS[preset] || "balanced"],
  },
  {
    name: "videotoolbox",
    h264: "h264_videotoolbox",
    qualityArgs: (crf) => ["-q:v", String(Math.max(1, Math.min(100, Math.round(100 - crf * 2))))],
    presetArgs: (preset) => VT_PRESETS[preset] === "realtime" ? ["-realtime", "1"] : [],
  },
];

const SOFTWARE_ENCODER: HwEncoder = {
  h264: "libx264",
  qualityArgs: (crf) => ["-crf", String(crf)],
  presetArgs: (preset) => ["-preset", preset],
  isHardware: false,
};

let cachedHwEncoder: HwEncoder | null = null;
let hwProbed = false;

export async function detectHwEncoder(): Promise<HwEncoder> {
  if (hwProbed) return cachedHwEncoder || SOFTWARE_ENCODER;
  hwProbed = true;

  try {
    const ffmpegPath = await findFfmpeg();
    const { stdout } = await execFileAsync(ffmpegPath, ["-encoders", "-hide_banner"], {
      timeout: 10_000,
    });

    for (const hw of HW_ENCODER_PRIORITY) {
      // ffmpeg -encoders output format: " V..... h264_nvenc  NVIDIA NVENC H.264 encoder"
      if (stdout.includes(hw.h264)) {
        cachedHwEncoder = {
          h264: hw.h264,
          qualityArgs: hw.qualityArgs,
          presetArgs: hw.presetArgs,
          isHardware: true,
        };
        return cachedHwEncoder;
      }
    }
  } catch {
    // Probe failed, fall back to software
  }

  return SOFTWARE_ENCODER;
}
