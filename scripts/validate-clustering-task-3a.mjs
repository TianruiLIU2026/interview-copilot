import assert from "node:assert/strict";
import { readFile, mkdir, writeFile } from "node:fs/promises";
import { loadAnalysis } from "./verify-analysis.mjs";

const snapshot = JSON.parse(await readFile("work/coverage-validation/aliyun-run.json", "utf8"));
const run = snapshot.runs.find(item => item.company === "阿里云" && item.jobTitle === "产品经理");
assert.ok(run?.retrieval?.posts?.length, "fixed Alibaba Cloud dataset is missing");
const { analyzePosts, postKey, applyQuestionQuality } = await loadAnalysis();
const { structuredCall } = await import(new URL("../work/analysis-runtime/app/api/llm.mjs", import.meta.url));
const postsByKey = new Map(run.retrieval.posts.map(post => [postKey(post), post]));
const analyses = [...run.analysis.post_analyses];

// 补齐 Task 1 已确认的旧缓存角色字段；该步骤不调用 LLM，也不重跑提取。
for (const prior of analyses.filter(item => !item.role_match || /产品运营|product\s*operations?/i.test(item.role_match_source_job_title ?? ""))) {
  const post = postsByKey.get(prior.post_key);
  const recovered = await analyzePosts({ company: run.company, jobTitle: run.jobTitle }, [post], undefined, async () => { throw new Error("unexpected non-clustering call"); }, [prior]);
  Object.assign(prior, recovered.post_analyses[0]);
}

const completed = analyses.filter(item => ["exact", "adjacent"].includes(item.role_match) && item.relevance === "relevant" && ["success", "empty"].includes(item.extraction_status));
const posts = completed.map(item => postsByKey.get(item.post_key));
const expectedQuestions = completed.flatMap(item => applyQuestionQuality(item.questions).kept);
assert.equal(expectedQuestions.length, 88, "Task 3A input must be the fixed 88 keep records");
let clusteringCalls = 0;
let crossClusteringCalls = 0;
const result = await analyzePosts({ company: run.company, jobTitle: run.jobTitle }, posts, undefined, async (...args) => {
  assert.ok(["question_cluster_group", "question_cluster_cross_group"].includes(args[0]), "Task 3A must not re-run per-post extraction");
  clusteringCalls++;
  if (args[0] === "question_cluster_cross_group") crossClusteringCalls++;
  return structuredCall(...args);
}, completed, []);

const groups = result.cluster_groups ?? [];
const baseGroups = groups.filter(group => !group.group_key.startsWith("cross-cluster-group-"));
const successfulGroups = baseGroups.filter(group => group.status === "success");
const failedGroups = baseGroups.filter(group => group.status === "failed");
const assignedIds = result.mapping.map(item => item.extracted_question_id);
const failedIds = failedGroups.flatMap(group => group.member_ids);
const allIds = expectedQuestions.map(question => question.id);
const assignedSet = new Set(assignedIds);
const failedSet = new Set(failedIds);
const duplicateCount = assignedIds.length - assignedSet.size;
const silentlyMissingCount = allIds.filter(id => !assignedSet.has(id) && !failedSet.has(id)).length;
assert.equal(assignedIds.length + failedSet.size, 88, "every input record must be assigned or explicitly failed");
assert.equal(duplicateCount, 0);
assert.equal(silentlyMissingCount, 0);

const postUrl = new Map(run.retrieval.posts.map(post => [postKey(post), post.url]));
const trace = cluster => ({
  cluster_id: cluster.id,
  normalized_question: cluster.normalized_question,
  members: cluster.variants.map(question => ({
    original_question: question.original_question,
    evidence_text: question.evidence_text,
    source: question.source,
    source_post_id: question.source_post_id,
    post_key: question.post_key,
    url: postUrl.get(question.post_key),
  })),
});
const merged = result.questions.filter(cluster => cluster.variants.length > 1).map(trace);
const questionById = new Map(expectedQuestions.map(question => [question.id, question]));
const crossGroupDecisions = (result.cross_cluster_groups ?? []).map(group => ({
  group_key: group.group_key,
  input_questions: group.member_ids.map(id => questionById.get(id)?.normalized_question),
  resulting_clusters: result.questions.filter(cluster => cluster.variants.some(question => group.member_ids.includes(question.id))).map(cluster => ({ normalized_question: cluster.normalized_question, member_count: cluster.variants.length })),
}));
const separateKeywordExamples = [];
outer: for (const left of result.questions) for (const right of result.questions) {
  if (left.id >= right.id || left.category !== right.category) continue;
  const leftWords = left.normalized_question.replace(/[？?，。、“”]/g, "").split(/(如何|怎么|为什么|产品|项目|客户|需求|面试)/).filter(word => word.length >= 2);
  if (leftWords.some(word => right.normalized_question.includes(word)) && left.variants.length === 1 && right.variants.length === 1) {
    separateKeywordExamples.push({ left: trace(left), right: trace(right) });
    if (separateKeywordExamples.length === 2) break outer;
  }
}

const report = {
  checked_at: new Date().toISOString(),
  target: { company: run.company, jobTitle: run.jobTitle },
  clustering_input_records: expectedQuestions.length,
  candidate_groups: baseGroups.length,
  successful_groups: successfulGroups.length,
  failed_groups: failedGroups.length,
  final_cluster_count: result.questions.length,
  records_assigned_to_final_clusters: assignedSet.size,
  records_in_failed_groups: failedSet.size,
  duplicated_record_count: duplicateCount,
  silently_missing_record_count: silentlyMissingCount,
  clustering_calls: clusteringCalls,
  cross_group_candidates_checked: result.cross_cluster_groups?.length ?? 0,
  cross_group_calls: crossClusteringCalls,
  cross_group_accepted_merges: (result.cross_cluster_groups ?? []).filter(group => group.status === "success" && (group.clusters ?? []).some(cluster => cluster.member_ids.length > 1)).length,
  cross_group_rejected_or_unmerged: (result.cross_cluster_groups ?? []).filter(group => group.status === "success" && (group.clusters ?? []).every(cluster => cluster.member_ids.length === 1)).length,
  cross_group_decisions: crossGroupDecisions,
  extraction_failure_kept_out_of_clustering: analyses.filter(item => item.extraction_status === "failed").map(item => ({ post_key: item.post_key, error_code: item.error_code })),
  genuine_multi_record_merges: merged,
  similar_keyword_questions_kept_separate: separateKeywordExamples,
  invariant: { assigned_plus_failed: assignedSet.size + failedSet.size, expected: 88 },
};
assert.equal(report.invariant.assigned_plus_failed, report.invariant.expected);
const outputDir = "C:/Users/User/Documents/Codex/2026-09-16/sprint2/outputs/coverage-2026-09-18";
await mkdir(outputDir, { recursive: true });
await writeFile(`${outputDir}/clustering-task-3a.json`, JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));
