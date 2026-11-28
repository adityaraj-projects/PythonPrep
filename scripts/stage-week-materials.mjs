import fs from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';

const projectRoot = process.cwd();
const sourceRoot = process.argv[2];
const weekNumbers = process.argv.slice(3).map(Number);

if (!sourceRoot || weekNumbers.length === 0
  || weekNumbers.some((week) => !Number.isInteger(week) || week < 1 || week > 12)) {
  console.error('Usage: node scripts/stage-week-materials.mjs <nptel-root> <week> [week ...]');
  process.exit(2);
}

for (const week of weekNumbers) {
  const weekLabel = String(week).padStart(2, '0');
  const sourceDirectory = path.join(sourceRoot, `NPTEL Week ${week}`);
  const pdfPaths = [];
  async function collectPdfs(directory) {
    for (const entry of await fs.readdir(directory, { withFileTypes: true })) {
      const entryPath = path.join(directory, entry.name);
      if (entry.isDirectory()) await collectPdfs(entryPath);
      else if (entry.isFile() && entry.name.toLowerCase().endsWith('.pdf')) pdfPaths.push(entryPath);
    }
  }
  await collectPdfs(sourceDirectory);
  if (!pdfPaths.length) throw new Error(`Week ${week}: no PDFs found in ${sourceDirectory}`);
  pdfPaths.sort((a, b) => path.basename(a).localeCompare(path.basename(b)));

  const materialDirectory = path.join(projectRoot, 'data', 'study-materials', `week-${weekLabel}`);
  await fs.mkdir(materialDirectory, { recursive: true });
  const sources = [];
  const materials = [];

  for (const pdfPath of pdfPaths) {
    const fileName = path.basename(pdfPath);
    const bytes = new Uint8Array(await fs.readFile(pdfPath));
    const loadingTask = getDocument({
      data: bytes,
      standardFontDataUrl: pathToFileURL(`${path.join(projectRoot, 'node_modules', 'pdfjs-dist', 'standard_fonts')}${path.sep}`).href,
    });
    const document = await loadingTask.promise;
    const pages = [];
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
    const pageCount = document.numPages;
    await loadingTask.destroy();
    await fs.copyFile(pdfPath, path.join(materialDirectory, fileName));
    sources.push({ source: fileName, pages });
    const extractedCharacters = pages.reduce((sum, page) => sum + page.text.length, 0);
    materials.push({
      week_number: week,
      title: path.parse(fileName).name.replace(/[_-]+/g, ' ').trim(),
      description: `Week ${week} course PDF: ${path.parse(fileName).name.replace(/[_-]+/g, ' ').trim()}.`,
      file_name: fileName,
      file_type: 'pdf',
      file_size: bytes.length,
      page_count: pageCount,
      extracted_characters: extractedCharacters,
      sparse_extracted_pages: pages.filter((page) => page.text.length < 80).map((page) => page.page),
      local_file: `data/study-materials/week-${weekLabel}/${fileName}`,
      is_published: false,
      website_upload_status: 'not_verified',
    });
  }

  await fs.writeFile(path.join(materialDirectory, `week-${weekLabel}-source.json`), JSON.stringify({ week, sources }, null, 2) + '\n');
  await fs.writeFile(path.join(materialDirectory, 'material-manifest.json'), JSON.stringify({
    week_number: week,
    storage_bucket: 'dataprep-materials',
    materials,
  }, null, 2) + '\n');
  const count = sources.reduce((sum, source) => sum + source.pages.length, 0);
  console.log(`Week ${week}: staged ${materials.length} PDFs; extracted ${count} text pages.`);
}
