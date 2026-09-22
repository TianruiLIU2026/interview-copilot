// 只请求本机应用：实际平台 HTTP 仍由应用启动的本机 Python crawler 发起。
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { request as httpRequest } from "node:http";
import { request as httpsRequest } from "node:https";
import { pathToFileURL } from "node:url";

const origin = process.argv[2] ?? "http://127.0.0.1:3135";
if (!["127.0.0.1", "localhost"].includes(new URL(origin).hostname)) throw new Error("Only local runtime is allowed");
const mode = process.argv[3] ?? "retrieval";
const selected = Number(process.argv[4] ?? -1);
const outputPath = resolve(process.argv[5] ?? "work/coverage-validation/real-coverage-runs.json");
const targets = [
  { company: "阿里云", jobTitle: "产品经理" },
  { company: "腾讯云", jobTitle: "AI 产品经理" },
  { company: "字节跳动", jobTitle: "后端开发工程师" },
];

async function request(path, body, timeoutMs) {
  // Node fetch 默认 headers timeout 约 5 分钟，短于两段分析预算；只为本机验收显式设置总期限。
  return new Promise((resolveResponse, reject) => {
    const url = new URL(path, origin);
    const payload = JSON.stringify(body);
    const send = url.protocol === "https:" ? httpsRequest : httpRequest;
    const req = send(url, { method: "POST", headers: { "Content-Type": "application/json", "Content-Length": Buffer.byteLength(payload) } }, response => {
      const chunks = [];
      let size = 0;
      response.on("data", chunk => { size += chunk.length; if (size > 12_000_000) req.destroy(new Error("Local response too large")); else chunks.push(chunk); });
      response.on("error", reject);
      response.on("end", () => {
        clearTimeout(timer);
        try {
          const result = JSON.parse(Buffer.concat(chunks).toString("utf8"));
          if (response.statusCode !== 200) throw new Error(result.error || `${path} failed`);
          resolveResponse(result);
        } catch (error) { reject(error); }
      });
    });
    const timer = setTimeout(() => req.destroy(new Error("Local validation timeout")), timeoutMs);
    req.on("error", error => { clearTimeout(timer); reject(error); });
    req.end(payload);
  });
}

await mkdir(resolve("work/coverage-validation"), { recursive: true });
let runs = [];
try { runs = JSON.parse(await readFile(outputPath, "utf8")).runs; } catch (error) {
  if (error.code !== "ENOENT") throw error;
  if (mode !== "retrieval") runs = JSON.parse(await readFile("work/coverage-validation/retrieval-three-targets.json", "utf8")).runs;
}
async function save() { await writeFile(outputPath, JSON.stringify({ checked_at: new Date().toISOString(), origin, runs }, null, 2)); }
for (const [index, target] of targets.entries()) {
  if (selected >= 0 && selected !== index) continue;
  let run = runs.find(r => r.company === target.company && r.jobTitle === target.jobTitle);
  if (!run) { run = { ...target, attempts: [] }; runs.push(run); }
  const started = Date.now();
  try {
    if (mode === "retrieval") {
      if (run.retrieval) continue;
      console.log(`Retrieval: ${target.company} · ${target.jobTitle}`);
      run.retrieval = await request("/api/research", target, 210_000);
      console.log(JSON.stringify(run.retrieval.execution));
    } else {
      if (!run.retrieval?.posts.length) continue;
      if (run.analysis?.status === "success") continue;
      if (run.analysis?.retry_not_before && Date.parse(run.analysis.retry_not_before) > Date.now()) throw new Error(`Retry after ${run.analysis.retry_not_before}`);
      console.log(`Analysis: ${target.company} · ${target.jobTitle}`);
      const previous = run.analysis;
      if (mode === "analysis-runtime") {
        // 本机验收复用产品服务函数，逐阶段保存检查点；不重抓帖子、不生成测试问题。
        const { loadAnalysis } = await import("./verify-analysis.mjs");
        const { analyzePosts, validatePosts, validatePreviousAnalyses, compatibleAnalysisInputId } = await loadAnalysis();
        const { enrichOverview } = await import(pathToFileURL(resolve("work/analysis-runtime/app/api/research/presentation.mjs")).href);
        const { structuredCall } = await import(pathToFileURL(resolve("work/analysis-runtime/app/api/llm.mjs")).href);
        const posts = validatePosts(run.retrieval.posts);
        if (!posts || (previous && !compatibleAnalysisInputId(previous.analysis_input_id, target, posts))) throw new Error("Saved input does not match target and bodies");
        const prior = previous ? validatePreviousAnalyses(previous.post_analyses, posts) : [];
        if (!posts || !prior) throw new Error("Invalid saved evidence");
        const call = async (...args) => { console.log(`LLM stage: ${args[0]}`); return structuredCall(...args); };
        run.analysis = await analyzePosts(target, posts, undefined, call, prior, previous?.cluster_groups ?? []);
        await save();
        run.analysis = await enrichOverview(target, posts, run.analysis, undefined, call);
      } else {
        run.analysis = await request("/api/research/analyze", { ...target, posts: run.retrieval.posts,
          ...(previous ? { previousPostAnalyses: previous.post_analyses, previousClusterGroups: previous.cluster_groups, previousInputId: previous.analysis_input_id } : {}) }, 800_000);
      }
      run.attempts.push({ checked_at: new Date().toISOString(), elapsed_ms: Date.now() - started, analysis: run.analysis });
      console.log(JSON.stringify({ status: run.analysis.status, counts: run.analysis.counts }));
    }
    delete run.error;
  } catch (error) {
    run.error = error instanceof Error ? error.message : "validation_failed";
  }
  run.elapsed_ms = (run.elapsed_ms ?? 0) + Date.now() - started;
  await save();
}

await save();
console.log(JSON.stringify(runs.map(run => ({
  target: `${run.company} · ${run.jobTitle}`, elapsed_ms: run.elapsed_ms,
  posts: run.retrieval?.posts?.length ?? 0, retrieval_status: run.retrieval?.execution?.status,
  analysis_status: run.analysis?.status, clusters: run.analysis?.counts?.clusters ?? 0, error: run.error,
})), null, 2));
