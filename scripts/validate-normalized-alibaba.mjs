import { readFile, writeFile } from "node:fs/promises";
import { loadAnalysis } from "./verify-analysis.mjs";

const snapshot = JSON.parse(await readFile("work/coverage-validation/aliyun-run.json", "utf8"));
const run = snapshot.runs.find(item => item.analysis);
if (!run?.analysis || !run.retrieval?.posts) throw new Error("Missing fixed Alibaba Cloud dataset");

const { analyzePosts, validatePosts } = await loadAnalysis();
const { structuredCall } = await import("../work/analysis-runtime/app/api/llm.mjs");
const reusable = run.analysis.post_analyses.filter(item => ["success", "empty"].includes(item.extraction_status));
const reusableKeys = new Set(reusable.map(item => item.post_key));
const posts = validatePosts(run.retrieval.posts.filter(post => reusableKeys.has(`${post.source}:${post.source_post_type ?? "note"}:${post.source_post_id}`)));
if (!posts) throw new Error("Fixed dataset contains invalid posts");

const calls = [];
const started = Date.now();
// 复用逐帖岗位、相关性、抽取和质量结果；本脚本只重新执行本轮的规范化聚类。
const result = await analyzePosts({ company: run.company, jobTitle: run.jobTitle }, posts, undefined, async (...args) => {
  calls.push(args[0]);
  console.log(`clustering call ${calls.length}: ${args[0]}`);
  const response = await structuredCall(...args);
  console.log(`clustering call ${calls.length}: complete`);
  return response;
}, reusable);

const input = result.post_analyses.flatMap(item => item.questions);
const clustered = result.questions.flatMap(item => item.variants);
const assigned = new Set(clustered.map(item => item.id));
const failed = new Set((result.cluster_groups ?? []).filter(group => group.status === "failed").flatMap(group => group.member_ids));
const report = {
  target: { company: run.company, jobTitle: run.jobTitle }, elapsed_ms: Date.now() - started,
  calls: calls.reduce((all, name) => ({ ...all, [name]: (all[name] ?? 0) + 1 }), {}),
  input_records: input.length, final_clusters: result.questions.length,
  multi_question_clusters: result.questions.filter(item => item.variants.length > 1).length,
  singleton_clusters: result.questions.filter(item => item.variants.length === 1).length,
  assigned_records: assigned.size, failed_group_records: failed.size,
  duplicated_records: clustered.length - assigned.size,
  silently_missing_records: input.filter(item => !assigned.has(item.id) && !failed.has(item.id)).length,
  categories: Object.fromEntries(result.questions.map(item => [item.id, item.category])),
  relevance: Object.fromEntries(result.questions.map(item => [item.id, item.preparation_relevance])),
  examples: result.questions.filter(item => item.variants.length > 1).slice(0, 8).map(item => ({
    canonical_question: item.canonical_question, category: item.category, relevance: item.preparation_relevance,
    similar_questions: item.similar_questions, sources: item.variants.map(question => ({ source: question.source, source_post_id: question.source_post_id, original_question: question.original_question, evidence_text: question.evidence_text })),
  })),
};
await writeFile("work/normalization-alibaba-validation.json", JSON.stringify({ report, result }, null, 2));
console.log(JSON.stringify(report, null, 2));
if (report.duplicated_records || report.silently_missing_records) process.exitCode = 2;
