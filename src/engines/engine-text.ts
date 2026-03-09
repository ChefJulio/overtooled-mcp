// ---------------------------------------------------------------------------
// File Converter — Text / Data Engine (Node.js port)
// Converts between structured data formats using JS objects as intermediate.
// Markup conversions (Markdown <-> HTML <-> Plain Text) handled as string transforms.
// ---------------------------------------------------------------------------

import { readFile } from "node:fs/promises";
import path from "node:path";
import { buildOutputFilename } from "../registry/format-registry.js";
import type { ConversionOptions } from "../registry/types.js";

// ---------------------------------------------------------------------------
// Lazy-loaded heavy libraries
// ---------------------------------------------------------------------------

let _yaml: typeof import("js-yaml") | null = null;
async function getYaml() {
  if (!_yaml) _yaml = await import("js-yaml");
  return _yaml;
}

let _toml: typeof import("smol-toml") | null = null;
async function getToml() {
  if (!_toml) _toml = await import("smol-toml");
  return _toml;
}

let _xlsx: typeof import("xlsx") | null = null;
async function getXlsx() {
  if (!_xlsx) _xlsx = await import("xlsx");
  return _xlsx;
}

let _xmlParser: typeof import("fast-xml-parser") | null = null;
async function getXmlParser() {
  if (!_xmlParser) _xmlParser = await import("fast-xml-parser");
  return _xmlParser;
}

const XLSX_MIME = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

export async function convert(
  inputPath: string,
  inputFormat: string,
  outputFormat: string,
  options: ConversionOptions = {}
): Promise<{ data: Buffer; filename: string; metadata: Record<string, unknown> }> {
  const originalName = path.basename(inputPath);
  const isXlsxInput = inputFormat === XLSX_MIME;

  // Markup-to-markup conversions (string transforms, no structured parsing)
  if (!isXlsxInput && isMarkupConversion(inputFormat, outputFormat)) {
    const text = await readFile(inputPath, "utf-8");
    const result = convertMarkup(text, inputFormat, outputFormat);
    const buf = Buffer.from(result, "utf-8");
    return {
      data: buf,
      filename: buildOutputFilename(originalName, outputFormat),
      metadata: { originalSize: (await readFile(inputPath)).length, convertedSize: buf.length },
    };
  }

  // Parse input to JS objects
  let data: unknown;
  const rawBuf = await readFile(inputPath);

  if (isXlsxInput) {
    data = await parseXlsx(rawBuf);
  } else {
    const text = rawBuf.toString("utf-8");

    // Plain text output from structured data
    if (outputFormat === "text/plain" && !isMarkupFormat(inputFormat)) {
      data = await parseToJS(text, inputFormat, options);
      const result = JSON.stringify(data, null, 2);
      const buf = Buffer.from(result, "utf-8");
      return {
        data: buf,
        filename: buildOutputFilename(originalName, outputFormat),
        metadata: { originalSize: rawBuf.length, convertedSize: buf.length },
      };
    }

    data = await parseToJS(text, inputFormat, options);
  }

  // XLSX output is binary
  if (outputFormat === XLSX_MIME) {
    const buf = await serializeXlsx(data, options);
    return {
      data: buf,
      filename: buildOutputFilename(originalName, outputFormat),
      metadata: { originalSize: rawBuf.length, convertedSize: buf.length, rowCount: Array.isArray(data) ? data.length : undefined },
    };
  }

  // Structured data <-> structured data
  const result = await serializeFromJS(data, outputFormat, options);
  const buf = Buffer.from(result, "utf-8");

  return {
    data: buf,
    filename: buildOutputFilename(originalName, outputFormat),
    metadata: {
      originalSize: rawBuf.length,
      convertedSize: buf.length,
      rowCount: Array.isArray(data) ? data.length : undefined,
    },
  };
}

// ---------------------------------------------------------------------------
// Parsers: text -> JS object/array
// ---------------------------------------------------------------------------

export async function parseToJS(text: string, format: string, options: ConversionOptions = {}): Promise<unknown> {
  switch (format) {
    case "text/json":
      return JSON.parse(text);

    case "text/csv":
      return parseCSV(text, (options.delimiter as string) || ",");

    case "text/tsv":
      return parseCSV(text, "\t");

    case "text/xml":
      return parseXML(text);

    case "text/yaml": {
      const yaml = await getYaml();
      return yaml.load(text);
    }

    case "text/toml": {
      const toml = await getToml();
      return toml.parse(text);
    }

    case "text/ini":
      return parseINI(text);

    default:
      throw new Error(`No parser for format: ${format}`);
  }
}

// ---------------------------------------------------------------------------
// Serializers: JS object/array -> output string
// ---------------------------------------------------------------------------

async function serializeFromJS(data: unknown, format: string, options: ConversionOptions = {}): Promise<string> {
  switch (format) {
    case "text/json":
      return JSON.stringify(data, null, (options.indent as number) ?? 2);

    case "text/csv":
      return serializeCSV(data, (options.delimiter as string) || ",");

    case "text/tsv":
      return serializeCSV(data, "\t");

    case "text/xml":
      return serializeXML(data, (options.indent as number) ?? 2);

    case "text/yaml": {
      const yaml = await getYaml();
      return yaml.dump(data, { indent: 2, lineWidth: 120, noRefs: true });
    }

    case "text/toml": {
      const toml = await getToml();
      const toSerialize = normalizeForToml(data);
      return toml.stringify(toSerialize as Record<string, unknown>);
    }

    case "text/ini":
      return serializeINI(data as Record<string, unknown>);

    case "text/sql":
      return serializeSQL(data, (options.tableName as string) || "data", (options.dialect as string) || "insert");

    case "text/html":
      return markdownToHtml(typeof data === "string" ? data : JSON.stringify(data, null, 2));

    case "text/markdown":
      return htmlToMarkdown(typeof data === "string" ? data : JSON.stringify(data, null, 2));

    case "text/plain":
      return typeof data === "string" ? data : JSON.stringify(data, null, 2);

    default:
      throw new Error(`No serializer for format: ${format}`);
  }
}

// ---------------------------------------------------------------------------
// CSV / TSV
// ---------------------------------------------------------------------------

function escapeCSVField(val: unknown, delimiter: string): string {
  if (val === null || val === undefined) return "";
  const str = typeof val === "object" ? JSON.stringify(val) : String(val);
  if (str.includes(delimiter) || str.includes('"') || str.includes("\n")) {
    return '"' + str.replace(/"/g, '""') + '"';
  }
  return str;
}

function parseLine(line: string, delimiter: string): string[] {
  const fields: string[] = [];
  let current = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"' && line[i + 1] === '"') { current += '"'; i++; }
      else if (ch === '"') inQuotes = false;
      else current += ch;
    } else {
      if (ch === '"') inQuotes = true;
      else if (ch === delimiter) { fields.push(current); current = ""; }
      else current += ch;
    }
  }
  fields.push(current);
  return fields;
}

function parseCSV(text: string, delimiter: string): Record<string, unknown>[] {
  const lines = text.replace(/\r\n/g, "\n").replace(/\r/g, "\n").split("\n").filter(l => l.trim());
  if (lines.length < 1) throw new Error("CSV/TSV must have at least a header row");
  const headers = parseLine(lines[0], delimiter);
  if (lines.length < 2) return [];
  return lines.slice(1).map(line => {
    const values = parseLine(line, delimiter);
    const obj: Record<string, unknown> = {};
    headers.forEach((h, i) => {
      let val: unknown = values[i] ?? "";
      if (val === "true") val = true;
      else if (val === "false") val = false;
      else if (val === "null" || val === "") val = null;
      else if (!isNaN(val as number) && (val as string).trim() !== "") val = Number(val);
      obj[h.trim()] = val;
    });
    return obj;
  });
}

function serializeCSV(data: unknown, delimiter: string): string {
  const arr = Array.isArray(data) ? data : [data];
  if (arr.length === 0) return "";
  const keys = [...new Set(arr.flatMap(obj => Object.keys(obj as Record<string, unknown>)))];
  const header = keys.map(k => escapeCSVField(k, delimiter)).join(delimiter);
  const rows = arr.map(obj => keys.map(k => escapeCSVField((obj as Record<string, unknown>)[k], delimiter)).join(delimiter));
  return [header, ...rows].join("\n");
}

// ---------------------------------------------------------------------------
// XML (fast-xml-parser for Node)
// ---------------------------------------------------------------------------

async function parseXML(text: string): Promise<unknown> {
  const { XMLParser } = await getXmlParser();
  const parser = new XMLParser({
    ignoreAttributes: true,
    parseTagValue: true,
    numberParseOptions: { leadingZeros: false, hex: false },
  });
  const result = parser.parse(text);
  // Unwrap root element
  const keys = Object.keys(result);
  // Skip XML declaration if present
  const rootKey = keys.find(k => k !== "?xml") || keys[0];
  return rootKey ? result[rootKey] : result;
}

function serializeXML(data: unknown, indent: number = 2): string {
  const rootName = "root";
  const inner = jsToXML(data, indent, 1, "item");
  if (indent > 0) {
    return `<?xml version="1.0" encoding="UTF-8"?>\n<${rootName}>\n${inner}</${rootName}>\n`;
  }
  return `<?xml version="1.0" encoding="UTF-8"?><${rootName}>${inner}</${rootName}>`;
}

function jsToXML(data: unknown, indent: number, depth: number, defaultTag: string): string {
  const pad = indent > 0 ? " ".repeat(indent * depth) : "";
  const nl = indent > 0 ? "\n" : "";

  if (Array.isArray(data)) {
    return data.map(item => {
      const inner = jsToXML(item, indent, depth + 1, defaultTag);
      if (typeof item === "object" && item !== null && !Array.isArray(item)) {
        return `${pad}<${defaultTag}>${nl}${inner}${pad}</${defaultTag}>${nl}`;
      }
      return `${pad}<${defaultTag}>${escapeXML(String(item ?? ""))}</${defaultTag}>${nl}`;
    }).join("");
  }

  if (typeof data === "object" && data !== null) {
    return Object.entries(data as Record<string, unknown>).map(([key, val]) => {
      const tag = sanitizeXMLTag(key);
      if (val === null || val === undefined) {
        return `${pad}<${tag}/>${nl}`;
      }
      if (typeof val === "object") {
        const inner = jsToXML(val, indent, depth + 1, "item");
        return `${pad}<${tag}>${nl}${inner}${pad}</${tag}>${nl}`;
      }
      return `${pad}<${tag}>${escapeXML(String(val))}</${tag}>${nl}`;
    }).join("");
  }

  return escapeXML(String(data ?? ""));
}

function escapeXML(str: string): string {
  return str.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;").replace(/'/g, "&apos;");
}

function sanitizeXMLTag(name: string): string {
  let tag = name.replace(/[^a-zA-Z0-9_.-]/g, "_");
  if (/^[^a-zA-Z_]/.test(tag)) tag = "_" + tag;
  return tag;
}

// ---------------------------------------------------------------------------
// INI
// ---------------------------------------------------------------------------

function parseINI(text: string): Record<string, unknown> {
  const result: Record<string, unknown> = {};
  let currentSection: string | null = null;
  for (const raw of text.split("\n")) {
    const line = raw.trim();
    if (!line || line.startsWith("#") || line.startsWith(";")) continue;
    const sectionMatch = line.match(/^\[(.+)\]$/);
    if (sectionMatch) {
      currentSection = sectionMatch[1].trim();
      if (!result[currentSection]) result[currentSection] = {};
      continue;
    }
    const eqIdx = line.indexOf("=");
    if (eqIdx === -1) continue;
    const key = line.slice(0, eqIdx).trim();
    let val: unknown = line.slice(eqIdx + 1).trim();
    if (val === "true") val = true;
    else if (val === "false") val = false;
    else if (val === "null") val = null;
    else if (!isNaN(val as number) && (val as string) !== "") val = Number(val);

    if (currentSection) {
      (result[currentSection] as Record<string, unknown>)[key] = val;
    } else {
      result[key] = val;
    }
  }
  return result;
}

function serializeINI(data: Record<string, unknown>): string {
  const lines: string[] = [];
  const topLevel: Record<string, unknown> = {};
  const sections: Record<string, Record<string, unknown>> = {};

  for (const [key, val] of Object.entries(data)) {
    if (typeof val === "object" && val !== null && !Array.isArray(val)) {
      sections[key] = val as Record<string, unknown>;
    } else {
      topLevel[key] = val;
    }
  }

  for (const [key, val] of Object.entries(topLevel)) {
    lines.push(`${key} = ${val ?? ""}`);
  }
  if (Object.keys(topLevel).length > 0 && Object.keys(sections).length > 0) {
    lines.push("");
  }

  for (const [section, entries] of Object.entries(sections)) {
    lines.push(`[${section}]`);
    for (const [key, val] of Object.entries(entries)) {
      lines.push(`${key} = ${val ?? ""}`);
    }
    lines.push("");
  }

  return lines.join("\n");
}

// ---------------------------------------------------------------------------
// SQL
// ---------------------------------------------------------------------------

function serializeSQL(data: unknown, tableName: string, dialect: string): string {
  const arr = Array.isArray(data) ? data : [data];
  if (arr.length === 0) return `-- No data to convert\n`;

  const keys = [...new Set(arr.flatMap(obj => Object.keys(obj as Record<string, unknown>)))];
  const safeTable = tableName.replace(/[^a-zA-Z0-9_]/g, "_");
  const lines: string[] = [];

  if (dialect === "create-insert") {
    const colDefs = keys.map(k => {
      const sample = arr.find(r => (r as Record<string, unknown>)[k] !== null && (r as Record<string, unknown>)[k] !== undefined)?.[k as keyof typeof arr[0]];
      let type = "TEXT";
      if (typeof sample === "number") type = Number.isInteger(sample) ? "INTEGER" : "REAL";
      else if (typeof sample === "boolean") type = "BOOLEAN";
      return `  ${escapeIdent(k)} ${type}`;
    });
    lines.push(`CREATE TABLE ${escapeIdent(safeTable)} (`);
    lines.push(colDefs.join(",\n"));
    lines.push(`);\n`);
  }

  for (const row of arr) {
    const vals = keys.map(k => sqlValue((row as Record<string, unknown>)[k]));
    lines.push(
      `INSERT INTO ${escapeIdent(safeTable)} (${keys.map(escapeIdent).join(", ")}) VALUES (${vals.join(", ")});`
    );
  }

  return lines.join("\n") + "\n";
}

function escapeIdent(name: string): string {
  return '"' + name.replace(/"/g, '""') + '"';
}

function sqlValue(val: unknown): string {
  if (val === null || val === undefined) return "NULL";
  if (typeof val === "number") return String(val);
  if (typeof val === "boolean") return val ? "TRUE" : "FALSE";
  if (typeof val === "object") return "'" + JSON.stringify(val).replace(/'/g, "''") + "'";
  return "'" + String(val).replace(/'/g, "''") + "'";
}

// ---------------------------------------------------------------------------
// XLSX (SheetJS)
// ---------------------------------------------------------------------------

async function parseXlsx(buf: Buffer): Promise<unknown[]> {
  const XLSX = await getXlsx();
  const wb = XLSX.read(buf, { type: "buffer" });
  const sheetName = wb.SheetNames[0];
  if (!sheetName) throw new Error("XLSX workbook has no sheets");
  return XLSX.utils.sheet_to_json(wb.Sheets[sheetName]);
}

async function serializeXlsx(data: unknown, options: ConversionOptions = {}): Promise<Buffer> {
  const XLSX = await getXlsx();
  const arr = Array.isArray(data) ? data : [data];
  const ws = XLSX.utils.json_to_sheet(arr);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, (options.sheetName as string) || "Sheet1");
  const out = XLSX.write(wb, { type: "buffer", bookType: "xlsx" });
  return Buffer.from(out);
}

// ---------------------------------------------------------------------------
// TOML normalization
// ---------------------------------------------------------------------------

function normalizeForToml(data: unknown): Record<string, unknown> {
  if (Array.isArray(data)) {
    return { items: data };
  }
  return data as Record<string, unknown>;
}

// ---------------------------------------------------------------------------
// Markup conversions
// ---------------------------------------------------------------------------

const MARKUP_FORMATS = new Set(["text/markdown", "text/html", "text/plain"]);

function isMarkupFormat(fmt: string): boolean {
  return MARKUP_FORMATS.has(fmt);
}

function isMarkupConversion(input: string, output: string): boolean {
  return isMarkupFormat(input) && isMarkupFormat(output);
}

function convertMarkup(text: string, inputFormat: string, outputFormat: string): string {
  if (inputFormat === "text/markdown" && outputFormat === "text/html") return markdownToHtml(text);
  if (inputFormat === "text/markdown" && outputFormat === "text/plain") return stripMarkdown(text);
  if (inputFormat === "text/html" && outputFormat === "text/plain") return stripHtml(text);
  if (inputFormat === "text/html" && outputFormat === "text/markdown") return htmlToMarkdown(text);
  return text;
}

function markdownToHtml(md: string): string {
  let html = md;
  html = html.replace(/```(\w*)\n([\s\S]*?)```/g, '<pre><code class="language-$1">$2</code></pre>');
  html = html.replace(/`([^`]+)`/g, "<code>$1</code>");
  html = html.replace(/^###### (.+)$/gm, "<h6>$1</h6>");
  html = html.replace(/^##### (.+)$/gm, "<h5>$1</h5>");
  html = html.replace(/^#### (.+)$/gm, "<h4>$1</h4>");
  html = html.replace(/^### (.+)$/gm, "<h3>$1</h3>");
  html = html.replace(/^## (.+)$/gm, "<h2>$1</h2>");
  html = html.replace(/^# (.+)$/gm, "<h1>$1</h1>");
  html = html.replace(/\*\*\*(.+?)\*\*\*/g, "<strong><em>$1</em></strong>");
  html = html.replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>");
  html = html.replace(/\*(.+?)\*/g, "<em>$1</em>");
  html = html.replace(/~~(.+?)~~/g, "<del>$1</del>");
  html = html.replace(/^> (.+)$/gm, "<blockquote>$1</blockquote>");
  html = html.replace(/^[-*] (.+)$/gm, "<li>$1</li>");
  html = html.replace(/^\d+\. (.+)$/gm, "<li>$1</li>");
  html = html.replace(/!\[([^\]]*)\]\(([^)]+)\)/g, '<img src="$2" alt="$1" />');
  html = html.replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2">$1</a>');
  html = html.replace(/^---$/gm, "<hr />");
  html = html.replace(/\n\n/g, "</p><p>");
  html = html.replace(/\n/g, "<br>");
  if (!html.startsWith("<")) html = "<p>" + html + "</p>";
  return html;
}

function stripMarkdown(md: string): string {
  let text = md;
  text = text.replace(/```(\w*)\n([\s\S]*?)```/g, "$2");
  text = text.replace(/`([^`]+)`/g, "$1");
  text = text.replace(/^#{1,6}\s+/gm, "");
  text = text.replace(/\*\*\*(.+?)\*\*\*/g, "$1");
  text = text.replace(/\*\*(.+?)\*\*/g, "$1");
  text = text.replace(/\*(.+?)\*/g, "$1");
  text = text.replace(/~~(.+?)~~/g, "$1");
  text = text.replace(/^>\s+/gm, "");
  text = text.replace(/^[-*]\s+/gm, "");
  text = text.replace(/^\d+\.\s+/gm, "");
  text = text.replace(/!\[([^\]]*)\]\([^)]+\)/g, "$1");
  text = text.replace(/\[([^\]]+)\]\([^)]+\)/g, "$1");
  text = text.replace(/^---$/gm, "");
  return text.trim();
}

function stripHtml(html: string): string {
  // Node-compatible HTML stripping (no DOMParser)
  return html
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/p>/gi, "\n\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, " ")
    .trim();
}

function htmlToMarkdown(html: string): string {
  let md = html;
  md = md.replace(/<h1[^>]*>(.*?)<\/h1>/gi, "# $1\n");
  md = md.replace(/<h2[^>]*>(.*?)<\/h2>/gi, "## $1\n");
  md = md.replace(/<h3[^>]*>(.*?)<\/h3>/gi, "### $1\n");
  md = md.replace(/<h4[^>]*>(.*?)<\/h4>/gi, "#### $1\n");
  md = md.replace(/<h5[^>]*>(.*?)<\/h5>/gi, "##### $1\n");
  md = md.replace(/<h6[^>]*>(.*?)<\/h6>/gi, "###### $1\n");
  md = md.replace(/<strong[^>]*>(.*?)<\/strong>/gi, "**$1**");
  md = md.replace(/<b[^>]*>(.*?)<\/b>/gi, "**$1**");
  md = md.replace(/<em[^>]*>(.*?)<\/em>/gi, "*$1*");
  md = md.replace(/<i[^>]*>(.*?)<\/i>/gi, "*$1*");
  md = md.replace(/<del[^>]*>(.*?)<\/del>/gi, "~~$1~~");
  md = md.replace(/<a[^>]*href="([^"]*)"[^>]*>(.*?)<\/a>/gi, "[$2]($1)");
  md = md.replace(/<img[^>]*src="([^"]*)"[^>]*alt="([^"]*)"[^>]*\/?>/gi, "![$2]($1)");
  md = md.replace(/<code[^>]*>(.*?)<\/code>/gi, "`$1`");
  md = md.replace(/<li[^>]*>(.*?)<\/li>/gi, "- $1\n");
  md = md.replace(/<br\s*\/?>/gi, "\n");
  md = md.replace(/<hr\s*\/?>/gi, "---\n");
  md = md.replace(/<blockquote[^>]*>(.*?)<\/blockquote>/gi, "> $1\n");
  md = md.replace(/<p[^>]*>(.*?)<\/p>/gi, "$1\n\n");
  md = md.replace(/<[^>]+>/g, "");
  md = md.replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"');
  return md.trim();
}
