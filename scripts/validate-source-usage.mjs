import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { loadAnalysis } from "./verify-analysis.mjs";

const { postKey } = await loadAnalysis();
const { enrichOverview } = await import(pathToFileURL(resolve("work/analysis-runtime/app/api/research/presentation.mjs")));
const saved = JSON.parse(await readFile("work/coverage-validation/aliyun-run.json", "utf8")).runs[0];
const byKey = new Map(saved.retrieval.posts.map(post => [postKey(post), post]));
const prior = saved.analysis;

// 复用已验证的展示判断，避免本次验收重跑爬虫或模型。
const replay = async (_name, _schema, _prompt) => {
  const match = prior.post_analyses.find(analysis => _prompt.includes(`\"id\":\"${analysis.questions[0]?.id}`));
  if (!match) throw new Error("无法定位既有展示判断");
  const post = byKey.get(match.post_key);
  const evidence = match.source_experience?.experience_evidence ?? "";
  const line = evidence ? post.content_text.split("\n").indexOf(evidence) : -1;
  return {
    source_company: match.source_experience?.source_company ?? null,
    source_job_title: match.source_experience?.source_job_title ?? null,
    experience_type: match.source_experience?.experience_type ?? "unknown",
    experience_line: line,
    experience_reason: match.source_experience?.experience_reason ?? "既有结果未能确认亲历性。",
    question_relevances: match.questions.map(question => ({
      id: question.id,
      normalized_question: question.normalized_question,
      relevance: question.relevance ?? "excluded",
      reason: question.relevance_reason ?? "既有展示判断未保留问题级相关性。",
    })),
  };
};

const freshOverview = { ...prior, post_analyses: prior.post_analyses.map(analysis => ({
  ...analysis, presentation_rule_version: undefined, presentation_status: undefined, presentation_error_code: undefined,
})) };
const result = await enrichOverview({ company: saved.company, jobTitle: saved.jobTitle }, saved.retrieval.posts, freshOverview, undefined, replay);
const audits = result.post_analyses.map(analysis => {
  const post = byKey.get(analysis.post_key);
  return { title: post.title, source: post.source, role_match: analysis.role_match, relevance: analysis.relevance,
    experience_type: analysis.source_experience?.experience_type ?? "unknown", source_usage: analysis.source_experience?.source_usage ?? "exclude",
    retained_questions: result.questions.filter(cluster => cluster.variants.some(question => question.post_key === analysis.post_key)).length,
    evidence: analysis.questions.find(question => result.mapping.some(mapping => mapping.extracted_question_id === question.id))?.evidence_text ?? "" };
});
console.log(JSON.stringify({
  primary_sources: audits.filter(item => item.source_usage === "primary").length,
  supplementary_sources: audits.filter(item => item.source_usage === "supplementary").length,
  excluded_sources: audits.filter(item => item.source_usage === "exclude").length,
  visible_questions: result.questions.length,
  primary_questions: result.questions.filter(cluster => cluster.variants.some(question => audits.find(item => item.title === byKey.get(question.post_key).title)?.source_usage === "primary")).length,
  supplementary_questions: result.questions.filter(cluster => cluster.variants.some(question => audits.find(item => item.title === byKey.get(question.post_key).title)?.source_usage === "supplementary")).length,
  generic_in_final: result.questions.filter(cluster => cluster.variants.some(question => !question.evidence_text.includes(question.original_question))).length,
  audits: audits.filter(item => /阿里云(AI产品经理面经（已oc）|产品经理三面|产品秋招|产品岗一面|产品经理HR)|羚羊/.test(item.title)),
}, null, 2));
