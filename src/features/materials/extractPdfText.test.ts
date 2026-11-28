import { describe, expect, it, vi } from 'vitest';
import { extractPdfText, PdfExtractionError, validateMaterialFile } from './extractPdfText';

const pdfFixture = vi.hoisted(() => ({
  pageText: 'A readable page with enough characters for a PDF extraction test.',
}));
vi.mock('pdfjs-dist', () => ({
  GlobalWorkerOptions: { workerSrc: '' },
  getDocument: () => ({
    promise: Promise.resolve({
      numPages: 1,
      getPage: async () => ({
        getTextContent: async () => ({
          items: [{ str: pdfFixture.pageText }],
        }),
      }),
    }),
  }),
}));

describe('study material file processing', () => {
  it('accepts supported document formats and rejects unsupported file types', () => {
    expect(() => validateMaterialFile(new File(['notes'], 'notes.txt', { type: 'text/plain' }))).not.toThrow();
    expect(() => validateMaterialFile(new File(['data'], 'archive.zip', { type: 'application/zip' })))
      .toThrow('Supported file types');
  });

  it('extracts readable text while preserving PDF page numbers', async () => {
    pdfFixture.pageText = 'A readable page with enough characters for a PDF extraction test.';
    const pdf = new File(['%PDF-1.7'], 'notes.pdf', { type: 'application/pdf' });
    await expect(extractPdfText(pdf)).resolves.toEqual([{ page: 1, text: pdfFixture.pageText }]);
  });

  it('rejects a PDF with no readable text instead of silently treating it as extracted', async () => {
    pdfFixture.pageText = '';
    const pdf = new File(['%PDF-1.7'], 'scan.pdf', { type: 'application/pdf' });
    const error = await extractPdfText(pdf).catch((reason: unknown) => reason);
    expect(error).toBeInstanceOf(PdfExtractionError);
    expect(error).toMatchObject({ status: 'needs_ocr' });
  });
});
