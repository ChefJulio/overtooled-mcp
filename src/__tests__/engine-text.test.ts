import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { mkdtempSync, writeFileSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { convert } from "../engines/engine-text.js";

const FIXTURES = path.resolve(import.meta.dirname, "fixtures");

let tempDir: string;

beforeAll(() => {
  tempDir = mkdtempSync(path.join(tmpdir(), "overtooled-test-"));
});

afterAll(() => {
  rmSync(tempDir, { recursive: true, force: true });
});

describe("engine-text", () => {
  describe("CSV conversions", () => {
    it("CSV -> JSON", async () => {
      const result = await convert(
        path.join(FIXTURES, "data.csv"),
        "text/csv",
        "text/json"
      );
      const parsed = JSON.parse(result.data.toString("utf-8"));
      expect(parsed).toHaveLength(3);
      expect(parsed[0].name).toBe("Alice");
      expect(parsed[0].age).toBe(30);
      expect(parsed[0].active).toBe(true);
      expect(result.filename).toBe("data.json");
    });

    it("CSV -> YAML", async () => {
      const result = await convert(
        path.join(FIXTURES, "data.csv"),
        "text/csv",
        "text/yaml"
      );
      const text = result.data.toString("utf-8");
      expect(text).toContain("name: Alice");
      expect(text).toContain("age: 30");
      expect(result.filename).toBe("data.yaml");
    });

    it("CSV -> XML", async () => {
      const result = await convert(
        path.join(FIXTURES, "data.csv"),
        "text/csv",
        "text/xml"
      );
      const text = result.data.toString("utf-8");
      expect(text).toContain('<?xml version="1.0"');
      expect(text).toContain("<name>Alice</name>");
      expect(result.filename).toBe("data.xml");
    });

    it("CSV -> SQL (create-insert)", async () => {
      const result = await convert(
        path.join(FIXTURES, "data.csv"),
        "text/csv",
        "text/sql",
        { tableName: "users", dialect: "create-insert" }
      );
      const text = result.data.toString("utf-8");
      expect(text).toContain('CREATE TABLE "users"');
      expect(text).toContain("INSERT INTO");
      expect(text).toContain("'Alice'");
      expect(result.filename).toBe("data.sql");
    });

    it("CSV -> TSV", async () => {
      const result = await convert(
        path.join(FIXTURES, "data.csv"),
        "text/csv",
        "text/tsv"
      );
      const text = result.data.toString("utf-8");
      const lines = text.split("\n");
      expect(lines[0]).toContain("\t");
      expect(lines[1]).toContain("Alice");
    });

    it("CSV -> plain text", async () => {
      const result = await convert(
        path.join(FIXTURES, "data.csv"),
        "text/csv",
        "text/plain"
      );
      const text = result.data.toString("utf-8");
      expect(text).toContain("Alice");
      expect(result.filename).toBe("data.txt");
    });
  });

  describe("JSON conversions", () => {
    it("JSON -> CSV", async () => {
      const result = await convert(
        path.join(FIXTURES, "data.json"),
        "text/json",
        "text/csv"
      );
      const text = result.data.toString("utf-8");
      const lines = text.split("\n");
      expect(lines[0]).toContain("name");
      expect(lines[0]).toContain("age");
      expect(lines[1]).toContain("Alice");
    });

    it("JSON -> TOML", async () => {
      const result = await convert(
        path.join(FIXTURES, "data.json"),
        "text/json",
        "text/toml"
      );
      const text = result.data.toString("utf-8");
      // Array data gets wrapped in { items: [...] } for TOML
      expect(text).toContain("items");
      expect(text).toContain("Alice");
    });

    it("JSON -> INI", async () => {
      // INI works best with object data, not arrays
      const iniInput = path.join(tempDir, "obj.json");
      writeFileSync(iniInput, JSON.stringify({ host: "localhost", port: 3000 }));
      const result = await convert(iniInput, "text/json", "text/ini");
      const text = result.data.toString("utf-8");
      expect(text).toContain("host = localhost");
      expect(text).toContain("port = 3000");
    });

    it("JSON -> XLSX -> JSON round-trip", async () => {
      const xlsxResult = await convert(
        path.join(FIXTURES, "data.json"),
        "text/json",
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
      );
      expect(xlsxResult.data.length).toBeGreaterThan(100);
      expect(xlsxResult.filename).toBe("data.xlsx");

      // Write XLSX to temp, convert back to JSON
      const xlsxPath = path.join(tempDir, "roundtrip.xlsx");
      writeFileSync(xlsxPath, xlsxResult.data);

      const jsonResult = await convert(
        xlsxPath,
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "text/json"
      );
      const parsed = JSON.parse(jsonResult.data.toString("utf-8"));
      expect(parsed).toHaveLength(3);
      expect(parsed[0].name).toBe("Alice");
    });
  });

  describe("XML conversions", () => {
    it("XML -> JSON", async () => {
      const result = await convert(
        path.join(FIXTURES, "data.xml"),
        "text/xml",
        "text/json"
      );
      const text = result.data.toString("utf-8");
      expect(text).toContain("Alice");
      expect(result.filename).toBe("data.json");
    });
  });

  describe("YAML conversions", () => {
    it("YAML -> JSON", async () => {
      const result = await convert(
        path.join(FIXTURES, "data.yaml"),
        "text/yaml",
        "text/json"
      );
      const parsed = JSON.parse(result.data.toString("utf-8"));
      expect(parsed).toHaveLength(3);
      expect(parsed[0].name).toBe("Alice");
    });
  });

  describe("TOML conversions", () => {
    it("TOML -> JSON", async () => {
      const result = await convert(
        path.join(FIXTURES, "data.toml"),
        "text/toml",
        "text/json"
      );
      const parsed = JSON.parse(result.data.toString("utf-8"));
      expect(parsed.items).toHaveLength(3);
      expect(parsed.items[0].name).toBe("Alice");
    });
  });

  describe("INI conversions", () => {
    it("INI -> JSON", async () => {
      const result = await convert(
        path.join(FIXTURES, "data.ini"),
        "text/ini",
        "text/json"
      );
      const parsed = JSON.parse(result.data.toString("utf-8"));
      expect(parsed.title).toBe("My Config");
      expect(parsed.database.host).toBe("localhost");
      expect(parsed.database.port).toBe(5432);
      expect(parsed.server.debug).toBe(true);
    });
  });

  describe("Markup conversions", () => {
    it("Markdown -> HTML", async () => {
      const result = await convert(
        path.join(FIXTURES, "sample.md"),
        "text/markdown",
        "text/html"
      );
      const text = result.data.toString("utf-8");
      expect(text).toContain("<h1>Hello World</h1>");
      expect(text).toContain("<strong>bold</strong>");
      expect(text).toContain("<em>italic</em>");
    });

    it("Markdown -> plain text", async () => {
      const result = await convert(
        path.join(FIXTURES, "sample.md"),
        "text/markdown",
        "text/plain"
      );
      const text = result.data.toString("utf-8");
      expect(text).toContain("Hello World");
      expect(text).not.toContain("#");
      expect(text).not.toContain("**");
    });

    it("HTML -> Markdown", async () => {
      const htmlPath = path.join(tempDir, "test.html");
      writeFileSync(htmlPath, "<h1>Title</h1><p>Hello <strong>world</strong></p>");
      const result = await convert(htmlPath, "text/html", "text/markdown");
      const text = result.data.toString("utf-8");
      expect(text).toContain("# Title");
      expect(text).toContain("**world**");
    });

    it("HTML -> plain text", async () => {
      const htmlPath = path.join(tempDir, "strip.html");
      writeFileSync(htmlPath, "<h1>Title</h1><p>Hello <strong>world</strong></p>");
      const result = await convert(htmlPath, "text/html", "text/plain");
      const text = result.data.toString("utf-8");
      expect(text).toContain("Title");
      expect(text).toContain("Hello world");
      expect(text).not.toContain("<");
    });
  });

  describe("metadata", () => {
    it("includes originalSize and convertedSize", async () => {
      const result = await convert(
        path.join(FIXTURES, "data.csv"),
        "text/csv",
        "text/json"
      );
      expect(result.metadata.originalSize).toBeGreaterThan(0);
      expect(result.metadata.convertedSize).toBeGreaterThan(0);
    });

    it("includes rowCount for tabular data", async () => {
      const result = await convert(
        path.join(FIXTURES, "data.csv"),
        "text/csv",
        "text/json"
      );
      expect(result.metadata.rowCount).toBe(3);
    });
  });
});
