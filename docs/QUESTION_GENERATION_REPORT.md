# DataPrep question generation report

**Date:** 2026-11-28  
**Status:** All 12 week banks and local PDF study-material folders are prepared. Supabase upload status is not fully verified.

## Questions

The project now has 100 MCQs for each of Weeks 1–12: 1,200 total, with 30 easy, 40 medium, and 30 hard per week. Each new Week 2–6 question includes four options, a correct answer, an explanation, and a source filename/page. Week 2–6 banks passed the local question-bank validator with no errors or duplicate stems.

## Study materials

PDFs for all 12 weeks have been staged under `data/study-materials/week-NN/`, with page-level extracted text and a material manifest. Local staging does not itself create Supabase `materials` rows or publish PDFs.

The Admin Materials page now has a folder uploader. Selecting the unzipped `NPTEL Data` folder assigns PDFs by `NPTEL Week N`, extracts text, uploads and publishes new files, publishes matching existing files, and skips duplicates. The MCQ importer accepts multiple week JSON files, creates missing topic rows, checks source material filenames and extracted page text, and stores questions as unpublished drafts.

The authenticated Supabase admin workflow still needs to be run in the browser to make any not-yet-uploaded materials and Week 2–6 questions visible to students. Review imported drafts before approving and publishing them.
