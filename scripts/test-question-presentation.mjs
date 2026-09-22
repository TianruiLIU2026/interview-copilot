import assert from "node:assert/strict";
import { test } from "node:test";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { loadAnalysis } from "./verify-analysis.mjs";
const { postKey, validateExtraction, aggregateClusters } = await loadAnalysis();
const { validatePresentation, enrichOverview } = await import(pathToFileURL(resolve("work/analysis-runtime/app/api/research/presentation.mjs")));
const p = { source: "nowcoder", source_post_type: "discuss", source_post_id: "1", title: "面经", url: "https://www.nowcoder.com/discuss/1", content_text: "我今天参加阿里云产品经理面试\n为什么想做产品经理？", content_type: "text" };
const q = { normalized_question: "为什么想做产品经理？", original_question: "为什么想做产品经理？", category: "职业动机与岗位认知", topic: null, context: "", start_line: 1, end_line: 1 };
const a = { ...validateExtraction({ relevance: "relevant", reason: "真实经历", relevance_line: 0, questions: [q] }, p),
  role_match: "exact", role_match_reason: "来源岗位与目标一致", role_match_source_job_title: "产品经理" };
const id = a.questions[0].id;
const raw = { source_company: "阿里云", source_job_title: "产品经理", experience_type: "firsthand", experience_line: 0, experience_reason: "正文第一人称叙述本人面试", question_relevances: [{ id, normalized_question: q.normalized_question, relevance: "B", preparation_relevance: "relevant", preparation_family: "motivation_and_fit", preparation_topic: "产品职业动机", preparation_signature: "product_manager_motivation_and_fit", reason: "通用产品职业动机" }] };
function overview() {
  const grouped = aggregateClusters([{ representative_id: id, member_ids: [id], canonical_question: q.normalized_question, category: "general", topic: null }], a.questions);
  return { status: "success", clustering_status: "success", warnings: [], counts: { retrieved: 1, relevant: 1, excluded: 0, uncertain: 0, failed: 0, role_exact: 1, role_adjacent: 0, role_mismatch: 0, analyzed_samples: 1, extracted: 1, clusters: 1, occurrences: 1, contributing_posts: 1, no_questions: 0 }, post_analyses: [a], sources: [{ post_key: postKey(p), source: p.source, source_post_id: p.source_post_id, title: p.title, url: p.url }], ...grouped };
}
test("source experience evidence is copied from body and firsthand cannot rely on title", () => {
  const result = validatePresentation(raw, a, p);
  assert.equal(result.source_experience.experience_evidence, p.content_text.split("\n")[0]);
  assert.throws(() => validatePresentation({ ...raw, experience_line: -1 }, a, p));
  assert.equal(validatePresentation({ ...raw, experience_type: "unknown", experience_line: -1 }, a, p).source_experience.experience_evidence, "");
});
test("every extracted question needs one valid relevance, independent of source company", () => {
  assert.equal(validatePresentation(raw, a, p).questions[0].relevance, "B");
  assert.equal(validatePresentation(raw, a, p).questions[0].preparation_relevance, "relevant");
  assert.equal(validatePresentation({ ...raw, question_relevances: [{ ...raw.question_relevances[0], preparation_relevance: "strong" }] }, a, p).questions[0].preparation_relevance, "strong");
  assert.equal(validatePresentation(raw, a, p).questions[0].preparation_signature, "product_manager_motivation_and_fit");
  assert.throws(() => validatePresentation({ ...raw, question_relevances: [] }, a, p));
  assert.throws(() => validatePresentation({ ...raw, question_relevances: [{ id, normalized_question: q.normalized_question, relevance: "D", reason: "bad" }] }, a, p));
});
test("enrichment retains all original evidence, clustering mapping and statistics", async () => {
  const before = overview();
  const result = await enrichOverview({ company: "阿里云", jobTitle: "产品经理" }, [p], before, undefined, async () => raw);
  assert.equal(result.questions[0].relevance, "B");
  assert.equal(result.questions[0].normalized_question, before.questions[0].normalized_question);
  assert.deepEqual(result.mapping, before.mapping);
  assert.deepEqual(result.counts, before.counts);
  assert.equal(result.post_analyses[0].questions[0].evidence_text, a.questions[0].evidence_text);
  const retried = await enrichOverview({ company: "阿里云", jobTitle: "产品经理" }, [p], result, undefined, async () => { throw Error("completed presentation must be reused"); });
  assert.equal(retried.presentation_status, "success");
});
test("failed presentation preserves extraction and only new fields are retried", async () => {
  const failed = await enrichOverview({ company: "阿里云", jobTitle: "产品经理" }, [p], overview(), undefined, async () => { throw Error("service unavailable"); });
  assert.equal(failed.presentation_status, "failed");
  assert.equal(failed.post_analyses[0].questions.length, 1);
  assert.equal(failed.post_analyses[0].extraction_status, "success");
  let calls = 0;
  const recovered = await enrichOverview({ company: "阿里云", jobTitle: "产品经理" }, [p], failed, undefined, async () => { calls++; return raw; });
  assert.equal(calls, 1);
  assert.equal(recovered.questions[0].occurrence_count, 1);
  assert.equal(recovered.presentation_status, "success");
});

test("excluded variants stay auditable but never contribute sources, mapping or counts", async () => {
  const before = overview();
  const result = await enrichOverview({ company: "阿里云", jobTitle: "产品经理" }, [p], before, undefined,
    async () => ({ ...raw, question_relevances: [{ id, normalized_question: q.normalized_question, relevance: "excluded", preparation_relevance: "other", preparation_family: "motivation_and_fit", preparation_signature: "generic", reason: "空泛指令，无具体考察内容" }] }));
  assert.equal(result.questions.length, 0);
  assert.equal(result.mapping.length, 0);
  assert.equal(result.counts.occurrences, 0);
  assert.equal(result.counts.contributing_posts, 0);
  assert.equal(result.post_analyses[0].questions[0].relevance, "excluded");
  assert.equal(result.post_analyses[0].questions[0].evidence_text, a.questions[0].evidence_text);
  assert.equal(result.extracted_clusters.length, 1);
  const retried = await enrichOverview({ company: "阿里云", jobTitle: "产品经理" }, [p], result, undefined,
    async () => { throw Error("successful exclusions must be reused"); });
  assert.deepEqual(retried.questions, []);
});

test("concrete non-firsthand material is supplementary, never primary", async () => {
  const result = await enrichOverview({ company: "阿里云", jobTitle: "产品经理" }, [p], overview(), undefined,
    async () => ({ ...raw, experience_type: "unknown", experience_line: -1, experience_reason: "正文未能确认作者亲历，但逐条列出具体面试问题" }));
  assert.equal(result.questions.length, 1);
  assert.equal(result.sources.length, 1);
  assert.equal(result.sources[0].source_experience.source_usage, "supplementary");
  assert.equal(result.sources[0].source_experience.experience_type, "unknown");
});

test("mixed-source cluster excludes rejected source without losing retained evidence", async () => {
  const other = { ...p, source_post_id: "2", url: "https://www.nowcoder.com/discuss/2" };
  const otherAnalysis = { ...validateExtraction({ relevance: "relevant", reason: "经历", relevance_line: 0, questions: [q] }, other),
    role_match: "exact", role_match_reason: "来源岗位与目标一致", role_match_source_job_title: "产品经理" };
  const otherId = otherAnalysis.questions[0].id;
  const grouped = aggregateClusters([{ representative_id: id, member_ids: [id, otherId], canonical_question: q.normalized_question, category: "general", topic: null }], [...a.questions, ...otherAnalysis.questions]);
  const before = { ...overview(), ...grouped, post_analyses: [a, otherAnalysis] };
  let calls = 0;
  const result = await enrichOverview({ company: "阿里云", jobTitle: "产品经理" }, [p, other], before, undefined, async () => ++calls === 1 ? raw : ({ ...raw, question_relevances: [{ id: otherId, normalized_question: q.normalized_question, relevance: "excluded", preparation_relevance: "other", preparation_family: "motivation_and_fit", preparation_signature: "generic", reason: "不相关" }] }));
  assert.equal(result.questions[0].variants.length, 1);
  assert.equal(result.questions[0].source_post_count, 1);
  assert.deepEqual(result.questions[0].source_distribution, { nowcoder: 1, xiaohongshu: 0 });
  assert.equal(result.mapping.length, 1);
});

test("wording cleanup preserves original question and exact evidence", () => {
  const result = validatePresentation({ ...raw, question_relevances: [{ id, normalized_question: "你为什么选择产品经理这一职业？", relevance: "C", preparation_relevance: "other", preparation_family: "motivation_and_fit", preparation_signature: "product_manager_motivation_and_fit", reason: "职业动机" }] }, a, p);
  assert.equal(result.questions[0].original_question, a.questions[0].original_question);
  assert.equal(result.questions[0].evidence_text, a.questions[0].evidence_text);
  assert.equal(result.questions[0].evidence_start, a.questions[0].evidence_start);
  assert.equal(result.questions[0].normalized_question, "你为什么选择产品经理这一职业？");
  assert.throws(() => validatePresentation({ ...raw, question_relevances: [{ id, relevance: "C", preparation_relevance: "other", preparation_family: "motivation_and_fit", preparation_signature: "product_manager_motivation_and_fit", reason: "missing normalized" }] }, a, p));
});
