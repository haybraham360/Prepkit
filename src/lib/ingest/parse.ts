import type { Page } from "./chunk";
import { cleanText } from "./chunk";

export const SUPPORTED_EXTENSIONS = ["pdf", "docx", "txt", "md", "markdown"] as const;
export type FileKind = "pdf" | "docx" | "txt" | "md" | "paste";

export class ParseError extends Error {}

export function detectKind(fileName: string, mime?: string): FileKind | null {
  const ext = fileName.toLowerCase().split(".").pop() ?? "";
  if (ext === "pdf" || mime === "application/pdf") return "pdf";
  if (ext === "docx" || mime === "application/vnd.openxmlformats-officedocument.wordprocessingml.document")
    return "docx";
  if (ext === "md" || ext === "markdown") return "md";
  if (ext === "txt" || mime === "text/plain") return "txt";
  return null;
}

/** Check magic bytes so a renamed file can't slip through the extension check. */
export function sniffMatches(kind: FileKind, bytes: Uint8Array): boolean {
  if (kind === "pdf") return bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46; // %PDF
  if (kind === "docx") return bytes[0] === 0x50 && bytes[1] === 0x4b; // PK (zip)
  // text: reject if it contains NUL bytes in the first 4KB
  return !bytes.subarray(0, 4096).includes(0);
}

export async function extractPages(kind: FileKind, bytes: Uint8Array): Promise<Page[]> {
  let pages: Page[];
  switch (kind) {
    case "pdf": {
      const { extractText, getDocumentProxy } = await import("unpdf");
      const pdf = await getDocumentProxy(new Uint8Array(bytes));
      const { text } = await extractText(pdf, { mergePages: false });
      pages = (text as string[]).map((t, i) => ({ page: i + 1, text: t }));
      break;
    }
    case "docx": {
      const mammoth = await import("mammoth");
      const { value } = await mammoth.extractRawText({ buffer: Buffer.from(bytes) });
      pages = [{ page: null, text: value }];
      break;
    }
    default:
      pages = [{ page: null, text: new TextDecoder("utf-8").decode(bytes) }];
  }
  const total = pages.reduce((n, p) => n + cleanText(p.text).length, 0);
  if (total < 40) {
    throw new ParseError(
      kind === "pdf"
        ? "No readable text found. This PDF looks scanned (image-only) — export it with text, or paste the text instead."
        : "This file has no readable text.",
    );
  }
  return pages;
}
