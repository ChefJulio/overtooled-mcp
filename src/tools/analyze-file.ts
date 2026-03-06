// ---------------------------------------------------------------------------
// MCP Tool: analyze_file
// Returns metadata about any file — dimensions, duration, codec, EXIF, etc.
// ---------------------------------------------------------------------------

import { z } from "zod";
import { readFile, stat, open } from "node:fs/promises";
import path from "node:path";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { detectFormat } from "../utils/mime.js";
import { detectByMagicBytes, computeEntropy } from "../utils/magic-bytes.js";
import { getCategory } from "../registry/format-registry.js";
import { validatePath } from "../utils/validate.js";

export function registerAnalyzeFile(server: McpServer) {
  server.tool(
    "analyze_file",
    "Analyze a file and return its metadata. For images: dimensions, color space, DPI, EXIF data. For audio/video: duration, codec, bitrate, sample rate. For all files: size, format detection, entropy.",
    {
      input_path: z.string().describe("Absolute path to the file to analyze"),
      include_exif: z.boolean().optional().describe("Include full EXIF data for images (default: true)"),
    },
    async ({ input_path, include_exif }) => {
      try {
        validatePath(input_path);
        const fileStat = await stat(input_path);
        if (!fileStat.isFile()) {
          return errorResult("NOT_A_FILE", `${input_path} is not a regular file`);
        }

        const fileName = path.basename(input_path);
        const extFormat = detectFormat(input_path);

        // Read header for magic byte detection
        const headerSize = Math.min(fileStat.size, 4096);
        const headerBuf = Buffer.alloc(headerSize);
        const fh = await open(input_path, "r");
        try {
          await fh.read(headerBuf, 0, headerSize, 0);
        } finally {
          await fh.close();
        }

        const magicFormat = detectByMagicBytes(new Uint8Array(headerBuf));
        const detectedFormat = magicFormat || extFormat;
        const category = getCategory(detectedFormat);

        // Base metadata for all files
        const entropy = computeEntropy(new Uint8Array(headerBuf));
        const result: Record<string, unknown> = {
          file: fileName,
          path: input_path,
          size: fileStat.size,
          sizeHuman: formatSize(fileStat.size),
          format: detectedFormat,
          category: category || "unknown",
          created: fileStat.birthtime.toISOString(),
          modified: fileStat.mtime.toISOString(),
          entropy: Math.round(entropy * 100) / 100,
          entropyLabel: entropyLabel(entropy),
        };

        // Image metadata via sharp
        if (category === "image") {
          try {
            const sharp = (await import("sharp")).default;
            const meta = await sharp(input_path).metadata();
            result.width = meta.width;
            result.height = meta.height;
            result.channels = meta.channels;
            result.colorSpace = meta.space;
            result.hasAlpha = meta.hasAlpha;
            result.orientation = meta.orientation;
            result.dpi = meta.density;
            result.isAnimated = (meta.pages ?? 1) > 1;
            result.pages = meta.pages;
            result.bitsPerSample = meta.depth;

            if (include_exif !== false && meta.exif) {
              try {
                const exifData = parseExifBuffer(meta.exif);
                result.exif = exifData;
              } catch {
                result.exifNote = "EXIF data present but could not be fully parsed";
              }
            }
          } catch (e: unknown) {
            const msg = e instanceof Error ? e.message : String(e);
            if (msg.includes("sharp")) {
              result.imageNote = "Install sharp for detailed image metadata: npm install sharp";
            }
          }
        }

        // Audio/video metadata via ffprobe
        if (category === "audio" || category === "video") {
          try {
            const { probeMedia } = await import("../utils/ffprobe.js");
            const media = await probeMedia(input_path);
            result.duration = media.duration;
            result.durationHuman = media.duration ? formatDuration(media.duration) : undefined;
            result.codec = media.codec;
            result.codecLong = media.codecLong;
            result.bitrate = media.bitrate;
            result.bitrateHuman = media.bitrate ? `${Math.round(media.bitrate / 1000)} kbps` : undefined;
            result.hasAudio = media.hasAudio;
            result.hasVideo = media.hasVideo;
            if (media.width) result.width = media.width;
            if (media.height) result.height = media.height;
            if (media.fps) result.fps = media.fps;
            if (media.sampleRate) result.sampleRate = media.sampleRate;
            if (media.channels) result.channels = media.channels;
            if (media.channelLayout) result.channelLayout = media.channelLayout;
            result.streams = media.streams;
          } catch (e: unknown) {
            const msg = e instanceof Error ? e.message : String(e);
            if (msg.includes("ffmpeg") || msg.includes("ffprobe") || msg.includes("ENOENT")) {
              result.mediaNote = "Install ffmpeg for audio/video metadata. Or: npm install ffmpeg-static";
            } else {
              result.mediaNote = `Could not probe media: ${msg}`;
            }
          }
        }

        // Text/data file quick stats
        if (category === "text") {
          try {
            const content = await readFile(input_path, "utf-8");
            const lines = content.split("\n");
            result.lineCount = lines.length;
            result.charCount = content.length;
            result.encoding = "utf-8";
            // For CSV, count records
            if (detectedFormat === "text/csv") {
              result.recordCount = Math.max(0, lines.filter(l => l.trim()).length - 1);
            }
            // For JSON, describe structure
            if (detectedFormat === "text/json" || detectedFormat === "application/json") {
              try {
                const parsed = JSON.parse(content);
                result.jsonType = Array.isArray(parsed) ? "array" : typeof parsed;
                if (Array.isArray(parsed)) result.recordCount = parsed.length;
                if (typeof parsed === "object" && parsed !== null && !Array.isArray(parsed)) {
                  result.topLevelKeys = Object.keys(parsed);
                }
              } catch {
                result.jsonNote = "File has .json extension but contains invalid JSON";
              }
            }
          } catch {
            // Binary or unreadable as text
          }
        }

        return {
          content: [{ type: "text" as const, text: JSON.stringify(result, null, 2) }],
        };
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : String(err);
        return errorResult("ANALYSIS_FAILED", message);
      }
    }
  );
}

function errorResult(code: string, message: string) {
  return {
    content: [{ type: "text" as const, text: JSON.stringify({ error: true, code, message }) }],
    isError: true,
  };
}

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(1)} GB`;
}

function formatDuration(seconds: number): string {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = Math.round(seconds % 60);
  if (h > 0) return `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  return `${m}:${String(s).padStart(2, "0")}`;
}

function entropyLabel(e: number): string {
  if (e > 7.5) return "Very High (compressed/encrypted)";
  if (e > 6.0) return "High (likely compressed)";
  if (e > 4.0) return "Medium (mixed data)";
  if (e > 2.0) return "Low (structured)";
  return "Very Low (repetitive)";
}

/** Minimal EXIF tag extraction from raw buffer */
function parseExifBuffer(exifBuf: Buffer): Record<string, string | number> {
  const tags: Record<string, string | number> = {};
  try {
    // APP1 EXIF data starts with "Exif\0\0" then TIFF header
    let offset = 0;
    // Check for Exif header
    if (exifBuf[0] === 0x45 && exifBuf[1] === 0x78 && exifBuf[2] === 0x69 && exifBuf[3] === 0x66) {
      offset = 6; // Skip "Exif\0\0"
    }

    // TIFF header
    const isLE = exifBuf[offset] === 0x49 && exifBuf[offset + 1] === 0x49;
    const readU16 = isLE
      ? (o: number) => exifBuf[o] | (exifBuf[o + 1] << 8)
      : (o: number) => (exifBuf[o] << 8) | exifBuf[o + 1];
    const readU32 = isLE
      ? (o: number) => (exifBuf[o] | (exifBuf[o + 1] << 8) | (exifBuf[o + 2] << 16) | (exifBuf[o + 3] << 24)) >>> 0
      : (o: number) => ((exifBuf[o] << 24) | (exifBuf[o + 1] << 16) | (exifBuf[o + 2] << 8) | exifBuf[o + 3]) >>> 0;

    const tiffBase = offset;
    const ifdOffset = readU32(offset + 4);
    let pos = tiffBase + ifdOffset;

    const TAG_NAMES: Record<number, string> = {
      0x010f: "Make", 0x0110: "Model", 0x0112: "Orientation",
      0x011a: "XResolution", 0x011b: "YResolution",
      0x0131: "Software", 0x0132: "DateTime",
      0x8769: "ExifIFDPointer", 0x8825: "GPSInfoIFDPointer",
      0x829a: "ExposureTime", 0x829d: "FNumber",
      0x8827: "ISOSpeedRatings", 0x9003: "DateTimeOriginal",
      0x920a: "FocalLength", 0xa405: "FocalLengthIn35mmFilm",
      0xa002: "PixelXDimension", 0xa003: "PixelYDimension",
    };

    const entryCount = readU16(pos);
    pos += 2;

    for (let i = 0; i < Math.min(entryCount, 50); i++) {
      const tag = readU16(pos);
      const type = readU16(pos + 2);
      const count = readU32(pos + 4);
      const valueOffset = pos + 8;

      const name = TAG_NAMES[tag];
      if (name && name !== "ExifIFDPointer" && name !== "GPSInfoIFDPointer") {
        // Type 2 = ASCII string
        if (type === 2) {
          const strOffset = count > 4 ? tiffBase + readU32(valueOffset) : valueOffset;
          let str = "";
          for (let j = 0; j < count - 1 && strOffset + j < exifBuf.length; j++) {
            str += String.fromCharCode(exifBuf[strOffset + j]);
          }
          tags[name] = str;
        }
        // Type 3 = SHORT
        else if (type === 3) {
          tags[name] = readU16(valueOffset);
        }
        // Type 4 = LONG
        else if (type === 4) {
          tags[name] = readU32(valueOffset);
        }
        // Type 5 = RATIONAL (two LONGs)
        else if (type === 5) {
          const ratOffset = count > 1 ? tiffBase + readU32(valueOffset) : (tiffBase + readU32(valueOffset));
          if (ratOffset + 8 <= exifBuf.length) {
            const num = readU32(ratOffset);
            const den = readU32(ratOffset + 4);
            tags[name] = den > 0 ? Math.round((num / den) * 1000) / 1000 : 0;
          }
        }
      }
      pos += 12;
      if (pos + 12 > exifBuf.length) break;
    }
  } catch {
    // Partial EXIF is fine
  }
  return tags;
}
