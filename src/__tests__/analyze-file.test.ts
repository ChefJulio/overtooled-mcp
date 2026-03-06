import { describe, it, expect } from "vitest";
import path from "node:path";

// Test the analyze_file logic by importing its dependencies directly
import { detectByMagicBytes, computeEntropy } from "../utils/magic-bytes.js";
import { detectFormat } from "../utils/mime.js";
import { getCategory } from "../registry/format-registry.js";

const FIXTURES = path.resolve(import.meta.dirname, "fixtures");

describe("analyze-file supporting utilities", () => {
  describe("format detection pipeline", () => {
    it("detects CSV by extension", () => {
      const format = detectFormat(path.join(FIXTURES, "data.csv"));
      expect(format).toBe("text/csv");
      expect(getCategory(format)).toBe("text");
    });

    it("detects JSON by extension", () => {
      const format = detectFormat(path.join(FIXTURES, "data.json"));
      expect(format).toBe("text/json");
      expect(getCategory(format)).toBe("text");
    });

    it("detects YAML by extension", () => {
      const format = detectFormat(path.join(FIXTURES, "data.yaml"));
      expect(format).toBe("text/yaml");
      expect(getCategory(format)).toBe("text");
    });

    it("detects XML by extension", () => {
      const format = detectFormat(path.join(FIXTURES, "data.xml"));
      expect(format).toBe("text/xml");
      expect(getCategory(format)).toBe("text");
    });

    it("detects Markdown by extension", () => {
      const format = detectFormat(path.join(FIXTURES, "sample.md"));
      expect(format).toBe("text/markdown");
      expect(getCategory(format)).toBe("text");
    });
  });

  describe("magic byte detection for binary formats", () => {
    it("correctly identifies PNG bytes", () => {
      const pngHeader = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
      expect(detectByMagicBytes(pngHeader)).toBe("image/png");
    });

    it("correctly identifies JPEG bytes", () => {
      const jpgHeader = new Uint8Array([0xff, 0xd8, 0xff, 0xe1]);
      expect(detectByMagicBytes(jpgHeader)).toBe("image/jpeg");
    });

    it("correctly identifies ZIP bytes", () => {
      const zipHeader = new Uint8Array([0x50, 0x4b, 0x03, 0x04]);
      expect(detectByMagicBytes(zipHeader)).toBe("application/zip");
    });

    it("correctly identifies GZIP bytes", () => {
      const gzHeader = new Uint8Array([0x1f, 0x8b]);
      expect(detectByMagicBytes(gzHeader)).toBe("application/gzip");
    });
  });

  describe("entropy analysis", () => {
    it("text files have medium entropy", () => {
      const text = new TextEncoder().encode("Hello World! This is a test file with some text content.");
      const e = computeEntropy(text);
      expect(e).toBeGreaterThan(2);
      expect(e).toBeLessThan(5);
    });

    it("compressed data has high entropy", () => {
      // Simulate high-entropy data
      const data = new Uint8Array(1000);
      for (let i = 0; i < 1000; i++) data[i] = (i * 137 + 53) % 256;
      const e = computeEntropy(data);
      expect(e).toBeGreaterThan(6);
    });
  });
});
