declare module "canvas" {
  export function createCanvas(width: number, height: number): any;
}

declare module "pdfjs-dist/legacy/build/pdf.mjs" {
  export function getDocument(params: { data: Uint8Array }): { promise: Promise<any> };
}
