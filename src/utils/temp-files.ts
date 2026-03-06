// ---------------------------------------------------------------------------
// Temp file management
// ---------------------------------------------------------------------------

import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

const tempDirs: string[] = [];

export function createTempDir(): string {
  const dir = mkdtempSync(path.join(tmpdir(), "overtooled-"));
  tempDirs.push(dir);
  return dir;
}

export function cleanupTempDirs(): void {
  for (const dir of tempDirs) {
    try {
      rmSync(dir, { recursive: true, force: true });
    } catch {
      // Best effort
    }
  }
  tempDirs.length = 0;
}

// Cleanup on process exit
process.on("exit", cleanupTempDirs);
process.on("SIGINT", () => { cleanupTempDirs(); process.exit(0); });
process.on("SIGTERM", () => { cleanupTempDirs(); process.exit(0); });
