import { readFile, writeFile, mkdir } from "node:fs/promises";
import { createRequire } from "node:module";
import { dirname, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import ts from "typescript";

export async function loadAnalysis() {
  const require = createRequire(import.meta.url);
  require(require.resolve("@next/env", { paths: [dirname(require.resolve("next/package.json"))] })).loadEnvConfig(process.cwd());
  const files = ["app/api/llm.ts", "app/api/research/analysis.ts", "app/api/research/presentation.ts", "app/types/question-overview.ts"];
  for (const file of files) {
    const dest = resolve("work/analysis-runtime", file.replace(/\.ts$/, ".mjs"));
    await mkdir(dirname(dest), { recursive: true });
    const compiled = ts.transpileModule(await readFile(file, "utf8"), { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText.replace(/from "(\.[^"]+)"/g, 'from "$1.mjs"');
    await writeFile(dest, compiled);
  }
  return import(pathToFileURL(resolve("work/analysis-runtime/app/api/research/analysis.mjs")).href);
}

async function main() {
  const inputPath = process.argv[2] || "work/analysis-input.json";
  const outputPath = process.argv[3] || "work/analysis-result.json";
  const data = JSON.parse(await readFile(inputPath, "utf8"));
  const { analyzePosts, validatePosts } = await loadAnalysis();
  const { structuredCall } = await import(pathToFileURL(resolve("work/analysis-runtime/app/api/llm.mjs")).href);
  const posts = validatePosts(data.posts);
  if (!posts) throw Error("Invalid input posts");
  let calls = 0;
  const started = Date.now();
  const result = await analyzePosts({ company: data.company, jobTitle: data.jobTitle }, posts, undefined,
    async (...args) => { console.log(`LLM ${++calls}: ${args[0]}`); return structuredCall(...args); });
  await writeFile(outputPath, JSON.stringify({ company: data.company, jobTitle: data.jobTitle, checked_at: new Date().toISOString(), elapsed_ms: Date.now() - started, posts, analysis: result }, null, 2));
  console.log(JSON.stringify({ status: result.status, counts: result.counts, clustering: result.clustering_status,
    posts: result.post_analyses.map(p => ({ key: p.post_key, relevance: p.relevance, reason: p.reason, extraction: p.extraction_status, error: p.error_code, questions: p.questions.length })), warnings: result.warnings }, null, 2));
  if (result.status !== "success") process.exitCode = 2;
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  main().catch(error => { console.error(error.message); process.exitCode = 1; });
}
