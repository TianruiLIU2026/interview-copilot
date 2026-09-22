import { readFile, writeFile } from "node:fs/promises";
import { loadAnalysis } from "./verify-analysis.mjs";

const snapshot = JSON.parse(await readFile("work/coverage-validation/aliyun-run.json", "utf8"));
const fixed = JSON.parse(await readFile("work/normalization-alibaba-validation.json", "utf8"));
const run = snapshot.runs.find(item => item.analysis);
if (!run?.retrieval?.posts || !fixed.result) throw new Error("Missing fixed Alibaba normalization result");
await loadAnalysis();
const { enrichOverview } = await import(new URL("../work/analysis-runtime/app/api/research/presentation.mjs", import.meta.url));
const { structuredCall } = await import("../work/analysis-runtime/app/api/llm.mjs");
const started = Date.now();
const result = await enrichOverview({ company: run.company, jobTitle: run.jobTitle }, run.retrieval.posts, fixed.result, undefined, structuredCall);
const questions = result.questions;
const report = {
  target: { company: run.company, jobTitle: run.jobTitle }, elapsed_ms: Date.now() - started,
  presentation_status: result.presentation_status,
  relevance: Object.fromEntries(["strong", "relevant", "other"].map(value => [value, questions.filter(q => q.preparation_relevance === value).length])),
  examples: questions.filter(q => q.variants.some(v => v.preparation_relevance)).slice(0, 12).map(q => ({ canonical_question: q.canonical_question, preparation_relevance: q.preparation_relevance, legacy_ab: q.relevance, reason: q.relevance_reason })),
  final_clusters: questions.length,
  assigned_records: new Set(questions.flatMap(q => q.variants.map(v => v.id))).size,
  duplicated_records: questions.flatMap(q => q.variants).length - new Set(questions.flatMap(q => q.variants.map(v => v.id))).size,
};
await writeFile("work/relevance-alibaba-validation.json", JSON.stringify({ report, result }, null, 2));
console.log(JSON.stringify(report, null, 2));
