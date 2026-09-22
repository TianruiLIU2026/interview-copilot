import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { loadAnalysis } from "./verify-analysis.mjs";

const retrievalSnapshot = JSON.parse(await readFile("work/coverage-validation/aliyun-run.json", "utf8"));
const run = retrievalSnapshot.runs.find(item => item.company === "阿里云" && item.jobTitle === "产品经理" && item.retrieval?.posts);
const baselineSnapshot = JSON.parse(await readFile("work/full-normalization-alibaba-validation.json", "utf8"));
const baselineAnalysis = baselineSnapshot.analysis;
if (!run || !baselineAnalysis?.post_analyses) throw new Error("Missing fixed Alibaba Cloud + Product Manager dataset");

const { extractPostQuestions, postKey, validatePosts } = await loadAnalysis();
const { structuredCall } = await import(pathToFileURL(resolve("work/analysis-runtime/app/api/llm.mjs")).href);
const allPosts = validatePosts(run.retrieval.posts);
if (!allPosts) throw new Error("Cached posts are invalid");
const postsByKey = new Map(allPosts.map(post => [postKey(post), post]));
const eligible = baselineAnalysis.post_analyses.filter(item => item.relevance === "relevant" && ["exact", "adjacent"].includes(item.role_match));
const candidates = eligible.map(analysis => {
  const post = postsByKey.get(analysis.post_key);
  if (!post) throw new Error(`Missing cached post ${analysis.post_key}`);
  return { post, screening: {
    relevance: analysis.relevance,
    reason: analysis.reason,
    relevance_line: analysis.relevance_evidence ? post.content_text.split("\n").indexOf(analysis.relevance_evidence) : -1,
    role_match: analysis.role_match,
    role_match_reason: analysis.role_match_reason,
    role_match_source_job_title: analysis.role_match_source_job_title,
  } };
});

let calls = 0;
const extracted = await extractPostQuestions({ company: run.company, jobTitle: run.jobTitle }, candidates, undefined, async (...args) => {
  calls += 1;
  return structuredCall(...args);
});
const fields = question => ({ normalized_question: question.normalized_question, original_question: question.original_question, category: question.category, topic: question.topic, context: question.context, evidence_text: question.evidence_text, evidence_start: question.evidence_start, evidence_end: question.evidence_end });
const changed = [];
const failed = [];
let before = 0, after = 0;
for (const analysis of eligible) {
  const post = postsByKey.get(analysis.post_key);
  const oldQuestions = [...analysis.questions, ...(analysis.filtered_questions ?? [])].map(fields);
  before += oldQuestions.length;
  const next = extracted.outcomes.get(analysis.post_key);
  if (!next?.result || next.result.extracted.extraction_status === "failed") {
    failed.push({ post_key: analysis.post_key, title: post?.title ?? "", error_code: next?.error_code ?? next?.result?.extracted.error_code ?? "missing" });
    continue;
  }
  const nextQuestions = next.result.extracted.questions.map(fields);
  after += nextQuestions.length;
  if (JSON.stringify(oldQuestions) !== JSON.stringify(nextQuestions)) {
    changed.push({ post_key: analysis.post_key, title: post?.title ?? "", before: oldQuestions.length, after: nextQuestions.length });
  }
}
console.log(JSON.stringify({
  eligible_posts_processed: candidates.length,
  maas_calls_before: candidates.length,
  maas_calls_after: calls,
  extracted_question_records_before: before,
  extracted_question_records_after: after,
  posts_with_changed_extraction_results: changed,
  failed_or_missing_posts: failed,
}, null, 2));
if (changed.length || failed.length) process.exitCode = 2;
