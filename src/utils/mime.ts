// ---------------------------------------------------------------------------
// MIME detection from file extension
// ---------------------------------------------------------------------------

import path from "node:path";
import { FORMATS } from "../registry/format-registry.js";

// Build extension -> MIME lookup from the format registry
const EXT_TO_MIME: Record<string, string> = {};
for (const [mime, fmt] of Object.entries(FORMATS)) {
  if (!EXT_TO_MIME[fmt.ext]) {
    EXT_TO_MIME[fmt.ext] = mime;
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

export function detectFormat(filePath: string): string {
  const ext = path.extname(filePath).slice(1).toLowerCase();
  return EXT_TO_MIME[ext] ?? EXTRA_MAPPINGS[ext] ?? "application/octet-stream";
}

export function resolveFormat(formatOrExt: string): string {
  // Already a MIME type
  if (formatOrExt.includes("/")) {
    return FORMATS[formatOrExt] ? formatOrExt : formatOrExt;
  }
  // Extension lookup
  const ext = formatOrExt.toLowerCase().replace(/^\./, "");
  return EXT_TO_MIME[ext] ?? EXTRA_MAPPINGS[ext] ?? formatOrExt;
}
