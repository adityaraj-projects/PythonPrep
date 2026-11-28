import type { AnswerOption, Difficulty } from '../practice/types';

export interface GeneratedMcq {
  question_text: string;
  option_a: string;
  option_b: string;
  option_c: string;
  option_d: string;
  correct_option: AnswerOption;
  explanation: string;
  difficulty: Difficulty;
  source_material_id: string;
  source_page: number | null;
}

const options: AnswerOption[] = ['A', 'B', 'C', 'D'];
const difficulties: Difficulty[] = ['easy', 'medium', 'hard'];

export function validateGeneratedMcqs(value: unknown, sourceMaterialIds: string[]): GeneratedMcq[] {
  if (!Array.isArray(value) || value.length === 0) {
    throw new Error('The generator returned no questions.');
  }

  const seen = new Set<string>();
  return value.map((candidate, index) => {
    if (typeof candidate !== 'object' || candidate === null || Array.isArray(candidate)) {
      throw new Error(`Generated question ${index + 1} is not an object.`);
    }

    const item = candidate as Record<string, unknown>;
    const requiredTextFields = [
      'question_text', 'option_a', 'option_b', 'option_c', 'option_d', 'explanation',
    ] as const;
    for (const field of requiredTextFields) {
      if (typeof item[field] !== 'string' || item[field].trim().length === 0) {
        throw new Error(`Generated question ${index + 1} is missing ${field}.`);
      }
    }
    if (!options.includes(item.correct_option as AnswerOption)) {
      throw new Error(`Generated question ${index + 1} has an invalid correct option.`);
    }
    if (!difficulties.includes(item.difficulty as Difficulty)) {
      throw new Error(`Generated question ${index + 1} has an invalid difficulty.`);
    }
    if (typeof item.source_material_id !== 'string' || !sourceMaterialIds.includes(item.source_material_id)) {
      throw new Error(`Generated question ${index + 1} references an unselected source material.`);
    }
    if (item.source_page !== null
      && (!Number.isInteger(item.source_page) || (item.source_page as number) < 1)) {
      throw new Error(`Generated question ${index + 1} has an invalid source page.`);
    }

    const answers = options.map((option) => String(item[`option_${option.toLowerCase()}`]).trim());
    if (new Set(answers.map((answer) => answer.toLocaleLowerCase())).size !== 4) {
      throw new Error(`Generated question ${index + 1} must have four distinct answer options.`);
    }
    const normalized = String(item.question_text).trim().toLocaleLowerCase();
    if (seen.has(normalized)) throw new Error('The generator returned duplicate questions.');
    seen.add(normalized);

    return {
      question_text: String(item.question_text).trim(),
      option_a: answers[0],
      option_b: answers[1],
      option_c: answers[2],
      option_d: answers[3],
      correct_option: item.correct_option as AnswerOption,
      explanation: String(item.explanation).trim(),
      difficulty: item.difficulty as Difficulty,
      source_material_id: item.source_material_id,
      source_page: item.source_page as number | null,
    };
  });
}
