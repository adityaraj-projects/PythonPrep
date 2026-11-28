import fs from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';

const projectRoot = process.cwd();
const sourceRoot = process.argv[2];
const requestedWeek = process.argv[3] ? Number(process.argv[3]) : null;
const bankRoot = path.join(projectRoot, 'data', 'question-bank');
const expectedFields = [
  'question_id',
  'week_number',
  'topic_name',
  'question_text',
  'option_a',
  'option_b',
  'option_c',
  'option_d',
  'correct_option',
  'explanation',
  'difficulty',
  'source_material_name',
  'source_page',
  'is_published',
  'review_status',
].sort();
const expectedDifficulties = { easy: 30, medium: 40, hard: 30 };
const errors = [];
const warnings = [];
const records = [];
const duplicateStems = [];
const stemByText = new Map();
const globalIds = new Set();
// Preserve a leading minus sign so numerically distinct options such as -0.6
// and 0.6 are not collapsed into the same normalized value.
const normalize = (value) => value
  .toLocaleLowerCase('en')
  .replace(/[−–]/g, '-')
  .replace(/[^a-z0-9-]+/g, ' ')
  .replace(/\s+/g, ' ')
  .trim();

if (!sourceRoot) {
  console.error('Usage: node scripts/validate-question-bank.mjs <week-source-directory> [week-number]');
  process.exit(2);
}
if (requestedWeek !== null && (!Number.isInteger(requestedWeek) || requestedWeek < 1 || requestedWeek > 12)) {
  console.error('Week number must be an integer from 1 through 12.');
  process.exit(2);
}

const weeksToValidate = requestedWeek === null
  ? Array.from({ length: 12 }, (_, index) => index + 1)
  : [requestedWeek];

for (const week of weeksToValidate) {
  const weekLabel = String(week).padStart(2, '0');
  const bankPath = path.join(bankRoot, `week-${weekLabel}.json`);
  const sourcePath = path.join(sourceRoot, `week-${weekLabel}-source.json`);

  let questions;
  let source;
  try {
    questions = JSON.parse(await fs.readFile(bankPath, 'utf8'));
    source = JSON.parse(await fs.readFile(sourcePath, 'utf8'));
  } catch (error) {
    errors.push(`Week ${week}: unable to read bank/source JSON (${error.message})`);
    continue;
  }

  if (!Array.isArray(questions)) {
    errors.push(`Week ${week}: bank data must be a JSON array`);
    continue;
  }
  if (source.week !== week || !Array.isArray(source.sources)) {
    errors.push(`Week ${week}: source manifest has an invalid week or sources field`);
    continue;
  }

  const sourcePages = new Map();
  for (const material of source.sources) {
    if (typeof material.source !== 'string' || !Array.isArray(material.pages)) continue;
    for (const page of material.pages) {
      sourcePages.set(`${material.source}\u0000${page.page}`, page.text);
    }
  }
  const counts = { easy: 0, medium: 0, hard: 0 };
  for (let index = 0; index < questions.length; index += 1) {
    const question = questions[index];
    const label = `Week ${week}, record ${index + 1}`;
    if (!question || typeof question !== 'object' || Array.isArray(question)) {
      errors.push(`${label}: record must be an object`);
      continue;
    }

    const actualFields = Object.keys(question).sort();
    if (JSON.stringify(actualFields) !== JSON.stringify(expectedFields)) {
      errors.push(`${label}: fields do not match the interchange schema`);
    }
    if (question.week_number !== week) errors.push(`${label}: week_number does not match its file`);
    if (question.question_id !== `DP-W${weekLabel}-${String(index + 1).padStart(3, '0')}`) {
      errors.push(`${label}: question_id is missing or out of sequence`);
    }
    if (typeof question.question_id === 'string') {
      if (globalIds.has(question.question_id)) errors.push(`${label}: duplicate question_id ${question.question_id}`);
      globalIds.add(question.question_id);
    }

    for (const field of ['topic_name', 'question_text', 'explanation', 'source_material_name']) {
      if (typeof question[field] !== 'string' || question[field].trim() === '') {
        errors.push(`${label}: ${field} must be a non-empty string`);
      }
    }
    if (!Number.isInteger(question.source_page) || question.source_page < 1) {
      errors.push(`${label}: source_page must be a positive integer`);
    } else if (typeof question.source_material_name === 'string') {
      const sourceText = sourcePages.get(`${question.source_material_name}\u0000${question.source_page}`);
      if (sourceText === undefined || sourceText.trim() === '') {
        errors.push(`${label}: cited source filename/page does not contain extracted text`);
      } else if (sourceText.trim().length < 80) {
        warnings.push(`${label}: cited PDF page has sparse extracted text; verify manually`);
      }
    }

    const options = ['option_a', 'option_b', 'option_c', 'option_d'].map((field) => question[field]);
    if (options.some((option) => typeof option !== 'string' || option.trim() === '')) {
      errors.push(`${label}: all four options must be non-empty strings`);
    } else if (new Set(options.map(normalize)).size !== 4) {
      errors.push(`${label}: options must be distinct`);
    }
    if (!['A', 'B', 'C', 'D'].includes(question.correct_option)) {
      errors.push(`${label}: correct_option must be A, B, C, or D`);
    }
    if (typeof question.difficulty !== 'string' || !Object.hasOwn(counts, question.difficulty)) {
      errors.push(`${label}: difficulty must be easy, medium, or hard`);
    } else {
      counts[question.difficulty] += 1;
    }
    if (question.is_published !== false || question.review_status !== 'draft') {
      errors.push(`${label}: imported question must remain unpublished with draft review status`);
    }

    const stem = normalize(question.question_text ?? '');
    if (stem) {
      const previous = stemByText.get(stem);
      if (previous) duplicateStems.push({ week, first: previous, duplicate: question.question_id });
      else stemByText.set(stem, question.question_id);
    }
    records.push(question);
  }

  if (questions.length !== 100) errors.push(`Week ${week}: expected 100 records, found ${questions.length}`);
  for (const [difficulty, expected] of Object.entries(expectedDifficulties)) {
    if (counts[difficulty] !== expected) {
      errors.push(`Week ${week}: expected ${expected} ${difficulty}, found ${counts[difficulty]}`);
    }
  }
}

if (duplicateStems.length > 0) {
  errors.push(`Found ${duplicateStems.length} exact normalized duplicate stems`);
}

const stemTokens = records.map((record) => {
  const words = normalize(record.question_text ?? '').split(' ').filter(Boolean);
  if (words.length < 2) return new Set(words);
  return new Set(words.slice(1).map((word, index) => `${words[index]} ${word}`));
});
const nearDuplicates = [];
for (let left = 0; left < records.length; left += 1) {
  for (let right = left + 1; right < records.length; right += 1) {
    const first = stemTokens[left];
    const second = stemTokens[right];
    if (first.size < 3 || second.size < 3) continue;
    let intersection = 0;
    for (const token of first) if (second.has(token)) intersection += 1;
    const union = first.size + second.size - intersection;
    const similarity = union === 0 ? 0 : intersection / union;
    if (similarity >= 0.8) {
      nearDuplicates.push({
        first: records[left].question_id,
        second: records[right].question_id,
        similarity: Number(similarity.toFixed(2)),
      });
    }
  }
}
if (nearDuplicates.length > 0) {
  warnings.push(`Found ${nearDuplicates.length} likely near-duplicate stem pairs; review manually`);
}

const summary = {
  questionCount: records.length,
  uniqueQuestionIds: globalIds.size,
  exactDuplicateStems: duplicateStems.length,
  nearDuplicateStemPairs: nearDuplicates.length,
  nearDuplicateExamples: nearDuplicates.slice(0, 100),
  weekCounts: weeksToValidate.map((week) => {
    const weekRecords = records.filter((record) => record.week_number === week);
    return {
      week,
      total: weekRecords.length,
      easy: weekRecords.filter((record) => record.difficulty === 'easy').length,
      medium: weekRecords.filter((record) => record.difficulty === 'medium').length,
      hard: weekRecords.filter((record) => record.difficulty === 'hard').length,
    };
  }),
  errors,
  warnings,
};

console.log(JSON.stringify(summary, null, 2));
if (errors.length > 0) process.exit(1);
