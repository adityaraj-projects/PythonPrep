export type QuizType = 'week' | 'topic' | 'random' | 'mock' | 'course';
export type Difficulty = 'easy' | 'medium' | 'hard';
export type AnswerOption = 'A' | 'B' | 'C' | 'D';

export interface PracticeTopic {
  id: string;
  title: string;
  question_count: number;
  difficulty_counts: Record<Difficulty, number>;
}

export interface PublishedWeek {
  id: string;
  week_number: number;
  title: string;
  question_count: number;
  difficulty_counts: Record<Difficulty, number>;
  topics: PracticeTopic[];
}

export interface PracticeCatalog {
  total_questions: number;
  difficulty_counts: Record<Difficulty, number>;
  weeks: PublishedWeek[];
}

export interface CourseWeek {
  week_number: number;
  title: string;
}

export interface QuizQuestion {
  id: string;
  week_id: string;
  topic_id: string | null;
  question_text: string;
  options: Record<AnswerOption, string>;
  difficulty: Difficulty;
}

export interface StartedQuiz {
  session_id: string;
  quiz_type: QuizType;
  started_at: string;
  time_limit_seconds: number | null;
  questions: QuizQuestion[];
}

export interface CheckedAnswer {
  is_correct: boolean;
  correct_option: AnswerOption;
  explanation: string;
}

export interface QuestionReview {
  question_id: string;
  question_text: string;
  week_id?: string;
  topic_id?: string | null;
  options: Record<AnswerOption, string>;
  selected_option: AnswerOption | null;
  correct_option: AnswerOption;
  is_correct: boolean;
  explanation: string;
  difficulty: Difficulty;
}

export interface PerformanceBreakdown {
  week_id?: string;
  week_number?: number;
  topic_id?: string | null;
  title: string;
  total_questions: number;
  correct_answers: number;
  score: number;
}

export interface QuizResult {
  attempt_id?: string;
  quiz_type: QuizType;
  total_questions: number;
  correct_answers: number;
  incorrect_answers: number;
  unanswered_questions: number;
  score: number;
  accuracy: number;
  time_taken_seconds: number;
  completed_at: string;
  review: QuestionReview[];
  week_breakdown?: PerformanceBreakdown[];
  topic_breakdown?: PerformanceBreakdown[];
}

export interface QuizAttemptSummary extends QuizResult {
  attempt_id: string;
}

export interface StartQuizOptions {
  quizType: QuizType;
  questionCount: number;
  weekId?: string;
  topicId?: string;
  difficulty?: Difficulty;
  timeLimitSeconds?: number;
}
