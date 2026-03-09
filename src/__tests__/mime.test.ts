import { describe, it, expect } from "vitest";
import { detectFormat, resolveFormat } from "../utils/mime.js";

describe("mime utilities", () => {
  describe("detectFormat", () => {
    it("detects common file extensions", () => {
      expect(detectFormat("/path/to/file.csv")).toBe("text/csv");
      expect(detectFormat("/path/to/file.json")).toBe("text/json");
      expect(detectFormat("/path/to/file.png")).toBe("image/png");
      expect(detectFormat("/path/to/file.mp3")).toBe("audio/mp3");
      expect(detectFormat("/path/to/file.mp4")).toBe("video/mp4");
      expect(detectFormat("/path/to/file.pdf")).toBe("application/pdf");
    });

    it("returns octet-stream for unknown", () => {
      expect(detectFormat("/path/to/file.xyz")).toBe("application/octet-stream");
    });

    it("handles extra mappings", () => {
      expect(detectFormat("/path/to/file.jpeg")).toBe("image/jpeg");
      expect(detectFormat("/path/to/file.yml")).toBe("text/yaml");
      expect(detectFormat("/path/to/file.htm")).toBe("text/html");
    });
  });

  describe("resolveFormat", () => {
    it("passes through MIME types", () => {
      expect(resolveFormat("image/png")).toBe("image/png");
      expect(resolveFormat("text/csv")).toBe("text/csv");
    });

    it("resolves extensions to MIME", () => {
      expect(resolveFormat("png")).toBe("image/png");
      expect(resolveFormat("csv")).toBe("text/csv");
      expect(resolveFormat("mp3")).toBe("audio/mp3");
    });

    it("strips leading dot", () => {
      expect(resolveFormat(".json")).toBe("text/json");
    });

    it("resolves ogg to output-capable audio/opus (not input-only audio/ogg)", () => {
      expect(resolveFormat("ogg")).toBe("audio/opus");
    });

    it("resolves opus alias to audio/opus", () => {
      expect(resolveFormat("opus")).toBe("audio/opus");
    });

    it("resolves standard MIME aliases to registry keys", () => {
      expect(resolveFormat("audio/mpeg")).toBe("audio/mp3");
      expect(resolveFormat("application/json")).toBe("text/json");
      expect(resolveFormat("application/xml")).toBe("text/xml");
      expect(resolveFormat("text/tab-separated-values")).toBe("text/tsv");
      expect(resolveFormat("audio/x-wav")).toBe("audio/wav");
      expect(resolveFormat("audio/mp4")).toBe("audio/m4a");
      expect(resolveFormat("application/x-yaml")).toBe("text/yaml");
      expect(resolveFormat("audio/ogg")).toBe("audio/opus");
    });
  });
});
