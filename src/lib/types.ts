// Domain model shared by the Supabase backend and the demo backend.
// Column names match supabase/migrations exactly (snake_case).

export type Role = "admin" | "lecturer" | "student";
export type Locale = "uz" | "en";

export const ENROLLMENT_STATUSES = ["active", "on_leave", "graduated", "withdrawn"] as const;
export type EnrollmentStatus = (typeof ENROLLMENT_STATUSES)[number];

export const ASSIGNMENT_TYPES = [
  "essay",
  "case_study",
  "presentation",
  "research_paper",
  "legal_analysis",
  "language_exercise",
  "other",
] as const;
export type AssignmentType = (typeof ASSIGNMENT_TYPES)[number];

export const ASSIGNMENT_STATUSES = ["draft", "published", "archived"] as const;
export type AssignmentStatus = (typeof ASSIGNMENT_STATUSES)[number];

/** Statuses stored on a submission row. */
export const SUBMISSION_STATUSES = [
  "submitted",
  "under_review",
  "revision_required",
  "resubmitted",
  "graded",
  "completed",
] as const;
export type SubmissionStatus = (typeof SUBMISSION_STATUSES)[number];

/** Workflow status for a (student, assignment) pair, including derived states with no submission row. */
export const WORK_STATUSES = ["not_assigned", "assigned", ...SUBMISSION_STATUSES] as const;
export type WorkStatus = (typeof WORK_STATUSES)[number];

export const REVIEW_STATUSES = ["draft", "approved"] as const;
export type ReviewStatus = (typeof REVIEW_STATUSES)[number];

export const AI_SUGGESTION_STATUSES = ["pending", "approved", "edited", "rejected"] as const;
export type AiSuggestionStatus = (typeof AI_SUGGESTION_STATUSES)[number];

export type AiProviderId = "anthropic" | "gemini";

// ---------- Mini-tests (server-side test engine) ----------

export const TEST_STATUSES = ["draft", "published", "closed", "archived"] as const;
export type TestStatus = (typeof TEST_STATUSES)[number];

/**
 * single / multiple / true_false: auto-graded choice questions.
 * case: a "kazus" (fact pattern) with choice options, auto-graded.
 * case_open: a kazus answered in writing, graded by the lecturer.
 */
export const QUESTION_TYPES = ["single", "multiple", "true_false", "case", "case_open"] as const;
export type QuestionType = (typeof QUESTION_TYPES)[number];

export const ATTEMPT_STATUSES = ["in_progress", "submitted", "timed_out", "cancelled", "voided"] as const;
export type AttemptStatus = (typeof ATTEMPT_STATUSES)[number];

export const VIOLATION_KINDS = [
  "tab_hidden",
  "window_blur",
  "fullscreen_exit",
  "back_navigation",
  "page_reload",
  "second_window",
  "devtools",
  "screenshot",
  "print",
  "other",
] as const;
export type ViolationKind = (typeof VIOLATION_KINDS)[number];

/** Seconds allowed per question, by type. */
export type TimeLimits = Record<QuestionType, number>;

interface Timestamps {
  created_at: string;
  updated_at: string;
}

export interface Profile extends Timestamps {
  id: string;
  full_name: string;
  role: Role;
  locale: Locale;
  email: string | null;
}

export interface Group extends Timestamps {
  id: string;
  name: string;
  academic_year: string;
  description: string | null;
}

export interface Student extends Timestamps {
  id: string;
  /** Internal, anonymised student code (e.g. "LAW-24-0007"). Unique. */
  student_code: string;
  full_name: string;
  email: string | null;
  academic_year: string;
  enrollment_status: EnrollmentStatus;
  notes: string | null;
  /** Auth user linked to this student record (for the student portal). */
  profile_id: string | null;
}

export interface GroupMembership {
  id: string;
  group_id: string;
  student_id: string;
  created_at: string;
}

export interface Subject extends Timestamps {
  id: string;
  code: string;
  name_uz: string;
  name_en: string;
  description_uz: string | null;
  description_en: string | null;
  is_default: boolean;
}

export interface SubjectGroup {
  id: string;
  subject_id: string;
  group_id: string;
  created_at: string;
}

export interface Assignment extends Timestamps {
  id: string;
  code: string;
  title: string;
  subject_id: string;
  description: string | null;
  instructions: string | null;
  language: Locale;
  assignment_type: AssignmentType;
  issue_date: string | null;
  deadline: string | null;
  max_score: number;
  status: AssignmentStatus;
  created_by: string | null;
}

export interface AssignmentGroup {
  id: string;
  assignment_id: string;
  group_id: string;
  created_at: string;
}

export interface RubricCriterion extends Timestamps {
  id: string;
  assignment_id: string;
  title: string;
  description: string | null;
  max_points: number;
  weight: number;
  position: number;
}

export interface Submission extends Timestamps {
  id: string;
  code: string;
  assignment_id: string;
  student_id: string;
  current_version: number;
  status: SubmissionStatus;
  student_comment: string | null;
  submitted_at: string;
  is_late: boolean;
  revision_deadline: string | null;
  follow_up_note: string | null;
  follow_up_due: string | null;
  /** When the student confirmed the honor pledge ("this is my own work"). Null for staff uploads. */
  integrity_confirmed_at: string | null;
}

export interface SubmissionFile {
  id: string;
  submission_id: string;
  version: number;
  storage_key: string;
  original_name: string;
  mime_type: string;
  size_bytes: number;
  sha256: string;
  /** MinHash signature of the extracted text (word 5-shingles), for similarity checks. */
  fingerprint: number[] | null;
  word_count: number | null;
  uploaded_by: string | null;
  created_at: string;
}

/** A link attached to a submission version (Canva, Google Slides, Prezi…). Never fetched by the server. */
export interface SubmissionLink {
  id: string;
  submission_id: string;
  version: number;
  /** Normalised https URL. */
  url: string;
  title: string | null;
  /** Recognised service ("canva", "google_slides"… or "other"), set by the server. */
  provider: string;
  added_by: string | null;
  created_at: string;
}

export interface Review extends Timestamps {
  id: string;
  submission_id: string;
  version: number;
  reviewer_id: string | null;
  status: ReviewStatus;
  provisional_score: number | null;
  final_score: number | null;
  revision_requested: boolean;
  revision_deadline: string | null;
  ai_suggestion_id: string | null;
  reviewed_at: string | null;
  approved_at: string | null;
  approved_by: string | null;
}

export interface RubricScore {
  id: string;
  review_id: string;
  criterion_id: string;
  score: number;
  comment: string | null;
  created_at: string;
}

export interface Feedback extends Timestamps {
  id: string;
  review_id: string;
  submission_id: string;
  strengths: string | null;
  improvements: string | null;
  student_feedback: string | null;
  /** Students may only read feedback once it is released (on approval or revision request). */
  released: boolean;
}

export interface GradeHistory {
  id: string;
  submission_id: string;
  review_id: string | null;
  kind: "provisional" | "final";
  old_score: number | null;
  new_score: number | null;
  reason: string | null;
  changed_by: string | null;
  created_at: string;
}

export interface TeachingMaterial extends Timestamps {
  id: string;
  subject_id: string;
  assignment_id: string | null;
  title: string;
  description: string | null;
  storage_key: string | null;
  original_name: string | null;
  mime_type: string | null;
  size_bytes: number | null;
  external_url: string | null;
  visible_to_students: boolean;
  uploaded_by: string | null;
}

export interface AuditLog {
  id: string;
  actor_id: string | null;
  action: string;
  entity: string;
  entity_id: string | null;
  details: Record<string, unknown> | null;
  created_at: string;
}

export interface AiSuggestion {
  id: string;
  submission_id: string;
  version: number;
  provider: AiProviderId;
  model: string;
  status: AiSuggestionStatus;
  /** Raw provider output, stored separately and never shown to students. */
  raw_response: unknown;
  /** Validated, structured suggestion. */
  parsed: AiReviewResult | null;
  error: string | null;
  requested_by: string | null;
  decided_by: string | null;
  decided_at: string | null;
  created_at: string;
}

export interface AiReviewResult {
  criteria: { criterion_id: string; suggested_score: number; evidence: string; comment: string }[];
  strengths: string;
  improvements: string;
  student_feedback: string;
  provisional_total: number;
  caveats: string;
  /** Character limit at which the document text was cut, if it was. */
  truncated_at?: number | null;
}

export interface AcademicTerm extends Timestamps {
  id: string;
  name: string;
  /** YYYY-MM-DD */
  starts_on: string;
  ends_on: string;
}

export interface Test extends Timestamps {
  id: string;
  code: string;
  title: string;
  subject_id: string;
  description: string | null;
  language: Locale;
  opens_at: string | null;
  closes_at: string | null;
  /** Questions drawn at random from each topic (null = all questions of the topic). */
  per_topic: number | null;
  /** Raw points are scaled to this maximum (mini-tests: 40). */
  max_score: number;
  time_limits: TimeLimits;
  max_violations: number;
  /** Render questions through the blurred "lens" canvas. */
  lens_mode: boolean;
  require_fullscreen: boolean;
  /** Show the total score to the student right after finishing. */
  show_score_immediately: boolean;
  /** Per-question results and lecturer comments visible to students. */
  results_released: boolean;
  status: TestStatus;
  created_by: string | null;
}

export interface TestGroup {
  id: string;
  test_id: string;
  group_id: string;
  created_at: string;
}

export interface TestQuestion extends Timestamps {
  id: string;
  test_id: string;
  topic: string;
  type: QuestionType;
  case_text: string | null;
  prompt: string;
  options: string[];
  /** Indexes into `options`. Never sent to students. */
  correct: number[];
  points: number;
  /** Optional per-question time limit overriding the test's type default. */
  seconds: number | null;
  position: number;
}

export interface TestAttempt extends Timestamps {
  id: string;
  test_id: string;
  student_id: string;
  attempt_no: number;
  status: AttemptStatus;
  started_at: string;
  deadline_at: string;
  current_index: number;
  item_count: number;
  finished_at: string | null;
  cancel_reason: string | null;
  /** Random per-attempt token held only in the browser tab that started it. */
  client_nonce: string;
  ip_hash: string | null;
  user_agent: string | null;
  raw_score: number | null;
  raw_total: number | null;
  score: number | null;
  needs_manual: boolean;
}

export interface TestAttemptItem {
  id: string;
  attempt_id: string;
  position: number;
  question_id: string;
  /** Display order of options (original indexes). */
  option_order: number[];
  max_points: number;
  seconds: number;
  opened_at: string | null;
  deadline_at: string | null;
  answered_at: string | null;
  /** Chosen options as original indexes. */
  response: number[] | null;
  response_text: string | null;
  auto_points: number | null;
  manual_points: number | null;
  grader_comment: string | null;
  created_at: string;
}

export interface TestViolation {
  id: string;
  test_id: string;
  student_id: string;
  attempt_id: string | null;
  kind: ViolationKind;
  details: string | null;
  /** Set when the lecturer unlocks the student; forgiven violations no longer count. */
  forgiven: boolean;
  created_at: string;
}

// ---------- Classroom debates ----------

export const DEBATE_STATUSES = ["draft", "open", "voting", "closed"] as const;
export type DebateStatus = (typeof DEBATE_STATUSES)[number];
export const DEBATE_SIDES = ["pro", "con"] as const;
export type DebateSide = (typeof DEBATE_SIDES)[number];

export interface Debate extends Timestamps {
  id: string;
  code: string;
  /** The motion, e.g. "Personal data should never leave the country". */
  motion: string;
  description: string | null;
  subject_id: string | null;
  language: Locale;
  /** Custom names for the two sides; null = "For" / "Against". */
  pro_label: string | null;
  con_label: string | null;
  /** Speaker time on the live board's timer. */
  speaking_seconds: number;
  status: DebateStatus;
  opened_at: string | null;
  closed_at: string | null;
  created_by: string | null;
}

export interface DebateGroup {
  id: string;
  debate_id: string;
  group_id: string;
  created_at: string;
}

export interface DebateParticipant extends Timestamps {
  id: string;
  debate_id: string;
  student_id: string;
  side: DebateSide;
  /** Set when the lecturer assigned the side (students then cannot switch). */
  assigned_by_lecturer: boolean;
}

export interface DebateArgument {
  id: string;
  debate_id: string;
  student_id: string | null;
  side: DebateSide;
  kind: "argument" | "rebuttal";
  reply_to: string | null;
  body: string;
  /** Marked by the lecturer as a strong point. */
  highlighted: boolean;
  /** Hidden by the lecturer (moderation); the author still sees it. */
  hidden: boolean;
  created_at: string;
}

export interface DebateVote {
  id: string;
  debate_id: string;
  student_id: string;
  side: DebateSide;
  created_at: string;
}

export interface TableMap {
  profiles: Profile;
  students: Student;
  groups: Group;
  group_memberships: GroupMembership;
  subjects: Subject;
  subject_groups: SubjectGroup;
  assignments: Assignment;
  assignment_groups: AssignmentGroup;
  rubric_criteria: RubricCriterion;
  submissions: Submission;
  submission_files: SubmissionFile;
  submission_links: SubmissionLink;
  reviews: Review;
  rubric_scores: RubricScore;
  feedback: Feedback;
  grade_history: GradeHistory;
  teaching_materials: TeachingMaterial;
  audit_logs: AuditLog;
  ai_suggestions: AiSuggestion;
  academic_terms: AcademicTerm;
  tests: Test;
  test_groups: TestGroup;
  test_questions: TestQuestion;
  test_attempts: TestAttempt;
  test_attempt_items: TestAttemptItem;
  test_violations: TestViolation;
  debates: Debate;
  debate_groups: DebateGroup;
  debate_participants: DebateParticipant;
  debate_arguments: DebateArgument;
  debate_votes: DebateVote;
}

export type TableName = keyof TableMap;
export type Row<T extends TableName> = TableMap[T];

export const TABLES: TableName[] = [
  "profiles",
  "students",
  "groups",
  "group_memberships",
  "subjects",
  "subject_groups",
  "assignments",
  "assignment_groups",
  "rubric_criteria",
  "submissions",
  "submission_files",
  "submission_links",
  "reviews",
  "rubric_scores",
  "feedback",
  "grade_history",
  "teaching_materials",
  "audit_logs",
  "ai_suggestions",
  "academic_terms",
  "tests",
  "test_groups",
  "test_questions",
  "test_attempts",
  "test_attempt_items",
  "test_violations",
  "debates",
  "debate_groups",
  "debate_participants",
  "debate_arguments",
  "debate_votes",
];

export interface SessionUser {
  id: string;
  role: Role;
  full_name: string;
  email: string | null;
  /** Set when role === "student": the linked students.id */
  student_id: string | null;
}
