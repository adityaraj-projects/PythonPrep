import { getDocument, GlobalWorkerOptions } from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

export interface ExtractedPdfPage {
  page: number;
  text: string;
}

export class PdfExtractionError extends Error {
  readonly status: 'invalid' | 'needs_ocr' | 'failed';

  constructor(message: string, status: 'invalid' | 'needs_ocr' | 'failed') {
    super(message);
    this.name = 'PdfExtractionError';
    this.status = status;
  }
}

const maxFileBytes = 20 * 1024 * 1024;
const minReadableCharacters = 30;
GlobalWorkerOptions.workerSrc = workerUrl;

export async function extractPdfText(file: File): Promise<ExtractedPdfPage[]> {
  if (file.type !== 'application/pdf' || file.size < 8 || file.size > maxFileBytes) {
    throw new PdfExtractionError('Choose a valid PDF no larger than 20 MB.', 'invalid');
  }

  const header = new Uint8Array(await file.slice(0, 5).arrayBuffer());
  if (new TextDecoder().decode(header) !== '%PDF-') {
    throw new PdfExtractionError('The selected file is not a valid PDF.', 'invalid');
  }

  try {
    const loadingTask = getDocument({ data: await file.arrayBuffer() });
    const document = await loadingTask.promise;
    const pages: ExtractedPdfPage[] = [];

    for (let pageNumber = 1; pageNumber <= document.numPages; pageNumber += 1) {
      const page = await document.getPage(pageNumber);
      const content = await page.getTextContent();
      const text = content.items
        .flatMap((item) => 'str' in item ? [item.str] : [])
        .join(' ')
        .replace(/\s+/g, ' ')
        .trim();
      if (text) pages.push({ page: pageNumber, text });
    }

    const charCount = pages.reduce((total, page) => total + page.text.length, 0);
    if (charCount < minReadableCharacters) {
      throw new PdfExtractionError(
        'No readable text was found. This may be a scanned PDF and requires OCR; no questions were generated.',
        'needs_ocr',
      );
    }

    return pages;
  } catch (reason) {
    if (reason instanceof PdfExtractionError) throw reason;
    throw new PdfExtractionError(
      reason instanceof Error ? `Unable to read PDF: ${reason.message}` : 'Unable to read this PDF.',
      'failed',
    );
  }
}

export function validateMaterialFile(file: File): void {
  if (file.size < 1 || file.size > maxFileBytes) {
    throw new Error('Files must be between 1 byte and 20 MB.');
  }
  const supported = new Set([
    'application/pdf',
    'image/jpeg',
    'image/png',
    'image/webp',
    'text/plain',
  ]);
  if (!supported.has(file.type)) {
    throw new Error('Supported file types are PDF, JPEG, PNG, WebP, and plain text.');
  }
}
