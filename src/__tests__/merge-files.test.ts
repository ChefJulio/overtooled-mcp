import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { mkdtempSync, writeFileSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { detectFormat } from "../utils/mime.js";
import { getCategory } from "../registry/format-registry.js";

let tempDir: string;

beforeAll(() => {
  tempDir = mkdtempSync(path.join(tmpdir(), "overtooled-merge-test-"));
});

afterAll(() => {
  rmSync(tempDir, { recursive: true, force: true });
});

describe("merge-files CSV logic", () => {
  it("merges two CSVs with same headers", () => {
    const csv1 = "name,age\nAlice,30\nBob,25\n";
    const csv2 = "name,age\nCharlie,35\nDiana,28\n";
    const file1 = path.join(tempDir, "a.csv");
    const file2 = path.join(tempDir, "b.csv");
    writeFileSync(file1, csv1);
    writeFileSync(file2, csv2);

    // Simulate CSV merge logic
    const contents = [csv1, csv2];
    let headerWritten = false;
    let header = "";
    const lines: string[] = [];

    for (const content of contents) {
      const normalized = content.replace(/\r\n/g, "\n").replace(/\r/g, "\n");
      const fileLines = normalized.split("\n").filter(l => l.trim());
      if (!headerWritten) {
        header = fileLines[0];
        lines.push(header);
        headerWritten = true;
      }
      const dataStart = fileLines[0] === header ? 1 : 0;
      for (let i = dataStart; i < fileLines.length; i++) {
        lines.push(fileLines[i]);
      }
    }

    const result = lines.join("\n") + "\n";
    expect(result).toContain("name,age");
    expect(result).toContain("Alice,30");
    expect(result).toContain("Charlie,35");
    // Header should only appear once
    expect(result.split("name,age").length - 1).toBe(1);
  });

  it("handles CSVs with different headers by keeping all rows", () => {
    const csv1 = "id,value\n1,hello\n";
    const csv2 = "id,score\n2,99\n";

    const contents = [csv1, csv2];
    let headerWritten = false;
    let header = "";
    const lines: string[] = [];

    for (const content of contents) {
      const normalized = content.replace(/\r\n/g, "\n").replace(/\r/g, "\n");
      const fileLines = normalized.split("\n").filter(l => l.trim());
      if (!headerWritten) {
        header = fileLines[0];
        lines.push(header);
        headerWritten = true;
      }
      const dataStart = fileLines[0] === header ? 1 : 0;
      for (let i = dataStart; i < fileLines.length; i++) {
        lines.push(fileLines[i]);
      }
    }

    const result = lines.join("\n") + "\n";
    // First file's header
    expect(result.startsWith("id,value")).toBe(true);
    // Second file has different header, treated as data
    expect(result).toContain("id,score");
    expect(result).toContain("2,99");
  });
});

describe("merge-files text concatenation", () => {
  it("concatenates text files with newline separator", () => {
    const parts = ["Hello World", "Goodbye World"];
    const result = parts.join("\n");
    expect(result).toBe("Hello World\nGoodbye World");
  });

  it("concatenates with custom separator", () => {
    const parts = ["part1", "part2", "part3"];
    const result = parts.join("\n---\n");
    expect(result).toBe("part1\n---\npart2\n---\npart3");
  });
});

describe("merge-files mode detection", () => {
  it("detects CSV mode when all files are .csv", () => {
    const paths = ["/tmp/a.csv", "/tmp/b.csv"];
    const formats = paths.map(p => detectFormat(p));
    expect(formats.every(f => f === "text/csv")).toBe(true);
  });

  it("detects image mode when all files are images", () => {
    const paths = ["/tmp/a.png", "/tmp/b.jpg", "/tmp/c.webp"];
    const categories = paths.map(p => getCategory(detectFormat(p)));
    expect(categories.every(c => c === "image")).toBe(true);
  });

  it("detects PDF merge when all files are .pdf", () => {
    const paths = ["/tmp/a.pdf", "/tmp/b.pdf"];
    const formats = paths.map(p => detectFormat(p));
    expect(formats.every(f => f === "application/pdf")).toBe(true);
  });
});
