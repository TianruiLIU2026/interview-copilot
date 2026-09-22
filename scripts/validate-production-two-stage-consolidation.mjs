import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import { loadAnalysis } from "./verify-analysis.mjs";

const cached = JSON.parse(await readFile("work/full-normalization-alibaba-validation.json", "utf8"));
const retrieval = JSON.parse(await readFile("work/coverage-validation/aliyun-run.json", "utf8"));
const run = retrieval.runs.find(item => item.company === "阿里云" && item.jobTitle === "产品经理");
if (!run?.retrieval?.posts || !cached.analysis?.post_analyses) throw new Error("Missing cached Alibaba Cloud validation data");

const postKey = post => `${post.source}:${post.source_post_type ?? "note"}:${post.source_post_id}`;
const prior = cached.analysis.post_analyses;
const priorKeys = new Set(prior.map(item => item.post_key));
const { analyzePosts, validatePosts } = await loadAnalysis();
const posts = validatePosts(run.retrieval.posts.filter(post => priorKeys.has(postKey(post))));
if (!posts) throw new Error("Cached posts are invalid");

const hash = value => createHash("sha256").update(value).digest("hex").slice(0, 20);
const stage1 = await Promise.all([1, 2, 3, 4, 5].map(index => readFile(`work/isolated-two-stage-consolidation-aliyun-stage1/chunk-${String(index).padStart(2, "0")}.json`, "utf8").then(JSON.parse)));
const stage2 = JSON.parse(await readFile("work/isolated-two-stage-consolidation-aliyun-stage2.json", "utf8"));
const previousGroups = [
  ...stage1.map(checkpoint => ({
    group_key: `two-stage-stage1-${hash(checkpoint.input_question_ids.join("|"))}`,
    member_ids: checkpoint.input_question_ids,
    status: "success",
    clusters: checkpoint.output.clusters.map(cluster => ({ representative_id: cluster.source_question_ids[0], member_ids: cluster.source_question_ids, canonical_question: cluster.canonical_question, category: "product_and_user", topic: null, similar_questions: cluster.similar_questions })),
  })),
  {
    group_key: `two-stage-stage2-${hash(prior.flatMap(item => item.questions.map(question => question.id)).sort().join("|"))}`,
    member_ids: prior.flatMap(item => item.questions.map(question => question.id)).sort(),
    status: "success",
    clusters: stage2.stage2_output.clusters.map(cluster => ({ representative_id: cluster.source_question_ids[0], member_ids: cluster.source_question_ids, canonical_question: cluster.canonical_question, category: cluster.category, topic: null, similar_questions: cluster.similar_questions })),
    excluded_from_primary: stage2.stage2_output.excluded_from_primary,
  },
];
const calls = [];
const analysis = await analyzePosts({ company: "阿里云", jobTitle: "产品经理" }, posts, undefined, async (...args) => {
  calls.push(args[0]);
  throw new Error(`Unexpected MaaS call: ${args[0]}`);
}, prior, previousGroups);

const memberIds = analysis.questions.flatMap(cluster => cluster.variants.map(question => question.id));
const uniqueIds = new Set(memberIds);
const excludedIds = analysis.excluded_from_primary?.map(item => item.source_question_id) ?? [];
const inputIds = analysis.post_analyses.flatMap(item => item.questions.map(question => question.id));
const allIds = [...memberIds, ...excludedIds];
const duplicates = allIds.filter((id, index) => allIds.indexOf(id) !== index);
const missing = inputIds.filter(id => !allIds.includes(id));
assert.equal(inputIds.length, 88, "expected the accepted 88-question cached input");
assert.equal(analysis.questions.length, 36, "production Stage 2 must reproduce the 36-question baseline");
assert.equal(duplicates.length, 0, "question IDs must not be duplicated");
assert.equal(missing.length, 0, "question IDs must not be missing");
assert.ok(analysis.questions.every(question => question.canonical_question && question.similar_questions.length && question.variants.length && question.category && question.variants.every(variant => variant.evidence_text && variant.source_post_id)), "review contract fields must remain present");

const summary = {
  stage1_calls: calls.filter(name => name === "question_consolidation_stage1").length,
  stage2_calls: calls.filter(name => name === "question_consolidation_stage2").length,
  normal_uncached_stage1_calls: 5,
  normal_uncached_stage2_calls: 1,
  final_canonical_question_count: analysis.questions.length,
  multi_question_cluster_count: analysis.questions.filter(question => question.variants.length > 1).length,
  singleton_count: analysis.questions.filter(question => question.variants.length === 1).length,
  excluded_from_primary_count: excludedIds.length,
  duplicated_ids: duplicates.length,
  missing_ids: missing.length,
  review_contract_compatible: true,
};
await writeFile("work/production-two-stage-consolidation-validation.json", JSON.stringify({ summary, analysis }, null, 2));
console.log(JSON.stringify(summary, null, 2));
