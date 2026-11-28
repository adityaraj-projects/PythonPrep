export interface LearningWeek {
  id: string;
  week_number: number;
  title: string;
  description: string;
  display_order: number;
}

export interface LearningTopic {
  id: string;
  week_id: string;
  title: string;
  description: string;
  display_order: number;
}

export interface LearningMaterial {
  id: string;
  week_id: string;
  topic_id: string | null;
  title: string;
  description: string;
  file_name: string | null;
  file_type: string;
  file_url?: string;
  storage_path: string | null;
  created_at?: string;
  updated_at?: string;
}

export interface TopicProgress {
  week_id: string;
  topic_id: string;
  is_completed: boolean;
  completed_at: string | null;
}

export interface LearningActivity {
  id: string;
  week_id: string;
  topic_id: string | null;
  material_id: string | null;
  accessed_at: string;
}

export interface StudentLearningData {
  weeks: LearningWeek[];
  topics: LearningTopic[];
  materials: LearningMaterial[];
  progress: TopicProgress[];
  bookmarkedMaterialIds: string[];
  activity: LearningActivity[];
}

export interface LearningSummary {
  totalTopics: number;
  completedTopics: number;
  completedWeeks: number;
  overallProgress: number;
}
