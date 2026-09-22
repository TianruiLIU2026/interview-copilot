import type { InterviewSource } from "./research";

export const ANALYSIS_RULE_VERSION = "normalization-preparation-family-v1";
export const CATEGORIES = ["产品与业务", "AI 与技术", "项目与协作", "职业动机与岗位认知"] as const;
export type QuestionCategory = (typeof CATEGORIES)[number];
export const CATEGORY_LABELS: Record<QuestionCategory, string> = {
  "产品与业务": "产品与业务", "AI 与技术": "AI 与技术", "项目与协作": "项目与协作", "职业动机与岗位认知": "职业动机与岗位认知",
};
export type QuestionRelevance = "A" | "B" | "C" | "excluded";
/** 规范化结果的固定一级主题；抽取阶段的中文分类仍保留作兼容输入。 */
export const NORMALIZED_CATEGORIES = ["product_and_user", "business_and_strategy", "technical_and_ai", "general"] as const;
export type NormalizedQuestionCategory = (typeof NORMALIZED_CATEGORIES)[number];
export const NORMALIZED_CATEGORY_LABELS: Record<NormalizedQuestionCategory, string> = {
  product_and_user: "产品与用户", business_and_strategy: "业务与战略", technical_and_ai: "技术与 AI", general: "通用能力",
};
export type PreparationRelevance = "strong" | "relevant" | "other";
export const PREPARATION_FAMILIES = [
  "motivation_and_fit", "career_and_background", "project_experience", "product_design_and_prioritization",
  "user_and_market", "metrics_and_analysis", "business_strategy_and_competition", "company_and_role_understanding",
  "customer_and_stakeholder_management", "cross_functional_collaboration", "technical_architecture_and_delivery",
  "ai_product_and_model", "commercialization_pricing_and_cost",
] as const;
export type PreparationFamily = (typeof PREPARATION_FAMILIES)[number];
export type ExperienceType = "firsthand" | "secondhand" | "unknown";
export type SourceUsage = "primary" | "supplementary" | "exclude";
/** 岗位/来源批量筛选阶段的初步来源用途；展示阶段仍以可定位证据最终审定。 */
export type ScreeningSourceType = "firsthand" | "supplementary" | "exclude";
export type RoleMatch = "exact" | "adjacent" | "mismatch" | "unknown";
export type QuestionQualityDecision = "keep" | "filter";
export type SourceExperience = {
  source_company: string | null; source_job_title: string | null;
  experience_type: ExperienceType; experience_evidence: string; experience_reason: string;
  experience_evidence_start: number; experience_evidence_end: number;
  source_usage?: SourceUsage;
};
export type ExtractedQuestion = {
  id: string; post_key: string; source: InterviewSource; source_post_id: string;
  normalized_question: string; original_question: string;
  category: QuestionCategory; topic: string | null; context: string;
  evidence_text: string; evidence_start: number; evidence_end: number;
  quality_decision?: QuestionQualityDecision; quality_reason?: string;
  relevance?: QuestionRelevance; relevance_reason?: string;
  preparation_relevance?: PreparationRelevance;
  preparation_family?: PreparationFamily;
  preparation_topic?: string;
  preparation_signature?: string;
};
export type PostAnalysis = {
  rule_version?: string;
  post_key: string;
  relevance: "relevant" | "excluded" | "uncertain" | "failed";
  reason: string; relevance_evidence: string;
  extraction_status: "success" | "empty" | "skipped" | "failed";
  error_code?: string;
  failed_stage?: "relevance" | "extraction" | "not_started";
  role_match?: RoleMatch;
  role_match_reason?: string;
  role_match_source_job_title?: string | null;
  screening_source_type?: ScreeningSourceType;
  questions: ExtractedQuestion[];
  filtered_questions?: ExtractedQuestion[];
  presentation_rule_version?: string;
  presentation_status?: "success" | "failed";
  presentation_error_code?: string;
  source_experience?: SourceExperience;
};
export type ClusterGroup = {
  group_key: string;
  member_ids: string[];
  status: "success" | "failed";
  clusters?: Array<{ representative_id: string; member_ids: string[]; canonical_question: string; category: NormalizedQuestionCategory; topic: string | null; similar_questions?: string[] }>;
  excluded_from_primary?: Array<{ source_question_id: string; reason: string }>;
  error_code?: string;
};
export type QuestionCluster = {
  id: string;
  /** 兼容现有 Sprint 1 页面；等同于 canonical_question。 */
  normalized_question: string;
  canonical_question: string;
  similar_questions: string[];
  category: NormalizedQuestionCategory;
  topic: string | null;
  topics: string[];
  preparation_relevance: PreparationRelevance;
  occurrence_count: number; source_post_count: number;
  source_distribution: Record<InterviewSource, number>;
  variants: ExtractedQuestion[];
  relevance?: QuestionRelevance; relevance_reason?: string;
};
export type PipelinePerformance = {
  total_ms?: number;
  stages: Record<string, number>;
  maas_calls: Record<string, number>;
  maas_call_ms: Record<string, number>;
  maas_max_concurrency: number;
  cache_hits: Record<string, number>;
  cache_misses: Record<string, number>;
  retries: number;
  timeouts: number;
};
export type QuestionOverview = {
  analysis_input_id: string;
  status: "success" | "partial" | "failed";
  clustering_status: "success" | "not_needed" | "partial" | "failed";
  clustering_error_code?: string;
  retry_not_before?: string;
  presentation_status?: "success" | "partial" | "failed";
  warnings: string[];
  counts: { retrieved: number; relevant: number; excluded: number; uncertain: number; failed: number;
    role_exact: number; role_adjacent: number; role_mismatch: number; role_unknown: number;
    analyzed_samples: number; contributing_posts: number; no_questions: number; extracted: number; filtered: number; occurrences: number; clusters: number };
  post_analyses: PostAnalysis[];
  sources: Array<{ post_key: string; source: InterviewSource; source_post_id: string; title: string; url: string; source_experience?: SourceExperience }>;
  questions: QuestionCluster[];
  extracted_clusters?: QuestionCluster[];
  cluster_groups?: ClusterGroup[];
  cross_cluster_groups?: ClusterGroup[];
  excluded_from_primary?: Array<{ source_question_id: string; reason: string }>;
  mapping: Array<{ extracted_question_id: string; cluster_id: string }>;
  performance?: PipelinePerformance;
};
