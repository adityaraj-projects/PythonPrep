import { describe, expect, it } from 'vitest';
import { validateGeneratedMcqs } from './validateGeneratedMcqs';

const validQuestion = {
  question_text: 'Which statement is supported by the source?',
  option_a: 'First',
  option_b: 'Second',
  option_c: 'Third',
  option_d: 'Fourth',
  correct_option: 'B',
  explanation: 'The source directly states this.',
  difficulty: 'easy',
  source_material_id: 'material-1',
  source_page: 2,
};

describe('generated MCQ validation', () => {
  it('preserves selected source association and page citations', () => {
    expect(validateGeneratedMcqs([validQuestion], ['material-1'])).toEqual([validQuestion]);
  });

  it('rejects invalid answers, unselected source references, and repeated questions', () => {
    expect(() => validateGeneratedMcqs([{ ...validQuestion, correct_option: 'E' }], ['material-1']))
      .toThrow('invalid correct option');
    expect(() => validateGeneratedMcqs([{ ...validQuestion, source_material_id: 'other' }], ['material-1']))
      .toThrow('unselected source material');
    expect(() => validateGeneratedMcqs([validQuestion, validQuestion], ['material-1']))
      .toThrow('duplicate questions');
  });

  it('rejects malformed or option-incomplete responses', () => {
    expect(() => validateGeneratedMcqs([], ['material-1'])).toThrow('no questions');
    expect(() => validateGeneratedMcqs([{ ...validQuestion, option_d: '' }], ['material-1']))
      .toThrow('missing option_d');
  });
});
