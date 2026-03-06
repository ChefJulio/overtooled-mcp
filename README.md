# overtooled-mcp

MCP server for local file conversion. Images, audio, video, documents, and structured data -- all processed locally, nothing uploaded anywhere.

## Install

```bash
npx overtooled-mcp
```

Or install globally:

```bash
npm install -g overtooled-mcp
```

## Configure

### Claude Code / Claude Desktop

Add to your MCP settings:

```json
{
  "mcpServers": {
    "overtooled": {
      "command": "npx",
      "args": ["-y", "overtooled-mcp"]
    }
  }
}
```

### Cursor

Add to `.cursor/mcp.json`:

```json
{
  "mcpServers": {
    "overtooled": {
      "command": "npx",
      "args": ["-y", "overtooled-mcp"]
    }
  }
}
```

## Tools

### `convert_file`

Convert a file from one format to another.

```
input_path: "/path/to/data.csv"
output_format: "json"
options: { indent: 2 }
```

### `list_formats`

List all supported formats, optionally filtered by category or input format.

```
category: "image"           # filter by category
input_format: "text/csv"    # show valid conversion targets
```

### `get_conversion_options`

Get available options for a specific output format.

```
output_format: "mp3"
```

## Supported Formats

**Images:** PNG, JPEG, WebP, GIF, BMP, SVG, HEIC, HEIF, TIFF
**Audio:** WAV, MP3, FLAC, OGG, AAC, M4A, Opus, AIFF
**Video:** MP4, WebM, MOV, AVI, MKV, MPEG-TS, GIF
**Data:** JSON, CSV, TSV, XML, YAML, TOML, INI, SQL, XLSX
**Markup:** Markdown, HTML, Plain Text
**Documents:** PDF, DOCX, PPTX, ODT, ODP, ODS, RTF

## Dependencies

**Required (installed automatically):** Text/data conversion works out of the box.

**Optional (install for full format support):**

| Package | Enables | Install |
|---------|---------|---------|
| `sharp` | Image conversion | `npm install sharp` |
| `ffmpeg-static` | Audio/video conversion | `npm install ffmpeg-static` |
| `canvas` | PDF-to-image rendering | `npm install canvas` |

If `ffmpeg-static` is not installed, the server will look for `ffmpeg` in your system PATH.

## Architecture

Ported from [Overtooled](https://overtooled.com) -- a 178-tool browser utility suite. The conversion engines were adapted from client-side (Canvas, Web Audio, WebCodecs) to Node.js (sharp, FFmpeg, PDFKit).

- **Text engine:** Pure JS. JSON, CSV, XML, YAML, TOML, INI, SQL, XLSX, Markdown, HTML.
- **Image engine:** sharp for decode/encode. Handles HEIC, TIFF, SVG natively.
- **Audio engine:** FFmpeg CLI for all codec transcoding.
- **Video engine:** FFmpeg CLI with CRF quality, resolution scaling, GIF palette generation.
- **PDF engine:** PDFKit for generation, pdfjs-dist for text extraction, mammoth for DOCX.

## License

MIT
