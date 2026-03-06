import { describe, it, expect } from "vitest";
import { detectByMagicBytes, computeEntropy } from "../utils/magic-bytes.js";

describe("magic-bytes", () => {
  describe("detectByMagicBytes", () => {
    it("detects PNG", () => {
      const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0, 0, 0, 0, 0]);
      expect(detectByMagicBytes(png)).toBe("image/png");
    });

    it("detects JPEG", () => {
      const jpg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0]);
      expect(detectByMagicBytes(jpg)).toBe("image/jpeg");
    });

    it("detects PDF", () => {
      const pdf = new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e]);
      expect(detectByMagicBytes(pdf)).toBe("application/pdf");
    });

    it("detects MP3 with ID3", () => {
      const mp3 = new Uint8Array([0x49, 0x44, 0x33, 0x03, 0x00]);
      expect(detectByMagicBytes(mp3)).toBe("audio/mp3");
    });

    it("detects WAV (RIFF...WAVE)", () => {
      const wav = new Uint8Array([0x52, 0x49, 0x46, 0x46, 0x00, 0x00, 0x00, 0x00, 0x57, 0x41, 0x56, 0x45]);
      expect(detectByMagicBytes(wav)).toBe("audio/wav");
    });

    it("returns null for unknown bytes", () => {
      const unknown = new Uint8Array([0x00, 0x01, 0x02, 0x03]);
      expect(detectByMagicBytes(unknown)).toBeNull();
    });
  });

  describe("computeEntropy", () => {
    it("returns 0 for empty input", () => {
      expect(computeEntropy(new Uint8Array([]))).toBe(0);
    });

    it("returns 0 for uniform bytes", () => {
      const uniform = new Uint8Array(100).fill(0x42);
      expect(computeEntropy(uniform)).toBe(0);
    });

    it("returns high entropy for random-like data", () => {
      const data = new Uint8Array(256);
      for (let i = 0; i < 256; i++) data[i] = i;
      expect(computeEntropy(data)).toBe(8); // Perfect entropy
    });

    it("returns low entropy for structured data", () => {
      // Mostly zeros with a few ones
      const data = new Uint8Array(100).fill(0);
      data[0] = 1;
      data[50] = 1;
      const e = computeEntropy(data);
      expect(e).toBeGreaterThan(0);
      expect(e).toBeLessThan(1);
    });
  });
});
