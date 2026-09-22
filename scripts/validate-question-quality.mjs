import assert from "node:assert/strict";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { loadAnalysis } from "./verify-analysis.mjs";

const file = "work/coverage-validation/aliyun-run.json";
const data = JSON.parse(await readFile(file, "utf8"));
const run = data.runs.find(item => item.company === "阿里云" && item.jobTitle === "产品经理");
assert.ok(run?.retrieval?.posts?.length, "固定阿里云检索结果缺失");
assert.ok(run.analysis?.post_analyses, "固定阿里云分析结果缺失");
const { analyzePosts, postKey, applyQuestionQuality } = await loadAnalysis();
const analyses = [...run.analysis.post_analyses];
const postsByKey = new Map(run.retrieval.posts.map(item => [postKey(item), item]));

// 只补齐 Task 1 的历史岗位字段；问题提取结果始终复用快照，不调用 LLM。
for (const legacy of analyses.filter(item => !item.role_match || /产品运营|product\s*operations?/i.test(item.role_match_source_job_title ?? ""))) {
  const post = postsByKey.get(legacy.post_key);
  assert.ok(post, `legacy post missing: ${legacy.post_key}`);
  const recovered = await analyzePosts({ company: run.company, jobTitle: run.jobTitle }, [post], undefined, async () => {
    throw new Error("role recovery should reuse the existing successful per-post result");
  }, [legacy]);
  Object.assign(legacy, recovered.post_analyses[0]);
}

const eligible = analyses.filter(item => ["exact", "adjacent"].includes(item.role_match) && item.relevance === "relevant");
const before = eligible.flatMap(item => item.questions);
const decisions = before.map(question => {
  const quality = applyQuestionQuality([question]);
  return quality.kept.length
    ? { question, decision: "keep", reason: quality.kept[0].quality_reason }
    : { question, decision: "filter", reason: quality.filtered[0].quality_reason };
});
const retained = decisions.filter(item => item.decision === "keep");
const filtered = decisions.filter(item => item.decision === "filter");
const reasonCounts = Object.fromEntries([...new Set(filtered.map(item => item.reason))].map(reason => [reason, filtered.filter(item => item.reason === reason).length]));
const boundaryQuestion = (original) => ({ id: `boundary-${original}`, post_key: "boundary", source: "nowcoder", source_post_id: "boundary", normalized_question: original, original_question: original, category: "项目与协作", topic: null, context: "", evidence_text: original, evidence_start: 0, evidence_end: original.length });
const boundaryCases = [
  ["concrete_internship_chain", "介绍实习项目，讲一下平台输入到输出完整链路", "keep"],
  ["sql_topic_only", "SQL 和数据分析基础", "filter"],
  ["context_free_self_introduction", "自我介绍", "filter"],
  ["context_free_project_instruction", "介绍项目", "filter"],
  ["preparation_note", "建议准备 SQL", "filter"],
].map(([name, original, expected]) => {
  const quality = applyQuestionQuality([boundaryQuestion(original)]);
  return { name, original_question: original, expected, actual: quality.kept.length ? "keep" : "filter", reason: (quality.kept[0] ?? quality.filtered[0]).quality_reason };
});
assert.ok(boundaryCases.every(item => item.actual === item.expected));

assert.equal(new Set([...retained, ...filtered].map(item => item.question.id)).size, before.length);
const report = {
  checked_at: new Date().toISOString(),
  target: { company: run.company, jobTitle: run.jobTitle },
  fixed_dataset: true,
  role_match_eligible_posts: eligible.length,
  extracted_records_before_quality_filter: before.length,
  retained_records: retained.length,
  filtered_records: filtered.length,
  filter_counts_by_reason: reasonCounts,
  representative_retained: retained.slice(0, 8).map(item => ({ original_question: item.question.original_question, normalized_question: item.question.normalized_question, reason: item.reason, post_key: item.question.post_key })),
  representative_filtered: filtered.slice(0, 12).map(item => ({ original_question: item.question.original_question, normalized_question: item.question.normalized_question, reason: item.reason, post_key: item.question.post_key })),
  fixed_dataset_case_presence: {
    concrete_internship_chain: before.some(q => q.original_question.includes("介绍实习项目，讲一下平台输入到输出完整链路")),
    sql_topic_only: before.some(q => q.original_question === "SQL 和数据分析基础"),
    context_free_self_introduction: before.some(q => /^自我介绍[。！？?！]*$/.test(q.original_question.trim())),
    context_free_project_instruction: before.some(q => /^介绍项目[。！？?！]*$/.test(q.original_question.trim())),
    preparation_note: before.some(q => /^(建议|重点|主要考|需要熟悉|复习|准备)/.test(q.original_question.trim())),
  },
  boundary_case_validation: boundaryCases,
};
const outputDir = "C:/Users/User/Documents/Codex/2026-09-16/sprint2/outputs/coverage-2026-09-18";
await mkdir(outputDir, { recursive: true });
await writeFile(`${outputDir}/question-quality-task-2.json`, JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));
