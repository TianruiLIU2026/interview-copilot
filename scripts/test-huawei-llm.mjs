import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import ts from "typescript";

const source = readFileSync(new URL("../app/api/llm.ts", import.meta.url), "utf8");
const { outputText } = ts.transpileModule(source, {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ES2022 },
});
const { getProviderConfig, parseStructuredJson, structuredCall } = await import(`data:text/javascript;base64,${Buffer.from(outputText).toString("base64")}`);

test("MaaS JSON wrapped in a code fence or short preface remains schema-validatable", () => {
  assert.deepEqual(parseStructuredJson('```json\n{"clusters":[]}\n```'), { clusters: [] });
  assert.deepEqual(parseStructuredJson('结果如下：\n{"clusters":[]}'), { clusters: [] });
  assert.throws(() => parseStructuredJson('not json'), { code: "invalid_output" });
});

function withEnvironment(values, action) {
  const previous = Object.fromEntries(Object.keys(values).map(key => [key, process.env[key]]));
  for (const [key, value] of Object.entries(values)) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
  return Promise.resolve().then(action).finally(() => {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });
}

test("Huawei credentials select the requested endpoint/model despite old provider configuration", () =>
  withEnvironment({ HUAWEI_MAAS_API_KEY: "test-only", HUAWEI_MAAS_BASE_URL: "https://api-ap-southeast-1.modelarts-maas.com/openai/v1/", HUAWEI_MAAS_MODEL: "glm-5.2", GROQ_API_KEY: "old-test-only", AI_MODEL: "old-model" }, () => {
    const config = getProviderConfig();
    assert.equal(config.apiUrl, "https://api-ap-southeast-1.modelarts-maas.com/openai/v1/chat/completions");
    assert.equal(config.model, "glm-5.2");
    assert.equal(config.name, "Huawei MaaS");
  }));

test("missing Huawei credentials never fall back to old providers", () =>
  withEnvironment({ HUAWEI_MAAS_API_KEY: undefined, GROQ_API_KEY: "old-test-only", OPENAI_API_KEY: "old-test-only" }, async () => {
    assert.equal(getProviderConfig(), null);
    await assert.rejects(structuredCall("post_relevance", {}, "test"), { code: "credentials_missing" });
  }));

test("structured requests use documented MaaS parameters and retain schema guidance", () =>
  withEnvironment({ HUAWEI_MAAS_API_KEY: "test-only", HUAWEI_MAAS_BASE_URL: undefined, HUAWEI_MAAS_MODEL: undefined }, async () => {
    const previousFetch = globalThis.fetch;
    const schema = { type: "object", properties: { relevance: { type: "string" } }, required: ["relevance"], additionalProperties: false };
    globalThis.fetch = async (url, options) => {
      assert.equal(url, "https://api-ap-southeast-1.modelarts-maas.com/openai/v1/chat/completions");
      assert.equal(options.headers.Authorization, "Bearer test-only");
      const body = JSON.parse(options.body);
      assert.equal(body.model, "glm-5.2");
      assert.deepEqual(body.chat_template_kwargs, { thinking: false });
      assert.equal(body.max_completion_tokens, 500);
      assert.equal("response_format" in body, false);
      assert.equal("reasoning_effort" in body, false);
      assert.ok(body.messages[1].content.includes(JSON.stringify(schema)));
      return new Response(JSON.stringify({ choices: [{ finish_reason: "stop", message: { content: '{"relevance":"relevant"}' } }] }), { status: 200 });
    };
    try { assert.deepEqual(await structuredCall("post_relevance", schema, "sample text"), { relevance: "relevant" }); }
    finally { globalThis.fetch = previousFetch; }
  }));

test("Huawei authentication errors remain sanitized", () =>
  withEnvironment({ HUAWEI_MAAS_API_KEY: "test-only" }, async () => {
    const previousFetch = globalThis.fetch;
    globalThis.fetch = async () => new Response("provider detail must stay private", { status: 401 });
    try { await assert.rejects(structuredCall("post_questions", {}, "test"), { code: "credentials_invalid", message: "credentials_invalid" }); }
    finally { globalThis.fetch = previousFetch; }
  }));

test("larger cluster output budget is isolated from per-post calls", () =>
  withEnvironment({ HUAWEI_MAAS_API_KEY: "test-only" }, async () => {
    const previousFetch = globalThis.fetch;
    const budgets = [];
    globalThis.fetch = async (url, options) => {
      budgets.push(JSON.parse(options.body).max_completion_tokens);
      return new Response(JSON.stringify({ choices: [{ finish_reason: "stop", message: { content: '{}' } }] }), { status: 200 });
    };
    try {
      await structuredCall("question_clusters", {}, "cluster input");
      await structuredCall("post_questions", {}, "post input");
      assert.deepEqual(budgets, [16000, 8000]);
    } finally { globalThis.fetch = previousFetch; }
  }));
