// ---------------------------------------------------------------------------
// Shared validation utilities for MCP tools
// ---------------------------------------------------------------------------

import path from "node:path";
import { stat } from "node:fs/promises";

/**
 * Reject paths containing ".." segments to prevent directory traversal.
 * Only absolute paths are accepted.
 */
export function validatePath(filePath: string): void {
  // Must be absolute
  if (!path.isAbsolute(filePath)) {
    throw new Error(`Path must be absolute: "${filePath}"`);
  }

  // Block ".." in the raw input (before normalize can resolve it away)
  if (filePath.includes("..")) {
    throw new Error(`Path traversal detected: "${filePath}" contains ".." segments`);
  }

  // Double-check after normalization
  const normalized = path.normalize(filePath);
  if (normalized.includes("..")) {
    throw new Error(`Path traversal detected: "${filePath}" resolves to a path with ".." segments`);
  }
}

/**
 * Validate multiple paths (for merge operations).
 */
export function validatePaths(paths: string[]): void {
  for (const p of paths) {
    validatePath(p);
  }
}

// Per-category file size limits for operations that buffer into RAM.
// Audio/video have no limit -- ffmpeg streams directly on disk.
const SIZE_LIMITS: Record<string, number> = {
  image: 500 * 1024 * 1024,    // 500 MB
  text: 100 * 1024 * 1024,     // 100 MB
  document: 500 * 1024 * 1024, // 500 MB
  default: 500 * 1024 * 1024,  // 500 MB
};

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(1)} GB`;
}

/**
 * Check that a file does not exceed the size limit for its category.
 * Call this before reading a file fully into memory.
 */
export async function checkFileSize(filePath: string, category?: string): Promise<void> {
  const limit = category ? SIZE_LIMITS[category] : SIZE_LIMITS.default;
  if (!limit) return; // No limit for this category (audio/video stream via ffmpeg)
  const fileStat = await stat(filePath);
  if (fileStat.size > limit) {
    throw new Error(
      `File too large: ${formatBytes(fileStat.size)} exceeds ${formatBytes(limit)} limit for ${category || "this"} category`
    );
  }
}
