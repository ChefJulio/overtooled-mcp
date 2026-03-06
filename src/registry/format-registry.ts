// ---------------------------------------------------------------------------
// File Converter — Format Registry (ported from Overtooled)
// Single source of truth for all supported formats, conversion paths, and options.
// ---------------------------------------------------------------------------

import type { FormatEntry, FormatOption } from "./types.js";

export const CATEGORIES: Record<string, { label: string; order: number }> = {
  image:    { label: "Image", order: 0 },
  audio:    { label: "Audio", order: 1 },
  video:    { label: "Video", order: 2 },
  text:     { label: "Text / Data", order: 3 },
  document: { label: "Document", order: 4 },
};

const VIDEO_EXTRA_OPTIONS: FormatOption[] = [
  { name: "maxHeight", label: "Max resolution", type: "select", default: "original",
    options: [
      { label: "Original", value: "original" },
      { label: "4K (2160p)", value: "2160" },
      { label: "QHD (1440p)", value: "1440" },
      { label: "1080p", value: "1080" },
      { label: "720p", value: "720" },
      { label: "480p", value: "480" },
      { label: "360p", value: "360" },
    ] },
  { name: "preset", label: "Encoding speed", type: "select", default: "fast",
    options: [
      { label: "Ultrafast", value: "ultrafast" },
      { label: "Fast", value: "fast" },
      { label: "Medium (balanced)", value: "medium" },
      { label: "Slow (best compression)", value: "slow" },
    ] },
  { name: "stripAudio", label: "Audio track", type: "select", default: "keep",
    options: [
      { label: "Keep audio", value: "keep" },
      { label: "Remove audio", value: "strip" },
    ] },
];

export const FORMATS: Record<string, FormatEntry> = {
  // --- Image ---
  "image/png":     { ext: "png",  label: "PNG",  category: "image", canInput: true, canOutput: true },
  "image/jpeg":    { ext: "jpg",  label: "JPEG", category: "image", canInput: true, canOutput: true,
    options: [{ name: "quality", label: "Quality", type: "number", default: 92, min: 1, max: 100 }] },
  "image/webp":    { ext: "webp", label: "WebP", category: "image", canInput: true, canOutput: true,
    options: [{ name: "quality", label: "Quality", type: "number", default: 80, min: 1, max: 100 }] },
  "image/gif":     { ext: "gif",  label: "GIF",  category: "image", canInput: true, canOutput: false },
  "image/bmp":     { ext: "bmp",  label: "BMP",  category: "image", canInput: true, canOutput: false },
  "image/svg+xml": { ext: "svg",  label: "SVG",  category: "image", canInput: true, canOutput: false },
  "image/heic":    { ext: "heic", label: "HEIC", category: "image", canInput: true, canOutput: false },
  "image/heif":    { ext: "heif", label: "HEIF", category: "image", canInput: true, canOutput: false },
  "image/tiff":    { ext: "tiff", label: "TIFF", category: "image", canInput: true, canOutput: true },

  // --- Audio ---
  "audio/wav":  { ext: "wav", label: "WAV", category: "audio", canInput: true, canOutput: true,
    options: [{ name: "bitDepth", label: "Bit Depth", type: "select", default: "16",
      options: [{ label: "16-bit PCM", value: "16" }, { label: "24-bit PCM", value: "24" }, { label: "32-bit Float", value: "32" }] }] },
  "audio/mp3":  { ext: "mp3", label: "MP3", category: "audio", canInput: true, canOutput: true,
    options: [{ name: "bitrate", label: "Bitrate", type: "select", default: "192",
      options: [{ label: "128 kbps", value: "128" }, { label: "192 kbps", value: "192" }, { label: "256 kbps", value: "256" }, { label: "320 kbps", value: "320" }] }] },
  "audio/flac": { ext: "flac", label: "FLAC", category: "audio", canInput: true, canOutput: true,
    options: [{ name: "compressionLevel", label: "Compression", type: "number", default: 5, min: 0, max: 8, step: 1 }] },
  "audio/ogg":  { ext: "ogg", label: "OGG (Vorbis)", category: "audio", canInput: true, canOutput: false },
  "audio/aac":  { ext: "aac", label: "AAC", category: "audio", canInput: true, canOutput: true,
    options: [{ name: "bitrate", label: "Bitrate", type: "select", default: "192",
      options: [{ label: "128 kbps", value: "128" }, { label: "192 kbps", value: "192" }, { label: "256 kbps", value: "256" }, { label: "320 kbps", value: "320" }] }] },
  "audio/m4a":  { ext: "m4a", label: "M4A (AAC)", category: "audio", canInput: true, canOutput: true,
    options: [{ name: "bitrate", label: "Bitrate", type: "select", default: "192",
      options: [{ label: "128 kbps", value: "128" }, { label: "192 kbps", value: "192" }, { label: "256 kbps", value: "256" }, { label: "320 kbps", value: "320" }] }] },
  "audio/opus": { ext: "ogg", label: "Opus", category: "audio", canInput: true, canOutput: true,
    options: [{ name: "bitrate", label: "Bitrate", type: "select", default: "128",
      options: [{ label: "64 kbps", value: "64" }, { label: "128 kbps", value: "128" }, { label: "192 kbps", value: "192" }, { label: "256 kbps", value: "256" }] }] },
  "audio/aiff": { ext: "aiff", label: "AIFF", category: "audio", canInput: true, canOutput: true,
    options: [{ name: "bitDepth", label: "Bit Depth", type: "select", default: "16",
      options: [{ label: "16-bit PCM", value: "16" }, { label: "24-bit PCM", value: "24" }, { label: "32-bit Float", value: "32" }] }] },

  // --- Video ---
  "video/mp4":        { ext: "mp4",  label: "MP4",     category: "video", canInput: true, canOutput: true,
    options: [{ name: "crf", label: "Quality", type: "number", default: 28, min: 0, max: 51, step: 1 }, ...VIDEO_EXTRA_OPTIONS] },
  "video/webm":       { ext: "webm", label: "WebM",    category: "video", canInput: true, canOutput: true,
    options: [{ name: "crf", label: "Quality", type: "number", default: 32, min: 0, max: 63, step: 1 }, ...VIDEO_EXTRA_OPTIONS] },
  "video/quicktime":  { ext: "mov",  label: "MOV",     category: "video", canInput: true, canOutput: true,
    options: [{ name: "crf", label: "Quality", type: "number", default: 28, min: 0, max: 51, step: 1 }, ...VIDEO_EXTRA_OPTIONS] },
  "video/x-msvideo":  { ext: "avi",  label: "AVI",     category: "video", canInput: true, canOutput: false },
  "video/x-matroska": { ext: "mkv",  label: "MKV",     category: "video", canInput: true, canOutput: true,
    options: [{ name: "crf", label: "Quality", type: "number", default: 28, min: 0, max: 51, step: 1 }, ...VIDEO_EXTRA_OPTIONS] },
  "video/mp2t":       { ext: "ts",   label: "MPEG-TS", category: "video", canInput: true, canOutput: true,
    options: [{ name: "crf", label: "Quality", type: "number", default: 28, min: 0, max: 51, step: 1 }, ...VIDEO_EXTRA_OPTIONS] },
  "video/gif":        { ext: "gif",  label: "GIF (animated)", category: "video", canInput: false, canOutput: true,
    options: [
      { name: "fps", label: "Frame rate", type: "number", default: 10, min: 5, max: 30, step: 1 },
      { name: "maxHeight", label: "Max height", type: "select", default: "480",
        options: [{ label: "Original", value: "original" }, { label: "720p", value: "720" }, { label: "480p", value: "480" }, { label: "360p", value: "360" }, { label: "240p", value: "240" }] },
    ] },

  // --- Structured data ---
  "text/json":     { ext: "json", label: "JSON", category: "text", canInput: true, canOutput: true,
    options: [{ name: "indent", label: "Indent spaces", type: "number", default: 2, min: 0, max: 8, step: 1 }] },
  "text/csv":      { ext: "csv",  label: "CSV",  category: "text", canInput: true, canOutput: true,
    options: [{ name: "delimiter", label: "Delimiter", type: "select", default: ",",
      options: [{ label: "Comma (,)", value: "," }, { label: "Semicolon (;)", value: ";" }, { label: "Pipe (|)", value: "|" }] }] },
  "text/tsv":      { ext: "tsv",  label: "TSV",  category: "text", canInput: true, canOutput: true },
  "text/xml":      { ext: "xml",  label: "XML",  category: "text", canInput: true, canOutput: true,
    options: [{ name: "indent", label: "Indent spaces", type: "number", default: 2, min: 0, max: 8, step: 1 }] },
  "text/yaml":     { ext: "yaml", label: "YAML", category: "text", canInput: true, canOutput: true },
  "text/toml":     { ext: "toml", label: "TOML", category: "text", canInput: true, canOutput: true },
  "text/ini":      { ext: "ini",  label: "INI",  category: "text", canInput: true, canOutput: true },
  "text/sql":      { ext: "sql",  label: "SQL",  category: "text", canInput: false, canOutput: true,
    options: [
      { name: "tableName", label: "Table name", type: "string", default: "data" },
      { name: "dialect", label: "Dialect", type: "select", default: "insert",
        options: [{ label: "INSERT only", value: "insert" }, { label: "CREATE + INSERT", value: "create-insert" }] },
    ] },
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet":
    { ext: "xlsx", label: "Excel (XLSX)", category: "text", canInput: true, canOutput: true,
      options: [{ name: "sheetName", label: "Sheet name", type: "string", default: "Sheet1" }] },

  // --- Markup ---
  "text/markdown":  { ext: "md",   label: "Markdown",   category: "text", canInput: true, canOutput: true },
  "text/html":      { ext: "html", label: "HTML",        category: "text", canInput: true, canOutput: true },
  "text/plain":     { ext: "txt",  label: "Plain Text",  category: "text", canInput: true, canOutput: true },

  // --- Document ---
  "application/pdf": { ext: "pdf", label: "PDF", category: "document", canInput: true, canOutput: true,
    options: [
      { name: "pageSize", label: "Page size", type: "select", default: "a4",
        options: [{ label: "A4", value: "a4" }, { label: "Letter", value: "letter" }, { label: "Legal", value: "legal" }] },
      { name: "orientation", label: "Orientation", type: "select", default: "portrait",
        options: [{ label: "Portrait", value: "portrait" }, { label: "Landscape", value: "landscape" }] },
      { name: "margin", label: "Margin", type: "select", default: "10",
        options: [{ label: "None", value: "0" }, { label: "Small (5mm)", value: "5" }, { label: "Medium (10mm)", value: "10" }, { label: "Large (20mm)", value: "20" }] },
    ] },
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document":
    { ext: "docx", label: "DOCX (Word)", category: "document", canInput: true, canOutput: false },
  "application/vnd.openxmlformats-officedocument.presentationml.presentation":
    { ext: "pptx", label: "PPTX (PowerPoint)", category: "document", canInput: true, canOutput: false },
  "application/vnd.oasis.opendocument.text":
    { ext: "odt", label: "ODT", category: "document", canInput: true, canOutput: false },
  "application/vnd.oasis.opendocument.presentation":
    { ext: "odp", label: "ODP", category: "document", canInput: true, canOutput: false },
  "application/vnd.oasis.opendocument.spreadsheet":
    { ext: "ods", label: "ODS", category: "document", canInput: true, canOutput: false },
  "application/rtf":
    { ext: "rtf", label: "RTF", category: "document", canInput: true, canOutput: false },
};

// ---------------------------------------------------------------------------
// Conversion matrix
// ---------------------------------------------------------------------------

const IMAGE_INPUTS  = ["image/png", "image/jpeg", "image/webp", "image/gif", "image/bmp", "image/svg+xml", "image/heic", "image/heif", "image/tiff"];
const IMAGE_OUTPUTS = ["image/png", "image/jpeg", "image/webp", "image/tiff"];

const AUDIO_INPUTS  = ["audio/wav", "audio/mp3", "audio/flac", "audio/ogg", "audio/aac", "audio/m4a", "audio/opus", "audio/aiff"];
const AUDIO_OUTPUTS = ["audio/wav", "audio/mp3", "audio/flac", "audio/aac", "audio/m4a", "audio/opus", "audio/aiff"];

const VIDEO_INPUTS  = ["video/mp4", "video/webm", "video/quicktime", "video/x-msvideo", "video/x-matroska", "video/mp2t"];
const VIDEO_OUTPUTS = ["video/mp4", "video/webm", "video/quicktime", "video/x-matroska", "video/mp2t", "video/gif"];

const XLSX_MIME = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
const STRUCTURED_KEYS = ["text/json", "text/csv", "text/tsv", "text/xml", "text/yaml", "text/toml", "text/ini", XLSX_MIME];
const STRUCTURED_OUTPUTS = [...STRUCTURED_KEYS, "text/sql"];

const PDF_MIME = "application/pdf";
const DOCUMENT_INPUTS = [
  PDF_MIME,
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  "application/vnd.oasis.opendocument.text",
  "application/vnd.oasis.opendocument.presentation",
  "application/vnd.oasis.opendocument.spreadsheet",
  "application/rtf",
];

export const CONVERSION_MAP: Record<string, string[]> = {};

IMAGE_INPUTS.forEach(src => {
  CONVERSION_MAP[src] = IMAGE_OUTPUTS.filter(t => t !== src);
});

AUDIO_INPUTS.forEach(src => {
  CONVERSION_MAP[src] = [...AUDIO_OUTPUTS];
});

VIDEO_INPUTS.forEach(src => {
  CONVERSION_MAP[src] = [...VIDEO_OUTPUTS];
});

STRUCTURED_KEYS.forEach(src => {
  CONVERSION_MAP[src] = STRUCTURED_OUTPUTS.filter(t => t !== src);
});

CONVERSION_MAP["text/markdown"] = ["text/html", "text/plain"];
CONVERSION_MAP["text/html"]     = ["text/markdown", "text/plain"];

STRUCTURED_KEYS.forEach(src => {
  if (!CONVERSION_MAP[src].includes("text/plain")) {
    CONVERSION_MAP[src].push("text/plain");
  }
});

[...IMAGE_INPUTS, ...STRUCTURED_KEYS, "text/markdown", "text/html", "text/plain"].forEach(src => {
  if (!CONVERSION_MAP[src]) CONVERSION_MAP[src] = [];
  if (!CONVERSION_MAP[src].includes(PDF_MIME)) CONVERSION_MAP[src].push(PDF_MIME);
});

DOCUMENT_INPUTS.forEach(src => {
  if (src === PDF_MIME) return;
  CONVERSION_MAP[src] = [PDF_MIME];
});

CONVERSION_MAP[PDF_MIME] = [...IMAGE_OUTPUTS, "text/plain"];

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

export function getOutputFormats(inputFormat: string): (FormatEntry & { key: string })[] {
  const targets = CONVERSION_MAP[inputFormat];
  if (!targets) return [];
  return targets
    .filter(key => FORMATS[key]?.canOutput)
    .map(key => ({ key, ...FORMATS[key] }));
}

export function getCategory(mime: string): string | null {
  return FORMATS[mime]?.category || null;
}

export function buildOutputFilename(originalName: string, targetMime: string): string {
  const fmt = FORMATS[targetMime];
  const ext = fmt?.ext || "bin";
  const base = originalName ? originalName.replace(/\.[^.]+$/, "") : "converted";
  return `${base}.${ext}`;
}

export function getDefaultOptions(formatKey: string): Record<string, string | number | boolean> {
  const fmt = FORMATS[formatKey];
  if (!fmt?.options) return {};
  const defaults: Record<string, string | number | boolean> = {};
  for (const opt of fmt.options) {
    defaults[opt.name] = opt.default;
  }
  return defaults;
}

export function canConvert(inputFormat: string, outputFormat: string): boolean {
  const targets = CONVERSION_MAP[inputFormat];
  return targets ? targets.includes(outputFormat) : false;
}
