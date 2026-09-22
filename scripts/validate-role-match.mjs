import assert from "node:assert/strict";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { loadAnalysis } from "./verify-analysis.mjs";

const file = "work/coverage-validation/aliyun-run.json";
const data = JSON.parse(await readFile(file, "utf8"));
const run = data.runs.find(item => item.company === "阿里云" && item.jobTitle === "产品经理");
assert.ok(run?.retrieval?.posts?.length, "固定阿里云检索结果缺失");
assert.ok(run.analysis?.post_analyses, "固定阿里云分析结果缺失");
const { analyzePosts, postKey } = await loadAnalysis();
const analyses = [...run.analysis.post_analyses];
const postsByKey = new Map(run.retrieval.posts.map(item => [postKey(item), item]));
for (const legacy of analyses.filter(item => !item.role_match || /产品运营|product\s*operations?/i.test(item.role_match_source_job_title ?? ""))) {
  const post = postsByKey.get(legacy.post_key);
  assert.ok(post, `legacy post missing: ${legacy.post_key}`);
  const recovered = await analyzePosts({ company: run.company, jobTitle: run.jobTitle }, [post], undefined, async () => {
    throw new Error("role recovery should reuse the existing successful per-post result");
  }, [legacy]);
  Object.assign(legacy, recovered.post_analyses[0]);
}
const counts = Object.fromEntries(["exact", "adjacent", "mismatch", "unknown"].map(role => [role, analyses.filter(item => item.role_match === role).length]));
assert.equal(counts.exact + counts.adjacent + counts.mismatch + counts.unknown, run.retrieval.posts.length, "每个候选都必须有岗位匹配判断");
assert.equal(counts.mismatch, 4, "阿里云固定样本应有三个开发/售前 mismatch，另有一个无 PM-like 职责的产品运营 mismatch");
assert.equal(counts.unknown, 1, "缺少可靠来源岗位信息的旧结果应为 unknown");
const mismatchTitles = analyses.filter(item => item.role_match === "mismatch").map(item => ({
  title: run.retrieval.posts.find(post => item.post_key === `${post.source}:${post.source_post_type ?? "note"}:${post.source_post_id}`)?.title,
  role: item.role_match,
  reason: item.role_match_reason,
  relevance: item.relevance,
  extracted_questions: item.questions.length,
}));
assert.ok(mismatchTitles.some(item => item.title?.includes("美云智数") && item.reason.includes("Java")));
assert.ok(mismatchTitles.every(item => item.relevance === "excluded" && item.extracted_questions === 0));
const mismatchKeys = new Set(analyses.filter(item => item.role_match === "mismatch").map(item => item.post_key));
const questionSourceKeys = new Set(run.analysis.questions.flatMap(question => question.variants.map(variant => variant.post_key)));
const excludedQuestionRecords = run.analysis.questions.flatMap(question => question.variants).filter(variant => mismatchKeys.has(variant.post_key));
const effectiveSources = run.retrieval.posts.filter(post => {
  const role = analyses.find(item => item.post_key === postKey(post))?.role_match;
  return role === "exact" || role === "adjacent";
});
// 旧快照中的问题簇可能还包含受影响帖子；新的 analyzePosts 闸门会在聚类前移除它们。
assert.equal(new Set([...questionSourceKeys].filter(key => mismatchKeys.has(key))).size, new Set(excludedQuestionRecords.map(item => item.post_key)).size);
assert.equal(effectiveSources.some(source => mismatchKeys.has(postKey(source))), false);
const report = {
  checked_at: new Date().toISOString(),
  target: { company: run.company, jobTitle: run.jobTitle },
  retrieval_candidate_count: run.retrieval.posts.length,
  role_match: counts,
  downstream_allowed_posts: counts.exact + counts.adjacent,
  downstream_source_count: effectiveSources.length,
  question_records_removed_before_downstream: excludedQuestionRecords.length,
  mismatch_excluded_from_questions: true,
  representative_examples: mismatchTitles,
  adjacent_examples: analyses.filter(item => item.role_match === "adjacent").slice(0, 4).map(item => ({ source_job_title: item.role_match_source_job_title, role: item.role_match, reason: item.role_match_reason })),
  operations_examples: analyses.filter(item => /产品运营|product\s*operations?/i.test(item.role_match_source_job_title ?? "")).map(item => ({ source_job_title: item.role_match_source_job_title, role: item.role_match, reason: item.role_match_reason })),
  unknown_examples: analyses.filter(item => item.role_match === "unknown").map(item => ({ title: run.retrieval.posts.find(post => postKey(post) === item.post_key)?.title, post_key: item.post_key, role: item.role_match, reason: item.role_match_reason })),
};
const outputDir = "C:/Users/User/Documents/Codex/2026-09-16/sprint2/outputs/coverage-2026-09-18";
await mkdir(outputDir, { recursive: true });
await writeFile(`${outputDir}/role-match-task-1.json`, JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));
