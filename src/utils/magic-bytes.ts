// ---------------------------------------------------------------------------
// Magic byte signature detection — ported from Overtooled
// ---------------------------------------------------------------------------

interface Signature {
  bytes: (number | null)[];
  offset: number;
  type: string;
}

const SIGNATURES: Signature[] = [
  // Images
  { bytes: [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], offset: 0, type: "image/png" },
  { bytes: [0xff, 0xd8, 0xff], offset: 0, type: "image/jpeg" },
  { bytes: [0x52, 0x49, 0x46, 0x46, null, null, null, null, 0x57, 0x45, 0x42, 0x50], offset: 0, type: "image/webp" },
  { bytes: [0x47, 0x49, 0x46, 0x38], offset: 0, type: "image/gif" },
  { bytes: [0x42, 0x4d], offset: 0, type: "image/bmp" },
  { bytes: [0x49, 0x49, 0x2a, 0x00], offset: 0, type: "image/tiff" },
  { bytes: [0x4d, 0x4d, 0x00, 0x2a], offset: 0, type: "image/tiff" },
  // Audio
  { bytes: [0x52, 0x49, 0x46, 0x46, null, null, null, null, 0x57, 0x41, 0x56, 0x45], offset: 0, type: "audio/wav" },
  { bytes: [0xff, 0xfb], offset: 0, type: "audio/mp3" },
  { bytes: [0xff, 0xf3], offset: 0, type: "audio/mp3" },
  { bytes: [0xff, 0xf2], offset: 0, type: "audio/mp3" },
  { bytes: [0x49, 0x44, 0x33], offset: 0, type: "audio/mp3" },
  { bytes: [0x66, 0x4c, 0x61, 0x43], offset: 0, type: "audio/flac" },
  { bytes: [0x4f, 0x67, 0x67, 0x53], offset: 0, type: "audio/ogg" },
  { bytes: [0x46, 0x4f, 0x52, 0x4d, null, null, null, null, 0x41, 0x49, 0x46, 0x46], offset: 0, type: "audio/aiff" },
  // Video
  { bytes: [0x1a, 0x45, 0xdf, 0xa3], offset: 0, type: "video/webm" },
  { bytes: [0x66, 0x74, 0x79, 0x70], offset: 4, type: "video/mp4" },
  { bytes: [0x46, 0x4c, 0x56, 0x01], offset: 0, type: "video/x-flv" },
  { bytes: [0x52, 0x49, 0x46, 0x46, null, null, null, null, 0x41, 0x56, 0x49, 0x20], offset: 0, type: "video/x-msvideo" },
  // Documents
  { bytes: [0x25, 0x50, 0x44, 0x46], offset: 0, type: "application/pdf" },
  // Archives
  { bytes: [0x50, 0x4b, 0x03, 0x04], offset: 0, type: "application/zip" },
  { bytes: [0x1f, 0x8b], offset: 0, type: "application/gzip" },
  { bytes: [0x37, 0x7a, 0xbc, 0xaf, 0x27, 0x1c], offset: 0, type: "application/x-7z-compressed" },
];

export function matchSignature(bytes: Uint8Array, sig: Signature): boolean {
  const { bytes: expected, offset } = sig;
  if (bytes.length < offset + expected.length) return false;
  for (let i = 0; i < expected.length; i++) {
    if (expected[i] === null) continue;
    if (bytes[offset + i] !== expected[i]) return false;
  }
  return true;
}

export function detectByMagicBytes(bytes: Uint8Array): string | null {
  for (const sig of SIGNATURES) {
    if (matchSignature(bytes, sig)) return sig.type;
  }
  return null;
}

/** Shannon entropy of byte distribution (0-8 bits/byte) */
export function computeEntropy(bytes: Uint8Array): number {
  if (bytes.length === 0) return 0;
  const freq = new Uint32Array(256);
  for (let i = 0; i < bytes.length; i++) freq[bytes[i]]++;
  let entropy = 0;
  const len = bytes.length;
  for (let i = 0; i < 256; i++) {
    if (freq[i] === 0) continue;
    const p = freq[i] / len;
    entropy -= p * Math.log2(p);
  }
  return entropy;
}
