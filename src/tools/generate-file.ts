// ---------------------------------------------------------------------------
// MCP Tool: generate_file
// ---------------------------------------------------------------------------

import { z } from "zod";
import { writeFile } from "node:fs/promises";
import { resolve, dirname } from "node:path";
import { stat } from "node:fs/promises";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { validatePath } from "../utils/validate.js";

// ---------------------------------------------------------------------------
// Text generators (ported from Overtooled's lorem-ipsum core tool)
// ---------------------------------------------------------------------------

const LOREM_WORDS = [
  "lorem", "ipsum", "dolor", "sit", "amet", "consectetur", "adipiscing",
  "elit", "sed", "do", "eiusmod", "tempor", "incididunt", "ut", "labore",
  "et", "dolore", "magna", "aliqua", "enim", "ad", "minim", "veniam",
  "quis", "nostrud", "exercitation", "ullamco", "laboris", "nisi",
  "aliquip", "ex", "ea", "commodo", "consequat", "duis", "aute", "irure",
  "in", "reprehenderit", "voluptate", "velit", "esse", "cillum",
  "fugiat", "nulla", "pariatur", "excepteur", "sint", "occaecat",
  "cupidatat", "non", "proident", "sunt", "culpa", "qui", "officia",
  "deserunt", "mollit", "anim", "id", "est", "laborum",
];

const FIRST_SENTENCE =
  "Lorem ipsum dolor sit amet, consectetur adipiscing elit, sed do eiusmod tempor incididunt ut labore et dolore magna aliqua.";

function randomWord(): string {
  return LOREM_WORDS[Math.floor(Math.random() * LOREM_WORDS.length)];
}

function generateSentence(): string {
  const len = 8 + Math.floor(Math.random() * 10);
  const words = Array.from({ length: len }, () => randomWord());
  words[0] = words[0][0].toUpperCase() + words[0].slice(1);
  return words.join(" ") + ".";
}

function generateParagraph(sentences = 4): string {
  return Array.from({ length: sentences }, () => generateSentence()).join(" ");
}

function generateLoremIpsum(
  mode: "paragraphs" | "sentences" | "words",
  count: number,
  startWithLorem: boolean
): string {
  if (mode === "words") {
    return Array.from({ length: count }, () => randomWord()).join(" ");
  }
  if (mode === "sentences") {
    const sentences: string[] = [];
    if (startWithLorem) sentences.push(FIRST_SENTENCE);
    while (sentences.length < count) sentences.push(generateSentence());
    return sentences.join(" ");
  }
  // paragraphs
  const paragraphs: string[] = [];
  if (startWithLorem) {
    paragraphs.push(FIRST_SENTENCE + " " + generateParagraph(3));
  }
  while (paragraphs.length < count) paragraphs.push(generateParagraph());
  return paragraphs.join("\n\n");
}

// ---------------------------------------------------------------------------
// Mock data generator (ported from Overtooled)
// ---------------------------------------------------------------------------

const FIRST_NAMES = [
  "James", "Mary", "Robert", "Patricia", "John", "Jennifer", "Michael",
  "Linda", "David", "Elizabeth", "William", "Barbara", "Richard", "Susan",
  "Joseph", "Jessica", "Thomas", "Sarah", "Daniel", "Karen",
];

const LAST_NAMES = [
  "Smith", "Johnson", "Williams", "Brown", "Jones", "Garcia", "Miller",
  "Davis", "Rodriguez", "Martinez", "Hernandez", "Lopez", "Gonzalez",
  "Wilson", "Anderson", "Thomas", "Taylor", "Moore", "Jackson", "Martin",
];

const COMPANIES = [
  "Acme Corp", "Globex", "Initech", "Soylent Corp", "Hooli",
  "Stark Industries", "Wayne Enterprises", "Cyberdyne", "Tyrell Corp",
  "Umbrella Corp", "Weyland-Yutani", "Aperture Science",
];

const JOB_TITLES = [
  "Software Engineer", "Product Manager", "Designer", "Data Analyst",
  "Marketing Manager", "Sales Rep", "DevOps Engineer", "QA Engineer",
  "HR Manager", "Account Manager", "CTO", "Consultant",
];

const CITIES = [
  "New York", "Los Angeles", "Chicago", "Houston", "Phoenix",
  "San Antonio", "San Diego", "Dallas", "Austin", "Seattle",
];

const STATES = [
  "NY", "CA", "IL", "TX", "AZ", "FL", "OH", "PA", "GA", "WA",
];

const DOMAINS = ["gmail.com", "yahoo.com", "outlook.com", "example.com"];

function pick<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

function randomEmail(first: string, last: string): string {
  return `${first.toLowerCase()}.${last.toLowerCase()}${Math.floor(Math.random() * 100)}@${pick(DOMAINS)}`;
}

function randomPhone(): string {
  const area = 200 + Math.floor(Math.random() * 800);
  const mid = 200 + Math.floor(Math.random() * 800);
  const end = 1000 + Math.floor(Math.random() * 9000);
  return `(${area}) ${mid}-${end}`;
}

function randomZip(): string {
  return String(10000 + Math.floor(Math.random() * 90000));
}

function randomAddress(): string {
  return `${100 + Math.floor(Math.random() * 9900)} ${pick(["Main", "Oak", "Elm", "Maple", "Pine", "Cedar"])} ${pick(["St", "Ave", "Blvd", "Dr", "Ln"])}`;
}

function randomUUID(): string {
  const h = "0123456789abcdef";
  const s = (n: number) =>
    Array.from({ length: n }, () => h[Math.floor(Math.random() * 16)]).join("");
  return `${s(8)}-${s(4)}-4${s(3)}-${h[8 + Math.floor(Math.random() * 4)]}${s(3)}-${s(12)}`;
}

function randomDate(): string {
  const y = 1970 + Math.floor(Math.random() * 56);
  const m = String(1 + Math.floor(Math.random() * 12)).padStart(2, "0");
  const d = String(1 + Math.floor(Math.random() * 28)).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

interface MockRow {
  [key: string]: string | number | boolean;
}

const FIELD_GENERATORS: Record<string, () => string | number | boolean> = {
  firstName: () => pick(FIRST_NAMES),
  lastName: () => pick(LAST_NAMES),
  fullName: () => `${pick(FIRST_NAMES)} ${pick(LAST_NAMES)}`,
  email: () => randomEmail(pick(FIRST_NAMES), pick(LAST_NAMES)),
  phone: () => randomPhone(),
  companyName: () => pick(COMPANIES),
  jobTitle: () => pick(JOB_TITLES),
  city: () => pick(CITIES),
  state: () => pick(STATES),
  zipCode: () => randomZip(),
  streetAddress: () => randomAddress(),
  dateOfBirth: () => randomDate(),
  uuid: () => randomUUID(),
  number: () => Math.floor(Math.random() * 10000),
  boolean: () => Math.random() > 0.5,
};

function generateMockRows(fields: string[], count: number): MockRow[] {
  return Array.from({ length: count }, () => {
    const row: MockRow = {};
    for (const f of fields) {
      const gen = FIELD_GENERATORS[f];
      row[f] = gen ? gen() : `[unknown field: ${f}]`;
    }
    return row;
  });
}

function rowsToCSV(rows: MockRow[], fields: string[]): string {
  const header = fields.join(",");
  const lines = rows.map((r) =>
    fields.map((f) => {
      const v = String(r[f] ?? "");
      return v.includes(",") || v.includes('"') ? `"${v.replace(/"/g, '""')}"` : v;
    }).join(",")
  );
  return [header, ...lines].join("\n");
}

// ---------------------------------------------------------------------------
// WAV encoder (ported from Overtooled's audioProcessor)
// ---------------------------------------------------------------------------

function encodeWav(samples: Float32Array, sampleRate: number, bitDepth: 16 | 24 | 32 = 16): Buffer {
  const numChannels = 1;
  const bytesPerSample = bitDepth / 8;
  const dataLength = samples.length * bytesPerSample;
  const buffer = Buffer.alloc(44 + dataLength);

  // RIFF header
  buffer.write("RIFF", 0);
  buffer.writeUInt32LE(36 + dataLength, 4);
  buffer.write("WAVE", 8);

  // fmt chunk
  buffer.write("fmt ", 12);
  buffer.writeUInt32LE(16, 16);
  buffer.writeUInt16LE(bitDepth === 32 ? 3 : 1, 20); // 3 = IEEE float, 1 = PCM
  buffer.writeUInt16LE(numChannels, 22);
  buffer.writeUInt32LE(sampleRate, 24);
  buffer.writeUInt32LE(sampleRate * numChannels * bytesPerSample, 28);
  buffer.writeUInt16LE(numChannels * bytesPerSample, 32);
  buffer.writeUInt16LE(bitDepth, 34);

  // data chunk
  buffer.write("data", 36);
  buffer.writeUInt32LE(dataLength, 40);

  let offset = 44;
  for (let i = 0; i < samples.length; i++) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    if (bitDepth === 16) {
      buffer.writeInt16LE(Math.round(s * 32767), offset);
    } else if (bitDepth === 24) {
      const val = Math.round(s * 8388607);
      buffer.writeUInt8(val & 0xff, offset);
      buffer.writeUInt8((val >> 8) & 0xff, offset + 1);
      buffer.writeUInt8((val >> 16) & 0xff, offset + 2);
    } else {
      buffer.writeFloatLE(s, offset);
    }
    offset += bytesPerSample;
  }

  return buffer;
}

function generateToneSamples(
  frequency: number,
  duration: number,
  sampleRate: number,
  waveform: "sine" | "square" | "sawtooth" | "triangle"
): Float32Array {
  const length = Math.round(sampleRate * duration);
  const samples = new Float32Array(length);
  for (let i = 0; i < length; i++) {
    const t = i / sampleRate;
    const phase = (t * frequency) % 1;
    switch (waveform) {
      case "sine":
        samples[i] = Math.sin(2 * Math.PI * frequency * t);
        break;
      case "square":
        samples[i] = phase < 0.5 ? 1 : -1;
        break;
      case "sawtooth":
        samples[i] = 2 * phase - 1;
        break;
      case "triangle":
        samples[i] = 4 * Math.abs(phase - 0.5) - 1;
        break;
    }
  }
  return samples;
}

function generateNoiseSamples(duration: number, sampleRate: number): Float32Array {
  const length = Math.round(sampleRate * duration);
  const samples = new Float32Array(length);
  for (let i = 0; i < length; i++) {
    samples[i] = Math.random() * 2 - 1;
  }
  return samples;
}

function generateChirpSamples(duration: number, sampleRate: number): Float32Array {
  const length = Math.round(sampleRate * duration);
  const samples = new Float32Array(length);
  const startFreq = 200;
  const endFreq = 8000;
  for (let i = 0; i < length; i++) {
    const t = i / sampleRate;
    const freq = startFreq * Math.pow(endFreq / startFreq, t / duration);
    samples[i] = Math.sin(2 * Math.PI * freq * t);
  }
  return samples;
}

// ---------------------------------------------------------------------------
// Image generator (uses sharp)
// ---------------------------------------------------------------------------

async function generateImage(
  width: number,
  height: number,
  bgColor: string,
  textColor: string,
  text: string | undefined,
  format: "png" | "jpeg" | "webp",
  quality: number
): Promise<{ buffer: Buffer; size: number }> {
  let sharp: typeof import("sharp");
  try {
    sharp = (await import("sharp")).default;
  } catch {
    throw new Error("Image generation requires 'sharp'. Install with: npm install sharp");
  }

  const displayText = text || `${width}x${height}`;
  const fontSize = Math.max(12, Math.min(width, height) / 10);

  // Create SVG with text overlay
  const escapedText = displayText
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

  const svg = `<svg width="${width}" height="${height}" xmlns="http://www.w3.org/2000/svg">
    <rect width="100%" height="100%" fill="${bgColor}"/>
    <text x="50%" y="50%" font-family="sans-serif" font-size="${fontSize}"
          font-weight="bold" fill="${textColor}" text-anchor="middle"
          dominant-baseline="central">${escapedText}</text>
  </svg>`;

  let pipeline = sharp(Buffer.from(svg)).resize(width, height);

  if (format === "jpeg") {
    pipeline = pipeline.jpeg({ quality });
  } else if (format === "webp") {
    pipeline = pipeline.webp({ quality });
  } else {
    pipeline = pipeline.png();
  }

  const buffer = await pipeline.toBuffer();
  return { buffer, size: buffer.length };
}

// ---------------------------------------------------------------------------
// Video generator (uses ffmpeg)
// ---------------------------------------------------------------------------

async function generateVideo(
  width: number,
  height: number,
  duration: number,
  fps: number,
  bgColor: string,
  textColor: string,
  pattern: "solid" | "counter" | "gradient" | "bars",
  format: "mp4" | "webm",
  outputPath: string
): Promise<{ size: number }> {
  const { findFfmpeg } = await import("../utils/ffmpeg.js");
  const ffmpeg = await findFfmpeg();
  const { execFile } = await import("node:child_process");
  const { promisify } = await import("node:util");
  const exec = promisify(execFile);

  // Ensure dimensions are even (required by H.264/VP9)
  const w = width % 2 === 0 ? width : width + 1;
  const h = height % 2 === 0 ? height : height + 1;

  // Parse hex color to ffmpeg format (0xRRGGBB)
  const bg = bgColor.startsWith("#") ? "0x" + bgColor.slice(1) : bgColor;
  const fg = textColor.startsWith("#") ? "0x" + textColor.slice(1) : textColor;

  let filterComplex: string;

  switch (pattern) {
    case "counter":
      filterComplex = [
        `color=c=${bg}:s=${w}x${h}:r=${fps}:d=${duration}`,
        `drawtext=text='Frame %{frame_num}':fontsize=${Math.max(14, Math.min(w, h) / 10)}:fontcolor=${fg}:x=(w-text_w)/2:y=(h-text_h)/2:start_number=1`,
      ].join(",");
      break;
    case "gradient":
      filterComplex = [
        `color=c=${bg}:s=${w}x${h}:r=${fps}:d=${duration}`,
        `hue=H=t*60`,
        `drawtext=text='${w}x${h}':fontsize=${Math.max(14, Math.min(w, h) / 10)}:fontcolor=white:x=(w-text_w)/2:y=(h-text_h)/2`,
      ].join(",");
      break;
    case "bars":
      filterComplex = [
        `smptebars=s=${w}x${h}:r=${fps}:d=${duration}`,
        `drawtext=text='${w}x${h}':fontsize=${Math.max(14, Math.min(w, h) / 12)}:fontcolor=white:x=(w-text_w)/2:y=h-text_h-10`,
      ].join(",");
      break;
    case "solid":
    default:
      filterComplex = [
        `color=c=${bg}:s=${w}x${h}:r=${fps}:d=${duration}`,
        `drawtext=text='${w}x${h}':fontsize=${Math.max(14, Math.min(w, h) / 10)}:fontcolor=${fg}:x=(w-text_w)/2:y=(h-text_h)/2`,
      ].join(",");
      break;
  }

  const codecArgs = format === "webm"
    ? ["-c:v", "libvpx-vp9", "-crf", "32", "-b:v", "0"]
    : ["-c:v", "libx264", "-crf", "28", "-preset", "fast", "-pix_fmt", "yuv420p"];

  const args = [
    "-y",
    "-f", "lavfi",
    "-i", filterComplex,
    ...codecArgs,
    "-an", // no audio
    "-t", String(duration),
    outputPath,
  ];

  await exec(ffmpeg, args, { timeout: 60_000 });

  const { stat: fsStat } = await import("node:fs/promises");
  const st = await fsStat(outputPath);
  return { size: st.size };
}

// ---------------------------------------------------------------------------
// Validation helpers
// ---------------------------------------------------------------------------

const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;

function validateHexColor(color: string, fallback: string): string {
  return HEX_COLOR_RE.test(color) ? color : fallback;
}

// ---------------------------------------------------------------------------
// Tool registration
// ---------------------------------------------------------------------------

export function registerGenerateFile(server: McpServer) {
  server.tool(
    "generate_file",
    `Generate placeholder and test files from scratch -- no input file needed. All processing is local.

SET 'type' TO ONE OF THESE, then use the parameters listed for that type:

## type: "text"
Generates lorem ipsum placeholder text. Output: .txt file.
Params: text_mode (paragraphs|sentences|words), text_count (how many).
Defaults: 3 paragraphs. Good for: UI mockups, testing text rendering, CMS placeholders.

## type: "image"
Generates a solid-color image with a centered text label (defaults to "WIDTHxHEIGHT"). Output: PNG, JPEG, or WebP. Requires sharp.
Params: width, height, bg_color (#hex), text_color (#hex), label (custom text), image_format, quality.
Defaults: 800x600 gray PNG. Good for: placeholder images, social media mockups, testing image pipelines.

## type: "audio"
Generates WAV audio. Pure JS -- no ffmpeg needed.
Params: audio_type (tone|noise|chirp|silence), frequency (Hz, for tone), duration (seconds), sample_rate, waveform (sine|square|sawtooth|triangle).
Defaults: 3-second 440Hz sine tone at 44100Hz. Good for: test audio, notification sounds, hearing tests, silence tracks.

## type: "video"
Generates MP4 or WebM video with test patterns. Requires ffmpeg.
Params: width, height, duration (seconds), fps, video_format (mp4|webm), video_pattern (solid|counter|gradient|bars), bg_color, text_color.
Defaults: 640x480 3-second 30fps MP4 with solid blue background. Patterns: "solid" = color + dimensions label, "counter" = frame number overlay, "gradient" = cycling hue, "bars" = SMPTE color bars.
Good for: testing video players, placeholder content, codec testing.

## type: "data"
Generates realistic mock data. Output: JSON or CSV.
Params: data_format (json|csv), data_preset (user-profile|address-book|employee-list|products), row_count.
Defaults: 10-row JSON with user-profile schema (firstName, lastName, email, phone, dateOfBirth).
Good for: testing APIs, seeding databases, prototyping UIs.

SHARED PARAMS: width/height are shared by image and video (different defaults). duration is shared by audio and video. bg_color/text_color are shared by image and video.
OUTPUT: Returns { outputPath, type, size, sizeHuman, ...type-specific metadata }.`,
    {
      type: z.enum(["text", "image", "audio", "video", "data"]).describe(
        "Type of file to generate. Each type uses different parameters -- see tool description for details."
      ),
      output_path: z.string().describe(
        "Absolute path for the generated file. Include the extension (e.g. /tmp/test.png, /tmp/mock.csv). The tool does NOT infer format from extension -- you must set type and format params explicitly."
      ),

      // --- Text options ---
      text_mode: z.enum(["paragraphs", "sentences", "words"]).optional()
        .describe("(type=text) Unit of generation. 'paragraphs' gives multi-sentence blocks separated by blank lines. Default: paragraphs."),
      text_count: z.number().min(1).max(1000).optional()
        .describe("(type=text) How many paragraphs/sentences/words to generate. Default: 3. Max: 1000."),

      // --- Image options ---
      width: z.number().min(1).optional().describe(
        "(type=image|video) Width in pixels. Image max: 4096, default: 800. Video max: 1920, default: 640. Video dimensions are rounded up to even numbers (codec requirement)."
      ),
      height: z.number().min(1).optional().describe(
        "(type=image|video) Height in pixels. Image max: 4096, default: 600. Video max: 1080, default: 480."
      ),
      bg_color: z.string().optional().describe(
        "(type=image|video) Background color as hex string. Examples: '#ff0000' (red), '#336699' (blue-gray). Image default: #cccccc. Video default: #336699."
      ),
      text_color: z.string().optional().describe(
        "(type=image|video) Color of the overlay text as hex string. Image default: #666666. Video default: #ffffff."
      ),
      label: z.string().optional().describe(
        "(type=image) Custom text to display on the image. Default: 'WIDTHxHEIGHT' (e.g. '800x600'). Use this to label mockups like 'Hero Image' or 'Avatar'."
      ),
      image_format: z.enum(["png", "jpeg", "webp"]).optional()
        .describe("(type=image) Output image format. Default: png. Use jpeg/webp for smaller files with quality control."),
      quality: z.number().min(1).max(100).optional()
        .describe("(type=image) Compression quality for JPEG or WebP output. 1=worst, 100=best. Default: 92. Ignored for PNG."),

      // --- Audio options ---
      audio_type: z.enum(["tone", "noise", "chirp", "silence"]).optional()
        .describe("(type=audio) What to generate. 'tone' = steady pitch (set frequency + waveform). 'noise' = white noise. 'chirp' = frequency sweep 200Hz->8kHz. 'silence' = empty audio. Default: tone."),
      frequency: z.number().min(20).max(20000).optional()
        .describe("(type=audio, audio_type=tone) Frequency in Hz. 440 = concert A. Range: 20-20000. Default: 440."),
      duration: z.number().min(0.1).max(30).optional()
        .describe("(type=audio|video) Duration in seconds. Default: 3. Max: 30."),
      sample_rate: z.number().min(8000).max(96000).optional()
        .describe("(type=audio) Sample rate in Hz. 44100 = CD quality, 48000 = professional. Default: 44100."),
      waveform: z.enum(["sine", "square", "sawtooth", "triangle"]).optional()
        .describe("(type=audio, audio_type=tone) Wave shape. 'sine' = pure/smooth, 'square' = buzzy/retro, 'sawtooth' = bright/harsh, 'triangle' = soft/muted. Default: sine."),

      // --- Video options ---
      video_format: z.enum(["mp4", "webm"]).optional()
        .describe("(type=video) Output container format. 'mp4' uses H.264 codec, 'webm' uses VP9. Default: mp4."),
      fps: z.number().min(1).max(60).optional()
        .describe("(type=video) Frames per second. Common values: 24 (film), 30 (standard), 60 (smooth). Default: 30. Max: 60."),
      video_pattern: z.enum(["solid", "counter", "gradient", "bars"]).optional()
        .describe("(type=video) Visual pattern. 'solid' = flat color with WxH label. 'counter' = frame number overlay. 'gradient' = cycling hue animation. 'bars' = SMPTE color bars (broadcast test pattern). Default: solid."),

      // --- Data options ---
      data_format: z.enum(["json", "csv"]).optional()
        .describe("(type=data) Output format. 'json' = array of objects, pretty-printed. 'csv' = header row + data rows. Default: json."),
      data_preset: z.enum(["user-profile", "address-book", "employee-list", "products"]).optional()
        .describe("(type=data) Schema preset. 'user-profile' = firstName, lastName, email, phone, dateOfBirth. 'address-book' = fullName, email, phone, streetAddress, city, state, zipCode. 'employee-list' = fullName, email, companyName, jobTitle, phone. 'products' = uuid, companyName, number, boolean. Default: user-profile."),
      row_count: z.number().min(1).max(1000).optional()
        .describe("(type=data) Number of rows/records to generate. Default: 10. Max: 1000."),
    },
    async (params) => {
      try {
        const { type, output_path } = params;
        validatePath(output_path);
        let fileBuffer: Buffer;
        let summary: Record<string, unknown>;

        switch (type) {
          case "text": {
            const mode = params.text_mode || "paragraphs";
            const count = Math.min(params.text_count || 3, 1000);
            const text = generateLoremIpsum(mode, count, true);
            fileBuffer = Buffer.from(text, "utf-8");
            summary = { type: "text", mode, count, size: fileBuffer.length };
            break;
          }

          case "image": {
            const w = Math.min(params.width || 800, 4096);
            const h = Math.min(params.height || 600, 4096);
            const fmt = params.image_format || "png";
            const q = params.quality || 92;
            const result = await generateImage(
              w, h,
              validateHexColor(params.bg_color || "#cccccc", "#cccccc"),
              validateHexColor(params.text_color || "#666666", "#666666"),
              params.label,
              fmt, q
            );
            fileBuffer = result.buffer;
            summary = {
              type: "image", format: fmt, width: w, height: h,
              size: result.size,
            };
            break;
          }

          case "audio": {
            const audioType = params.audio_type || "tone";
            const dur = Math.min(params.duration || 3, 30);
            const sr = params.sample_rate || 44100;
            let samples: Float32Array;

            switch (audioType) {
              case "tone":
                samples = generateToneSamples(
                  params.frequency || 440,
                  dur, sr,
                  params.waveform || "sine"
                );
                break;
              case "noise":
                samples = generateNoiseSamples(dur, sr);
                break;
              case "chirp":
                samples = generateChirpSamples(dur, sr);
                break;
              case "silence":
                samples = new Float32Array(Math.round(sr * dur));
                break;
              default:
                samples = generateToneSamples(440, dur, sr, "sine");
            }

            fileBuffer = encodeWav(samples, sr, 16);
            summary = {
              type: "audio", format: "wav", audioType,
              duration: dur, sampleRate: sr,
              size: fileBuffer.length,
              ...(audioType === "tone" ? {
                frequency: params.frequency || 440,
                waveform: params.waveform || "sine",
              } : {}),
            };
            break;
          }

          case "video": {
            const w = Math.min(params.width || 640, 1920);
            const h = Math.min(params.height || 480, 1080);
            const dur = Math.min(params.duration || 3, 30);
            const videoFps = Math.min(params.fps || 30, 60);
            const vfmt = params.video_format || "mp4";
            const vpattern = params.video_pattern || "solid";

            const result = await generateVideo(
              w, h, dur, videoFps,
              validateHexColor(params.bg_color || "#336699", "#336699"),
              validateHexColor(params.text_color || "#ffffff", "#ffffff"),
              vpattern, vfmt, output_path
            );

            // Video is written directly by ffmpeg, no fileBuffer needed
            return {
              content: [{ type: "text" as const, text: JSON.stringify({
                outputPath: output_path,
                type: "video", format: vfmt, pattern: vpattern,
                width: w, height: h, duration: dur, fps: videoFps,
                size: result.size,
                sizeHuman: result.size < 1024
                  ? `${result.size} B`
                  : result.size < 1048576
                    ? `${(result.size / 1024).toFixed(1)} KB`
                    : `${(result.size / 1048576).toFixed(1)} MB`,
              }) }],
            };
          }

          case "data": {
            const fmt = params.data_format || "json";
            const preset = params.data_preset || "user-profile";
            const count = Math.min(params.row_count || 10, 1000);

            const PRESET_FIELDS: Record<string, string[]> = {
              "user-profile": ["firstName", "lastName", "email", "phone", "dateOfBirth"],
              "address-book": ["fullName", "email", "phone", "streetAddress", "city", "state", "zipCode"],
              "employee-list": ["fullName", "email", "companyName", "jobTitle", "phone"],
              "products": ["uuid", "companyName", "number", "boolean"],
            };

            const fields = PRESET_FIELDS[preset] || PRESET_FIELDS["user-profile"];
            const rows = generateMockRows(fields, count);
            const output = fmt === "csv"
              ? rowsToCSV(rows, fields)
              : JSON.stringify(rows, null, 2);

            fileBuffer = Buffer.from(output, "utf-8");
            summary = {
              type: "data", format: fmt, preset, rows: count,
              fields, size: fileBuffer.length,
            };
            break;
          }

          default:
            return {
              content: [{ type: "text" as const, text: JSON.stringify({
                error: true,
                code: "INVALID_TYPE",
                message: `Unknown file type: ${type}`,
              }) }],
              isError: true,
            };
        }

        await writeFile(output_path, fileBuffer);
        const fileStat = await stat(output_path);

        return {
          content: [{ type: "text" as const, text: JSON.stringify({
            outputPath: output_path,
            ...summary,
            sizeHuman: fileStat.size < 1024
              ? `${fileStat.size} B`
              : fileStat.size < 1048576
                ? `${(fileStat.size / 1024).toFixed(1)} KB`
                : `${(fileStat.size / 1048576).toFixed(1)} MB`,
          }) }],
        };
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : String(err);
        return {
          content: [{ type: "text" as const, text: JSON.stringify({
            error: true,
            code: "GENERATION_FAILED",
            message,
          }) }],
          isError: true,
        };
      }
    }
  );
}
