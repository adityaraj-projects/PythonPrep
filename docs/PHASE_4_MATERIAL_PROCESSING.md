# Phase 4: Material processing

## Supported processing

The admin upload flow validates file type and a 20 MB size limit before
uploading to the private `dataprep-materials` Storage bucket.

- PDF: `pdfjs-dist` extracts readable text page-by-page in the admin browser.
  Page numbers are retained for source citations.
- Plain text: stored as one extracted page.
- JPEG, PNG, and WebP: uploaded as learner resources; image OCR is not
  implemented.
- Scanned or otherwise unreadable PDFs: marked `needs_ocr`, with a clear
  message. Generation is blocked until readable text is available.

Extracted pages and text are stored in `public.material_extractions`. The table
is RLS-protected and only admins can read or change its contents. Students and
anonymous visitors access published files through Storage policies and
short-lived signed URLs, not through the extraction table.

## Upload and replacement behavior

New materials start unpublished. Upload first creates the material metadata,
stores the object, and then records extraction status. Failures are reported
in the admin UI; check the Storage bucket and `materials`/`material_extractions`
records if a failed upload needs operational cleanup.

Replacing a source file refreshes its extraction data. Replacement is refused
when a question has a source reference to that material so citations remain
meaningful. If extracted text cannot be read, the resource can still be
published as a learner file, but it is unavailable as a question-generation
source.

## Limitations

- OCR for scanned PDFs and images is not provided.
- Extraction is performed in the administrator's browser; keep the upload size
  limit appropriate for the deployed client environment.
- There is no background job queue or automatic retry.
- PDF support depends on the bundled PDF.js worker.

Review the file handling and access policies in
`supabase/migrations/20261110240000_phase4_content_management.sql` before
changing the bucket, size limits, or extraction permissions.
