// 只请求本机应用；平台 HTTP 请求由应用启动的 Python crawler 发起。
import assert from "node:assert/strict";

const [company = "阿里云", jobTitle = "产品经理", origin = "http://127.0.0.1:3122"] = process.argv.slice(2);
const base = new URL(origin);
assert.ok(["127.0.0.1", "localhost", "[::1]"].includes(base.hostname), "验证脚本只允许本机应用地址");
assert.ok(["http:", "https:"].includes(base.protocol), "应用地址必须使用 HTTP(S)");

try {
  const started = Date.now();
  const response = await fetch(new URL("/api/research", base), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ company, jobTitle }),
    signal: AbortSignal.timeout(210_000),
  });
  assert.equal(response.status, 200, "本机 retrieval API 返回失败");
  const result = await response.json();
  assert.equal(response.headers.get("cache-control"), "no-store");
  assert.ok(Array.isArray(result.posts));
  assert.equal(result.execution.platforms.length, 2);
  const identities = new Set();
  for (const post of result.posts) {
    for (const key of ["source", "source_post_id", "url", "title", "content_text", "author", "published_at", "retrieved_at", "search_query", "content_type"]) {
      assert.ok(Object.hasOwn(post, key), `缺少字段 ${key}`);
    }
    assert.ok(post.content_text.trim());
    assert.ok(["text", "image_text"].includes(post.content_type));
    const identity = `${post.source}:${post.source_post_type || "note"}:${post.source_post_id}`;
    assert.ok(!identities.has(identity), "返回重复帖子");
    identities.add(identity);
    assert.ok(!post.url.includes("xsec_token"));
  }
  for (const platform of result.execution.platforms) {
    assert.ok(platform.attempted_count <= 45);
    assert.ok(platform.returned_count <= 15);
    assert.equal(platform.returned_count, result.posts.filter(post => post.source === platform.source).length);
    assert.ok(!platform.reasons.some(reason => reason.code.startsWith("robots_")), "产品状态不应包含额外 robots 预检结果");
  }
  const bothHaveBodies = ["nowcoder", "xiaohongshu"].every(source => result.posts.some(post => post.source === source));
  console.log(JSON.stringify({ checked_at: new Date().toISOString(), company, jobTitle,
    elapsed_ms: Date.now() - started, ...result.execution,
    total_posts: result.posts.length, both_platforms_have_bodies: bothHaveBodies,
    posts: result.posts.map(post => ({ source: post.source, source_post_type: post.source_post_type,
      content_chars: post.content_text.length, has_author: !!post.author, has_published_at: !!post.published_at })) }, null, 2));
  // 无正文可以是合理的产品结果，但不算双平台正文验收通过。
  if (!bothHaveBodies) process.exitCode = 2;
} catch (error) {
  console.error(error instanceof Error ? error.message : "本机验证失败");
  process.exitCode = 1;
}
