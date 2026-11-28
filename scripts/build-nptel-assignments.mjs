import fs from 'node:fs/promises';
import path from 'node:path';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { getDocument, GlobalWorkerOptions } from 'pdfjs-dist/legacy/build/pdf.mjs';

const root = process.cwd();
const require = createRequire(import.meta.url);
GlobalWorkerOptions.workerSrc = pathToFileURL(require.resolve('pdfjs-dist/legacy/build/pdf.worker.mjs')).href;
const optionNames = ['A', 'B', 'C', 'D'];
const errors = [];
const cleanText = (value) => value
  .replace(/â€™/g, '’')
  .replace(/â€˜/g, '‘')
  .replace(/â€œ/g, '“')
  .replace(/â€/g, '”')
  .replace(/â€“/g, '–')
  .replace(/â€”/g, '—')
  .replace(/Â /g, ' ')
  .replace(/\s+/g, ' ')
  .trim();

function linesFrom(items) {
  const lines = new Map();
  for (const item of items) {
    if (!('str' in item) || !item.str.trim()) continue;
    const y = Math.round(item.transform[5]);
    const line = lines.get(y) ?? [];
    line.push({ x: Math.round(item.transform[4]), text: item.str.trim() });
    lines.set(y, line);
  }
  return [...lines.entries()]
    .sort((a, b) => b[0] - a[0])
    .map(([y, parts]) => ({ y, parts: parts.sort((a, b) => a.x - b.x) }));
}

function extractQuestions(pages) {
  const questions = [];
  let current = null;
  for (const [pageIndex, page] of pages.entries()) {
    if (/Answer Key/i.test(page.text)) continue;
    const pageLines = linesFrom(page.items);
    const inlineQuestionMarkers = pageLines.flatMap((line) => line.parts
      .filter((part) => part.x <= 85 && /^\d{1,2}\.\s+\S/.test(part.text)));
    const questionMarkerX = inlineQuestionMarkers.length
      ? Math.min(...inlineQuestionMarkers.map((part) => part.x))
      : Math.min(...pageLines.flatMap((line) => line.parts
        .filter((part) => /^\d{1,2}\.$/.test(part.text)).map((part) => part.x)));
    for (const line of pageLines) {
      const marker = line.parts.find((part) => part.x <= questionMarkerX + 3
        && (/^\d{1,2}\.$/.test(part.text) || /^\d{1,2}\.\s+\S/.test(part.text)));
      if (marker) {
        if (current) questions.push(current);
        current = { number: Number(marker.text.match(/^(\d{1,2})\./)[1]), page: pageIndex + 1, stem: '', options: [], optionMode: false };
        const inlineStem = marker.text.replace(/^\d{1,2}\.\s*/, '').trim();
        if (inlineStem) current.stem = inlineStem;
      }
      if (!current) continue;
      const parts = line.parts.filter((part) => part !== marker);
      if (!parts.length) continue;

      let text = parts.map((part) => part.text).join(' ').trim();
      const optionStart = parts.findIndex((part) => /^(\d{1,2})\.(?:\s|$)/.test(part.text));
      if (optionStart >= 0) {
        current.optionMode = true;
        const prefix = parts.slice(0, optionStart).map((part) => part.text).join(' ').trim();
        if (prefix) current.stem = `${current.stem} ${prefix}`.trim();
        let partsAfterMarker = parts.slice(optionStart);
        const firstMarker = partsAfterMarker[0].text.match(/^(\d{1,2})\.(?:\s+(.*))?$/);
        if (firstMarker) {
          const optionNumber = Number(firstMarker[1]);
          const inlineText = (firstMarker[2] ?? '').trim();
          const suffixText = partsAfterMarker.slice(1).map((part) => part.text).join(' ').trim();
          current.options.push({ source_number: optionNumber, text: [inlineText, suffixText].filter(Boolean).join(' ') });
          partsAfterMarker = [];
        }
        const remaining = partsAfterMarker.map((part) => part.text).join(' ').trim();
        if (remaining && current.options.length) current.options.at(-1).text += ` ${remaining}`;
      } else if (!current.optionMode) {
        current.stem = `${current.stem} ${text}`.trim();
      } else if (current.options.length) {
        current.options.at(-1).text += ` ${text}`;
      }
    }
  }
  if (current) questions.push(current);
  return questions.filter((question) => question.number >= 1 && question.number <= 15);
}

function extractAnswerKey(pageText) {
  const start = pageText.search(/Answer Type/i);
  const text = start >= 0 ? pageText.slice(start + 'Answer Type'.length) : pageText;
  const answers = new Map();
  for (const match of text.matchAll(/(?:^|\s)(\d{1,2})\s+([1-6](?:\s*,\s*[1-6])*)\s+(MCQ|MSQ)(?=\s|$)/g)) {
    const number = Number(match[1]);
    if (number >= 1 && number <= 15) {
      answers.set(number, {
        source_numbers: match[2].split(',').map((value) => Number(value.trim())),
        type: match[3].toUpperCase() === 'MSQ' ? 'multiple' : 'single',
      });
    }
  }
  return answers;
}

function mapAnswer(question, answer) {
  return answer.source_numbers.map((sourceNumber) => {
    const exact = question.options.findIndex((option) => option.source_number === sourceNumber);
    const index = exact >= 0 ? exact : sourceNumber - 1;
    if (index < 0 || index >= question.options.length) throw new Error(`Cannot map answer ${sourceNumber} for question ${question.number}.`);
    return optionNames[index];
  });
}

for (let week = 1; week <= 12; week += 1) {
  const directory = path.join(root, 'data', 'nptel-assignments', `week-${String(week).padStart(2, '0')}`);
  const pdfName = (await fs.readdir(directory)).find((name) => name.toLowerCase().endsWith('.pdf'));
  if (!pdfName) { errors.push(`Week ${week}: no PDF found.`); continue; }
  const pdfBytes = new Uint8Array(await fs.readFile(path.join(directory, pdfName)));
  const document = await getDocument({ data: pdfBytes }).promise;
  const pages = [];
  for (let pageNumber = 1; pageNumber <= document.numPages; pageNumber += 1) {
    const page = await document.getPage(pageNumber);
    const content = await page.getTextContent();
    const items = content.items.filter((item) => 'str' in item);
    pages.push({
      items,
      text: items.map((item) => item.str).join(' ').replace(/\s+/g, ' ').trim(),
    });
  }
  const questionRows = extractQuestions(pages);
  const answerKey = extractAnswerKey(pages.at(-1)?.text ?? '');
  const weekErrors = [];
  if (questionRows.length !== 15) weekErrors.push(`Found ${questionRows.length} questions, expected 15.`);
  if (answerKey.size !== 15) weekErrors.push(`Found ${answerKey.size} answer-key entries, expected 15.`);

  const outputQuestions = questionRows.map((question) => {
    const answer = answerKey.get(question.number);
    if (!answer) { weekErrors.push(`Question ${question.number} has no key entry.`); return null; }
    const options = question.options.map((option) => option.text.replace(/\s+/g, ' ').trim());
    if (!question.stem.trim()) weekErrors.push(`Question ${question.number} has an empty stem.`);
    if (options.length !== 4 || options.some((option) => !option)) weekErrors.push(`Question ${question.number} has ${options.length} option(s), expected four.`);
    const correctOptions = mapAnswer(question, answer);
    if ((answer.type === 'single' && correctOptions.length !== 1) || (answer.type === 'multiple' && correctOptions.length < 2)) {
      weekErrors.push(`Question ${question.number} type does not match its answer key.`);
    }
    const answerLabel = correctOptions.join(', ');
    const answerText = correctOptions.map((letter) => `${letter}. ${options[optionNames.indexOf(letter)]}`).join('; ');
    const explanation = answer.type === 'single'
      ? `The supplied answer key marks ${answerText} as correct. This option directly answers the question: ${question.stem.trim()}`
      : `The supplied answer key marks ${answerText} as correct. Select every listed option; together they satisfy the condition in the question.`;
    return {
      question_number: question.number,
      question_type: answer.type,
      question_text: cleanText(question.stem),
      options: options.map(cleanText),
      correct_options: correctOptions,
      correct_answer_label: answerLabel,
      explanation: cleanText(explanation),
      source_page: question.page,
    };
  }).filter(Boolean);

  const output = {
    week_number: week,
    title: `NPTEL Assignment ${week}`,
    source_file: pdfName,
    question_count: outputQuestions.length,
    questions: outputQuestions,
    validation_errors: weekErrors,
  };
  await fs.writeFile(path.join(directory, 'assignment-bank.json'), `${JSON.stringify(output, null, 2)}\n`, 'utf8');
  console.log(`Week ${week}: ${outputQuestions.length} parsed questions; ${weekErrors.length} validation issues.`);
  errors.push(...weekErrors.map((error) => `Week ${week}: ${error}`));
}

if (errors.length) {
  console.error(errors.join('\n'));
  process.exitCode = 1;
}
