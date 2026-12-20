// Hand-pinned list of validation category names used by tests as an
// independent witness against ``../../domain/registry.ts``. Order matches
// the accordion declaration in plan §Appendix A.

export const ALL_CATEGORIES = [
  'failed',
  'missing_verses',
  'missing_words',
  'structural_errors',
  'low_confidence',
  'low_confidence_v2',
  'repetitions',
  'audio_bleeding',
  'cross_verse',
  'qalqala',
  'muqattaat',
  'hidden_pause',
  'missed_waqf',
  'false_split',
  'unmarked_wasl',
] as const;

export type CategoryName = typeof ALL_CATEGORIES[number];

export const PER_SEGMENT_CATEGORIES: CategoryName[] = [
  'failed',
  'low_confidence',
  'low_confidence_v2',
  'repetitions',
  'audio_bleeding',
  'cross_verse',
  'qalqala',
  'muqattaat',
  'hidden_pause',
  'missed_waqf',
  'false_split',
  'unmarked_wasl',
];

export const CAN_IGNORE_CATEGORIES: CategoryName[] = [
  'low_confidence',
  'low_confidence_v2',
  'repetitions',
  'audio_bleeding',
  'hidden_pause',
  'false_split',
  'unmarked_wasl',
];

// Low Confidence Waqf has no Ignore button, yet an all-WASL verdict still
// records the item as ignored.
export const PERSISTS_IGNORE_CATEGORIES: CategoryName[] = [...CAN_IGNORE_CATEGORIES, 'missed_waqf'];

export const AUTO_SUPPRESS_CATEGORIES: CategoryName[] = [
  'failed',
  'missing_verses',
  'structural_errors',
  'low_confidence',
  'low_confidence_v2',
  'repetitions',
  'audio_bleeding',
  'hidden_pause',
  'missed_waqf',
  'false_split',
  'unmarked_wasl',
];
