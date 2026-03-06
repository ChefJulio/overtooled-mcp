export interface FormatOption {
  name: string;
  label: string;
  type: "number" | "string" | "boolean" | "select";
  default: number | string | boolean;
  min?: number;
  max?: number;
  step?: number;
  options?: { value: string | number; label: string }[];
}

export interface FormatEntry {
  ext: string;
  label: string;
  category: "image" | "audio" | "video" | "text" | "document";
  canInput: boolean;
  canOutput: boolean;
  options?: FormatOption[];
}

export interface ConversionOptions {
  [key: string]: string | number | boolean;
}

export interface ConversionResult {
  outputPath: string;
  inputFormat: string;
  outputFormat: string;
  inputSize: number;
  outputSize: number;
  metadata?: Record<string, unknown>;
}
