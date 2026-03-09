import { describe, it, expect } from "vitest";
import {
  FORMATS,
  CONVERSION_MAP,
  getOutputFormats,
  getCategory,
  buildOutputFilename,
  getDefaultOptions,
  canConvert,
} from "../registry/format-registry.js";

describe("format-registry", () => {
  describe("FORMATS", () => {
    it("has entries for all major categories", () => {
      const categories = new Set(Object.values(FORMATS).map(f => f.category));
      expect(categories).toContain("image");
      expect(categories).toContain("audio");
      expect(categories).toContain("video");
      expect(categories).toContain("text");
      expect(categories).toContain("document");
    });

    it("every format has required fields", () => {
      for (const [mime, fmt] of Object.entries(FORMATS)) {
        expect(fmt.ext, `${mime} missing ext`).toBeTruthy();
        expect(fmt.label, `${mime} missing label`).toBeTruthy();
        expect(fmt.category, `${mime} missing category`).toBeTruthy();
        expect(typeof fmt.canInput, `${mime} canInput`).toBe("boolean");
        expect(typeof fmt.canOutput, `${mime} canOutput`).toBe("boolean");
      }
    });

    it("has 30+ formats", () => {
      expect(Object.keys(FORMATS).length).toBeGreaterThan(30);
    });
  });

  describe("CONVERSION_MAP", () => {
    it("maps image inputs to image outputs", () => {
      const targets = CONVERSION_MAP["image/png"];
      expect(targets).toContain("image/jpeg");
      expect(targets).toContain("image/webp");
      expect(targets).toContain("image/png"); // same-format allowed (re-encode/recompress)
    });

    it("maps CSV to other structured formats", () => {
      const targets = CONVERSION_MAP["text/csv"];
      expect(targets).toContain("text/json");
      expect(targets).toContain("text/xml");
      expect(targets).toContain("text/yaml");
      expect(targets).toContain("text/sql");
    });

    it("maps audio to audio (including self for re-encoding)", () => {
      const targets = CONVERSION_MAP["audio/wav"];
      expect(targets).toContain("audio/mp3");
      expect(targets).toContain("audio/flac");
      expect(targets).toContain("audio/wav"); // self-conversion allowed
    });

    it("routes documents to PDF", () => {
      const docx = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
      expect(CONVERSION_MAP[docx]).toContain("application/pdf");
    });

    it("routes PDF to images and text", () => {
      const targets = CONVERSION_MAP["application/pdf"];
      expect(targets).toContain("image/png");
      expect(targets).toContain("text/plain");
    });

    it("structured data can convert to PDF", () => {
      expect(CONVERSION_MAP["text/json"]).toContain("application/pdf");
      expect(CONVERSION_MAP["text/csv"]).toContain("application/pdf");
    });
  });

  describe("getOutputFormats", () => {
    it("returns format objects with key", () => {
      const outputs = getOutputFormats("text/csv");
      expect(outputs.length).toBeGreaterThan(0);
      expect(outputs[0]).toHaveProperty("key");
      expect(outputs[0]).toHaveProperty("ext");
      expect(outputs[0]).toHaveProperty("label");
    });

    it("returns empty for unknown format", () => {
      expect(getOutputFormats("fake/format")).toEqual([]);
    });

    it("only returns canOutput=true formats", () => {
      const outputs = getOutputFormats("image/png");
      for (const fmt of outputs) {
        expect(fmt.canOutput).toBe(true);
      }
    });
  });

  describe("getCategory", () => {
    it("returns correct category", () => {
      expect(getCategory("image/png")).toBe("image");
      expect(getCategory("audio/mp3")).toBe("audio");
      expect(getCategory("text/csv")).toBe("text");
      expect(getCategory("application/pdf")).toBe("document");
    });

    it("returns null for unknown", () => {
      expect(getCategory("fake/type")).toBeNull();
    });
  });

  describe("buildOutputFilename", () => {
    it("replaces extension", () => {
      expect(buildOutputFilename("photo.png", "image/jpeg")).toBe("photo.jpg");
      expect(buildOutputFilename("data.csv", "text/json")).toBe("data.json");
    });

    it("handles no original name", () => {
      expect(buildOutputFilename("", "image/png")).toBe("converted.png");
    });
  });

  describe("getDefaultOptions", () => {
    it("returns defaults for JPEG", () => {
      const opts = getDefaultOptions("image/jpeg");
      expect(opts.quality).toBe(92);
    });

    it("returns empty for format without options", () => {
      expect(getDefaultOptions("image/png")).toEqual({});
    });
  });

  describe("canConvert", () => {
    it("returns true for valid conversion", () => {
      expect(canConvert("text/csv", "text/json")).toBe(true);
      expect(canConvert("image/png", "image/jpeg")).toBe(true);
    });

    it("returns false for invalid conversion", () => {
      expect(canConvert("image/png", "audio/mp3")).toBe(false);
      expect(canConvert("fake/type", "text/json")).toBe(false);
    });
  });
});
