// ---------------------------------------------------------------------------
// MIME detection from file extension
// ---------------------------------------------------------------------------

import path from "node:path";
import { FORMATS } from "../registry/format-registry.js";

// Build extension -> MIME lookup from the format registry
// Two maps: one for input detection (first match), one for output (prefers canOutput)
const EXT_TO_MIME: Record<string, string> = {};
const EXT_TO_OUTPUT_MIME: Record<string, string> = {};
for (const [mime, fmt] of Object.entries(FORMATS)) {
  if (!EXT_TO_MIME[fmt.ext]) {
    EXT_TO_MIME[fmt.ext] = mime;
  }
  // For output, prefer formats that can actually be output targets
  if (fmt.canOutput && !EXT_TO_OUTPUT_MIME[fmt.ext]) {
    EXT_TO_OUTPUT_MIME[fmt.ext] = mime;
  }
}

// Additional mappings not in FORMATS
const EXTRA_MAPPINGS: Record<string, string> = {
  jpeg: "image/jpeg",
  yml: "text/yaml",
  htm: "text/html",
  txt: "text/plain",
  tsv: "text/tsv",
};

// Common aliases that LLMs/users naturally try (extension -> registry key)
const OUTPUT_ALIASES: Record<string, string> = {
  opus: "audio/opus",
};

// Standard MIME types that differ from our registry keys.
// LLMs naturally produce these; map them to the keys we actually use.
const MIME_ALIASES: Record<string, string> = {
  "audio/mpeg":                "audio/mp3",
  "audio/x-wav":               "audio/wav",
  "audio/wave":                "audio/wav",
  "audio/x-aiff":              "audio/aiff",
  "audio/x-flac":              "audio/flac",
  "audio/mp4":                 "audio/m4a",
  "audio/x-m4a":               "audio/m4a",
  "audio/ogg":                 "audio/opus",   // prefer Opus codec for output
  "application/json":          "text/json",
  "application/xml":           "text/xml",
  "text/tab-separated-values": "text/tsv",
  "application/x-yaml":        "text/yaml",
  "text/x-yaml":               "text/yaml",
  "application/toml":          "text/toml",
  "application/x-subrip":      "text/plain",
  "video/x-m4v":               "video/mp4",
  "video/3gpp":                "video/mp4",
};

export function detectFormat(filePath: string): string {
  const ext = path.extname(filePath).slice(1).toLowerCase();
  const mime = EXT_TO_MIME[ext] ?? EXTRA_MAPPINGS[ext] ?? "application/octet-stream";
  return MIME_ALIASES[mime] ?? mime;
}

export function resolveFormat(formatOrExt: string): string {
  // Already a MIME type — resolve aliases first
  if (formatOrExt.includes("/")) {
    return MIME_ALIASES[formatOrExt] ?? formatOrExt;
  }
  // Extension / alias lookup — prefer output-capable formats
  const ext = formatOrExt.toLowerCase().replace(/^\./, "");
  return OUTPUT_ALIASES[ext] ?? EXT_TO_OUTPUT_MIME[ext] ?? EXT_TO_MIME[ext] ?? EXTRA_MAPPINGS[ext] ?? formatOrExt;
}
