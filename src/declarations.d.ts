declare module "canvas" {
  export function createCanvas(width: number, height: number): any;
}

declare module "ffprobe-static" {
  const ffprobe: { path: string };
  export default ffprobe;
}

declare module "pdfjs-dist/legacy/build/pdf.mjs" {
  export function getDocument(params: { data: Uint8Array }): { promise: Promise<any> };
}
