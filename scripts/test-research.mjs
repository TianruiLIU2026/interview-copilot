import assert from "node:assert/strict";
import { readFile, mkdir, writeFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";
import { test } from "node:test";
import ts from "typescript";

// 使用项目现有 TypeScript 编译器，无新增测试依赖；产物仅写入忽略的 work/。
const compiledPath = resolve("work/research-tests/retrieval.mjs");
await mkdir(resolve("work/research-tests"), { recursive: true });
const source = await readFile("app/api/research/retrieval.ts", "utf8");
await writeFile(compiledPath, ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText);
const { parseResearchRequest, deduplicatePosts, collectResearch, validPlatformResult, platformFailure, runPlatform } = await import(pathToFileURL(compiledPath).href);

function post(source = "nowcoder", id = "1", kind = "discuss") {
  return { source, source_post_id: id, ...(source === "nowcoder" ? { source_post_type: kind } : {}),
    url: source === "nowcoder" ? `https://www.nowcoder.com/${kind === "feed" ? "feed/main/detail" : "discuss"}/${id}` : `https://www.xiaohongshu.com/explore/${id}`,
    title: "测试面经", content_text: "正文", author: null, published_at: null,
    retrieved_at: "2026-09-17T00:00:00Z", search_query: "公司 岗位 面经", content_type: "text" };
}

function success(source, posts = []) {
  return { posts, execution: { source, status: "success", reasons: [], discovered_count: posts.length,
    attempted_count: posts.length, returned_count: posts.length, skipped_count: 0 } };
}

test("API only accepts company and jobTitle, rejecting JD and invalid input", () => {
  assert.deepEqual(parseResearchRequest({ company: " 公司 ", jobTitle: " 产品  经理 " }), { company: "公司", jobTitle: "产品 经理" });
  for (const invalid of [null, [], {}, { company: "", jobTitle: "岗位" }, { company: "公司", jobTitle: "岗位", jd: "JD" }, { company: "x".repeat(101), jobTitle: "岗位" }]) {
    assert.equal(parseResearchRequest(invalid), null);
  }
});

test("dedup by platform/type/id or normalized URL; Feed and Discuss do not collide", () => {
  const original = post();
  const duplicateUrl = { ...post("nowcoder", "other"), url: original.url + "?tracking=1#part" };
  assert.equal(deduplicatePosts([original, { ...original }, duplicateUrl, post("nowcoder", "1", "feed"), post("xiaohongshu")]).length, 3);
});

test("both platforms start together and a rejected platform preserves the other", async () => {
  const started = [];
  let release;
  const gate = new Promise((resolveGate) => { release = resolveGate; });
  const promise = collectResearch({ company: "公司", jobTitle: "岗位" }, undefined, async (source, query) => {
    assert.equal(query, "公司 岗位 面经");
    started.push(source);
    await gate;
    if (source === "xiaohongshu") throw new Error("fixture failure");
    return success(source, [post(source)]);
  });
  assert.deepEqual(started, ["xiaohongshu", "nowcoder"]);
  release();
  const result = await promise;
  assert.equal(result.posts.length, 1);
  assert.equal(result.execution.status, "partial");
  assert.equal(result.execution.platforms[0].status, "failed");
});

test("empty success is distinct from both platforms failing", async () => {
  const empty = await collectResearch({ company: "公司", jobTitle: "岗位" }, undefined, async (source) => success(source));
  const failed = await collectResearch({ company: "公司", jobTitle: "岗位" }, undefined, async (source) => platformFailure(source, "timeout", "超时"));
  assert.equal(empty.execution.status, "success");
  assert.equal(failed.execution.status, "failed");
  assert.deepEqual(empty.posts, []);
});

test("malformed body, identity, URL and counts cannot cross worker boundary", () => {
  assert.ok(validPlatformResult(success("nowcoder", [post()]), "nowcoder"));
  for (const invalid of [{ ...post(), url: "javascript:alert(1)" }, { ...post(), content_text: "" }, { ...post(), source: "xiaohongshu" }, { ...post(), source_post_type: undefined }]) {
    assert.equal(validPlatformResult(success("nowcoder", [invalid]), "nowcoder"), false);
  }
  const overBudget = success("nowcoder");
  overBudget.execution.attempted_count = 46;
  assert.equal(validPlatformResult(overBudget, "nowcoder"), false);
  assert.ok(validPlatformResult(success("nowcoder", Array.from({ length: 15 }, (_, i) => post("nowcoder", String(i)))), "nowcoder"));
  assert.equal(validPlatformResult(success("nowcoder", Array.from({ length: 16 }, (_, i) => post("nowcoder", String(i)))), "nowcoder"), false);
});

test("timeout preserves already received posts", () => {
  const result = platformFailure("nowcoder", "timeout", "超时", success("nowcoder", [post()]));
  assert.equal(result.posts.length, 1);
  assert.equal(result.execution.status, "partial");
});

test("missing executable is a structured failure, not an unhandled exception", async () => {
  const previous = process.env.INTERVIEW_PYTHON;
  process.env.INTERVIEW_PYTHON = resolve("work/nonexistent-python-executable");
  try {
    const result = await runPlatform("nowcoder", "公司 岗位 面经");
    assert.equal(result.execution.status, "failed");
    assert.equal(result.execution.reasons[0].code, "dependency_missing");
  } finally {
    if (previous === undefined) delete process.env.INTERVIEW_PYTHON;
    else process.env.INTERVIEW_PYTHON = previous;
  }
});
