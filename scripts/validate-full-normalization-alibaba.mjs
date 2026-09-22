import { readFile, writeFile } from "node:fs/promises";
import { resolve, dirname } from "node:path";
import { pathToFileURL } from "node:url";
import { loadAnalysis } from "./verify-analysis.mjs";

const snapshot = JSON.parse(await readFile("work/coverage-validation/aliyun-run.json", "utf8"));
const run = snapshot.runs.find(item => item.analysis);
if (!run?.analysis || !run.retrieval?.posts) throw new Error("Missing fixed Alibaba Cloud dataset");

// Compile and load the same server-side modules used by the product route.
const { analyzePosts, validatePosts } = await loadAnalysis();
const runtimeRoot = resolve("work/analysis-runtime");
const presentation = await import(pathToFileURL(resolve(runtimeRoot, "app/api/research/presentation.mjs")).href);
const { structuredCall } = await import(pathToFileURL(resolve(runtimeRoot, "app/api/llm.mjs")).href);

const reusable = run.analysis.post_analyses.filter(item => ["success", "empty"].includes(item.extraction_status));
const reusableKeys = new Set(reusable.map(item => item.post_key));
const posts = validatePosts(run.retrieval.posts.filter(post => reusableKeys.has(`${post.source}:${post.source_post_type ?? "note"}:${post.source_post_id}`)));
if (!posts) throw new Error("Fixed dataset contains invalid posts");

const calls = [];
const started = Date.now();
const call = async (...args) => {
  calls.push(args[0]);
  console.log(`MaaS ${calls.length}: ${args[0]}`);
  const value = await structuredCall(...args);
  console.log(`MaaS ${calls.length}: complete`);
  return value;
};

// 保持 /api/research/analyze/route.ts 的实际顺序：先聚类，再做 presentation enrichment。
const analysis = await analyzePosts({ company: run.company, jobTitle: run.jobTitle }, posts, undefined, call, reusable, []);
const result = await presentation.enrichOverview({ company: run.company, jobTitle: run.jobTitle }, posts, analysis, undefined, call);

const inputQuestions = analysis.post_analyses.flatMap(item => item.questions);
const clusters = analysis.questions;
const normalizedById = new Map(result.post_analyses.flatMap(item => item.questions).map(question => [question.id, question]));
const memberIds = clusters.flatMap(cluster => cluster.variants.map(question => question.id));
const uniqueIds = new Set(memberIds);
const failedIds = new Set((analysis.cluster_groups ?? []).filter(group => group.status === "failed").flatMap(group => group.member_ids));
const missingIds = inputQuestions.filter(question => !uniqueIds.has(question.id) && !failedIds.has(question.id)).map(question => question.id);
const duplicatedIds = memberIds.filter((id, index) => memberIds.indexOf(id) !== index);
const multi = clusters.filter(cluster => cluster.variants.length > 1);
const singleton = clusters.filter(cluster => cluster.variants.length === 1);
const singletonSample = singleton.slice(0, 15).map(cluster => ({
  canonical_question: cluster.canonical_question,
  original_question: cluster.variants[0]?.original_question ?? "",
  source_count: new Set(cluster.variants.map(question => question.post_key)).size,
  maas_preparation_signature: cluster.variants[0]?.preparation_signature ?? null,
  audit: "仅记录 MaaS 输出；未使用本地语义判断覆盖结果",
}));
const familyStats = new Map();
for (const cluster of clusters) for (const variant of cluster.variants) {
  const family = normalizedById.get(variant.id)?.preparation_family;
  if (!family) continue;
  const current = familyStats.get(family) ?? { clusters: new Set(), questions: 0 };
  current.clusters.add(cluster.id); current.questions += 1; familyStats.set(family, current);
}
const report = {
  target: { company: run.company, jobTitle: run.jobTitle },
  runtime_order: "analyzePosts -> enrichOverview",
  elapsed_ms: Date.now() - started,
  maas_calls: calls.reduce((all, name) => ({ ...all, [name]: (all[name] ?? 0) + 1 }), {}),
  eligible_raw_question_count: inputQuestions.length,
  final_canonical_cluster_count: clusters.length,
  multi_question_cluster_count: multi.length,
  singleton_cluster_count: singleton.length,
  average_records_per_cluster: clusters.length ? Number((inputQuestions.length / clusters.length).toFixed(2)) : 0,
  duplicated_records: duplicatedIds.length,
  silently_missing_records: missingIds.length,
  failed_group_records: failedIds.size,
  unique_preparation_families: familyStats.size,
  preparation_family_usage: [...familyStats.entries()].sort((a, b) => b[1].questions - a[1].questions).map(([family, value]) => ({ family, clusters: value.clusters.size, questions: value.questions })),
  multi_question_clusters: multi.map(cluster => ({
    canonical_question: cluster.canonical_question,
    member_original_questions: cluster.variants.map(question => question.original_question),
    similar_questions: cluster.similar_questions,
    source_count: new Set(cluster.variants.map(question => question.post_key)).size,
  })),
  singleton_sample: singletonSample,
  presentation_status: result.presentation_status,
  presentation_question_count: result.questions.length,
};
await writeFile("work/full-normalization-alibaba-validation.json", JSON.stringify({ report, analysis, presentation: result }, null, 2));
console.log(JSON.stringify(report, null, 2));
if (report.duplicated_records || report.silently_missing_records) process.exitCode = 2;
