import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { loadAnalysis } from "./verify-analysis.mjs";

const retrievalSnapshot = JSON.parse(await readFile("work/coverage-validation/aliyun-run.json", "utf8"));
const run = retrievalSnapshot.runs.find(item => item.company === "阿里云" && item.jobTitle === "产品经理" && item.retrieval?.posts);
const baselineSnapshot = JSON.parse(await readFile("work/full-normalization-alibaba-validation.json", "utf8"));
const baselineAnalysis = baselineSnapshot.analysis;
if (!run || !baselineAnalysis?.post_analyses) throw new Error("Missing fixed Alibaba Cloud + Product Manager dataset");

const { screenPosts, validatePosts, postKey } = await loadAnalysis();
const { structuredCall } = await import(pathToFileURL(resolve("work/analysis-runtime/app/api/llm.mjs")).href);
const baseline = new Map(baselineAnalysis.post_analyses.map(item => [item.post_key, item]));
const posts = validatePosts(run.retrieval.posts.filter(post => baseline.has(`${post.source}:${post.source_post_type ?? "note"}:${post.source_post_id}`)));
if (!posts) throw new Error("Cached posts are invalid");

let calls = 0;
const screened = await screenPosts({ company: run.company, jobTitle: run.jobTitle }, posts, undefined, async (...args) => {
  calls += 1;
  return structuredCall(...args);
});
const differences = [];
const failed = [];
for (const post of posts) {
  const key = postKey(post);
  const next = screened.outcomes.get(key);
  if (!next?.result) { failed.push({ post_key: key, title: post.title, error_code: next?.error_code ?? "missing" }); continue; }
  const previous = baseline.get(key);
  if (!previous || previous.role_match !== next.result.screened.role_match || previous.relevance !== next.result.screened.relevance) {
    differences.push({ post_key: key, title: post.title, before: previous ? { role_match: previous.role_match, relevance: previous.relevance } : null, after: { role_match: next.result.screened.role_match, relevance: next.result.screened.relevance }, reason: next.result.screened.reason });
  }
}
console.log(JSON.stringify({
  posts_screened: posts.length,
  maas_calls_before: posts.length,
  maas_calls_after: calls,
  classification_differences: differences,
  failed_or_missing_posts: failed,
}, null, 2));
if (failed.length || differences.length) process.exitCode = 2;
