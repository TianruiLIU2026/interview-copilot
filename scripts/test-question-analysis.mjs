import assert from "node:assert/strict";
import { test } from "node:test";
import { loadAnalysis } from "./verify-analysis.mjs";
const { postKey, validatePosts, validatePreviousAnalyses, validatePreviousClusterGroups, validateExtraction, validateClusters, aggregateClusters, buildClusterGroups, analyzePosts, applyQuestionQuality } = await loadAnalysis();

function post(source = "nowcoder", id = "1") {
  return { source, source_post_id: id, ...(source === "nowcoder" ? { source_post_type: "discuss" } : {}),
    url: source === "nowcoder" ? `https://www.nowcoder.com/discuss/${id || "fallback"}` : `https://www.xiaohongshu.com/explore/${id || "fallback"}`,
    title: "阿里云产品经理面经", content_text: "今天参加阿里云产品经理面试\n为什么从 SA 转产品？\n为什么想做产品？",
    author: null, published_at: null, retrieved_at: "2026-09-17T00:00:00Z", search_query: "阿里云 产品经理 面经", content_type: "text" };
}
function raw(questions = []) { return { relevance: "relevant", reason: "明确报告目标岗位面试", relevance_line: 0, role_match: "exact", role_match_reason: "来源岗位与目标岗位一致", role_match_source_job_title: "产品经理", questions }; }
const q = { normalized_question: "为什么从解决方案岗位转向产品经理？", original_question: "为什么从 SA 转产品？", category: "职业动机与岗位认知", topic: "职业转换", context: "SA 转产品", start_line: 1, end_line: 1 };

test("source identity is platform scoped and stable when ID is absent", () => {
  assert.notEqual(postKey(post()), postKey(post("xiaohongshu")));
  assert.equal(postKey(post("nowcoder", "")), postKey(post("nowcoder", "")));
  assert.match(postKey(post("nowcoder", "")), /url-/);
  assert.equal(validatePosts([post(), post()]).length, 1);
  assert.equal(validatePosts([{ ...post(), url: "https://evil.example/test" }]), null);
});

test("original wording and evidence offsets must locate in the untouched body", () => {
  const p = post();
  const result = validateExtraction(raw([q]), p);
  assert.equal(result.extraction_status, "success");
  const extracted = result.questions[0];
  assert.equal(p.content_text.slice(extracted.evidence_start, extracted.evidence_end), extracted.evidence_text);
  assert.equal(extracted.original_question, q.original_question);
  for (const change of [{ original_question: "模型猜测的问题？" }, { start_line: 100, end_line: 100 }, { category: "Invented category" }]) {
    const invalid = validateExtraction(raw([{ ...q, ...change }]), p);
    assert.equal(invalid.extraction_status, "failed");
    assert.equal(invalid.questions.length, 0);
  }
});

test("no questions, failed extraction, uncertain and excluded are distinct", () => {
  assert.equal(validateExtraction(raw(), post()).extraction_status, "empty");
  for (const relevance of ["uncertain", "excluded"]) {
    const result = validateExtraction({ ...raw(), relevance }, post());
    assert.equal(result.extraction_status, "skipped");
    assert.throws(() => validateExtraction({ ...raw([q]), relevance }, post()));
  }
});

test("same-post repetitions count once, platform sources count independently, all variants survive", () => {
  const a = validateExtraction(raw([q, q]), post()).questions;
  const b = validateExtraction(raw([q]), post("xiaohongshu")).questions;
  const extracted = [...a, ...b];
  const plans = validateClusters({ clusters: [{ representative_id: a[0].id, member_ids: extracted.map(x => x.id), canonical_question: q.normalized_question, category: "general", topic: q.topic }] }, extracted);
  const result = aggregateClusters(plans, extracted);
  assert.equal(result.questions[0].occurrence_count, 2);
  assert.equal(result.questions[0].source_post_count, 2);
  assert.deepEqual(result.questions[0].source_distribution, { xiaohongshu: 1, nowcoder: 1 });
  assert.equal(result.questions[0].variants.length, 3);
  assert.equal(result.mapping.length, 3);
});

test("clustering must cover every extraction exactly once and cannot invent members", () => {
  const extracted = validateExtraction(raw([q, q]), post()).questions;
  const cluster = { representative_id: extracted[0].id, member_ids: [extracted[0].id], canonical_question: q.normalized_question, category: "general", topic: null };
  assert.throws(() => validateClusters({ clusters: [cluster] }, extracted));
  assert.throws(() => validateClusters({ clusters: [cluster, cluster] }, extracted));
  assert.throws(() => validateClusters({ clusters: [{ ...cluster, member_ids: ["made-up"] }] }, extracted));
});

test("single-post service failure preserves valid questions and excludes failed sample from counts", async () => {
  let calls = 0;
  const result = await analyzePosts({ company: "阿里云", jobTitle: "产品经理" }, [post(), post("xiaohongshu")], undefined, async name => {
    if (name === "post_relevance") return raw();
    if (name === "post_questions") { if (++calls === 2) throw Error("simulated failure"); return raw([q]); }
    const id = validateExtraction(raw([q]), post()).questions[0].id;
    return { clusters: [{ representative_id: id, member_ids: [id], canonical_question: q.normalized_question, category: "general", topic: null }] };
  });
  assert.equal(result.status, "partial");
  assert.equal(result.counts.analyzed_samples, 1);
  assert.equal(result.counts.failed, 1);
  assert.equal(result.questions[0].source_post_count, 1);
});

test("mismatch role family is excluded before extraction", async () => {
  let extractions = 0;
  const result = await analyzePosts({ company: "阿里云", jobTitle: "产品经理" }, [post()], undefined, async name => {
    if (name === "post_relevance") return { ...raw(), relevance: "excluded", role_match: "mismatch", role_match_reason: "Java 软件开发不属于产品经理岗位族", role_match_source_job_title: "Java 软件开发" };
    extractions++; return raw([q]);
  });
  assert.equal(extractions, 0);
  assert.equal(result.post_analyses[0].role_match, "mismatch");
  assert.equal(result.post_analyses[0].questions.length, 0);
  assert.equal(result.counts.extracted, 0);
  assert.equal(result.sources.length, 0);
});

test("adjacent product roles remain eligible while developer roles do not", async () => {
  const adjacent = { ...post("xiaohongshu", "adjacent"), title: "B2B 产品经理面经" };
  const mismatch = { ...post("nowcoder", "backend"), title: "Java 后端开发面经" };
  let relevanceCalls = 0, extractionCalls = 0;
  const result = await analyzePosts({ company: "阿里云", jobTitle: "产品经理" }, [adjacent, mismatch], undefined, async name => {
    if (name === "post_relevance") {
      const adjacentRole = relevanceCalls++ === 0;
      return { ...raw(), role_match: adjacentRole ? "adjacent" : "mismatch", role_match_reason: adjacentRole ? "B2B 产品经理属于相近产品岗位族" : "Java 后端开发不属于产品经理岗位族", role_match_source_job_title: adjacentRole ? "B2B 产品经理" : "Java 后端开发", relevance: adjacentRole ? "relevant" : "excluded" };
    }
    if (name === "post_questions") { extractionCalls++; return raw([q]); }
    return { clusters: [] };
  });
  assert.equal(extractionCalls, 1);
  assert.equal(result.post_analyses[0].role_match, "adjacent");
  assert.equal(result.post_analyses[0].relevance, "relevant");
  assert.equal(result.post_analyses[1].role_match, "mismatch");
  assert.equal(result.post_analyses[1].relevance, "excluded");
  assert.equal(result.counts.role_adjacent, 1);
  assert.equal(result.counts.role_mismatch, 1);
  assert.equal(result.sources.some(source => source.post_key === result.post_analyses[1].post_key), false);
});

test("legacy successful relevance without a reliable role becomes unknown without re-extracting", async () => {
  const p = post();
  const legacy = { ...validateExtraction({ ...raw(), reason: "正文明确报告目标公司/岗位产品经理实际面试", role_match: undefined, role_match_reason: undefined, role_match_source_job_title: undefined }, p), rule_version: "quality-2026-09-17-v2" };
  let extractionCalls = 0;
  const result = await analyzePosts({ company: "阿里云", jobTitle: "产品经理" }, [p], undefined, async name => {
    if (name === "post_relevance") return { ...raw(), role_match: undefined, role_match_reason: undefined, role_match_source_job_title: undefined };
    if (name === "post_questions") { extractionCalls++; return raw(); }
    return { clusters: [] };
  }, [legacy]);
  assert.equal(extractionCalls, 0);
  assert.equal(result.post_analyses[0].role_match, "unknown");
  assert.equal(result.post_analyses[0].relevance, "excluded");
  assert.equal(result.counts.role_unknown, 1);
});

test("product operations needs explicit PM-like responsibilities for adjacency", async () => {
  const operations = { ...post("xiaohongshu", "operations"), title: "AI 产品运营面经", content_text: "参加 AI 产品运营面试，主要负责用户增长、活动执行和内容运营。" };
  const result = await analyzePosts({ company: "阿里云", jobTitle: "产品经理" }, [operations], undefined, async name => {
    if (name === "post_relevance") return { ...raw(), role_match: "adjacent", role_match_reason: "产品运营同属产品岗位族", role_match_source_job_title: "AI产品运营" };
    throw new Error("operations mismatch must be excluded before extraction");
  });
  assert.equal(result.post_analyses[0].role_match, "mismatch");
  assert.equal(result.post_analyses[0].relevance, "excluded");
  assert.equal(result.counts.role_mismatch, 1);
});

test("question quality keeps concrete prompts and filters labels and context-free instructions", () => {
  const p = { ...post(), content_text: [
    "今天参加阿里云产品经理面试",
    "介绍实习项目，讲一下平台输入到输出完整链路",
    "SQL 和数据分析基础",
    "自我介绍",
    "介绍项目",
    "建议准备 SQL",
  ].join("\n") };
  const make = (original, index) => ({ normalized_question: original, original_question: original, category: "项目与协作", topic: null, context: "", start_line: index, end_line: index });
  const validated = validateExtraction(raw([
    make("介绍实习项目，讲一下平台输入到输出完整链路", 1),
    make("SQL 和数据分析基础", 2),
    make("自我介绍", 3),
    make("介绍项目", 4),
    make("建议准备 SQL", 5),
  ]), p);
  const result = applyQuestionQuality(validated.questions);
  assert.equal(result.kept.length, 1);
  assert.equal(result.kept[0].quality_decision, "keep");
  assert.equal(result.filtered.length, 4);
  assert.deepEqual(result.filtered.map(q => q.quality_reason), ["generic_topic_only", "generic_instruction_without_context", "generic_instruction_without_context", "author_summary_not_question"]);
});

test("client-provided reusable results require exact source evidence", () => {
  const p = post();
  const completed = validateExtraction(raw([q]), p);
  assert.equal(validatePreviousAnalyses([completed], [p])?.length, 1);
  assert.equal(validatePreviousAnalyses([{ ...completed, questions: [{ ...completed.questions[0], evidence_text: "fabricated" }] }], [p]), null);
  assert.equal(validatePreviousAnalyses([{ ...completed, post_key: "nowcoder:discuss:other" }], [p]), null);
});

test("candidate groups use topic and text similarity, then reuse successful group calls", async () => {
  const first = post(), second = post("xiaohongshu");
  const expected = [...validateExtraction(raw([q]), first).questions, ...validateExtraction(raw([q]), second).questions];
  assert.equal(buildClusterGroups(expected).length, 1);
  let relevanceCalls = 0, extractionCalls = 0, groupCalls = 0;
  const call = async name => {
    if (name === "post_relevance") { relevanceCalls++; return raw(); }
    if (name === "post_questions") { extractionCalls++; return raw([q]); }
    groupCalls++;
    return { clusters: [{ representative_id: expected[0].id, member_ids: expected.map(question => question.id), canonical_question: q.normalized_question, category: "general", topic: null }] };
  };
  const firstRun = await analyzePosts({ company: "阿里云", jobTitle: "产品经理" }, [first, second], undefined, call);
  const secondRun = await analyzePosts({ company: "阿里云", jobTitle: "产品经理" }, [first, second], undefined, call, firstRun.post_analyses, firstRun.cluster_groups);
  assert.equal(extractionCalls, 2);
  assert.equal(groupCalls, 1);
  assert.equal(relevanceCalls, 2);
  assert.equal(secondRun.questions[0].source_post_count, 2);
  assert.equal(secondRun.mapping.length, 2);
});

test("failed candidate group remains explicit and retries only that group", async () => {
  const first = post(), second = post("xiaohongshu");
  const expected = [...validateExtraction(raw([q]), first).questions, ...validateExtraction(raw([q]), second).questions];
  let calls = 0;
  const failing = await analyzePosts({ company: "阿里云", jobTitle: "产品经理" }, [first, second], undefined, async name => {
    if (name === "post_relevance") return raw();
    if (name === "post_questions") return raw([q]);
    calls++; throw Error("group unavailable");
  });
  assert.equal(failing.clustering_status, "failed");
  assert.equal(failing.questions.length, 0);
  assert.equal(failing.cluster_groups[0].status, "failed");
  const recovered = await analyzePosts({ company: "阿里云", jobTitle: "产品经理" }, [first, second], undefined, async name => {
    if (name === "post_relevance") return raw();
    if (name === "post_questions") throw Error("successful extraction must be reused");
    calls++; return { clusters: [{ representative_id: expected[0].id, member_ids: expected.map(question => question.id), canonical_question: q.normalized_question, category: "general", topic: null }] };
  }, failing.post_analyses, failing.cluster_groups);
  assert.equal(calls, 2);
  assert.equal(recovered.clustering_status, "success");
  assert.equal(recovered.mapping.length, 2);
});

test("previous cluster groups require stable structure", () => {
  assert.equal(validatePreviousClusterGroups([{ group_key: "g", member_ids: ["q"], status: "failed", error_code: "timeout" }])?.length, 1);
  assert.equal(validatePreviousClusterGroups([{ group_key: "g", member_ids: [], status: "failed", error_code: "timeout" }]), null);
});

test("normalization clusters product-career motivation and fit as one preparation unit", () => {
  const p = { ...post(), content_text: ["我参加产品经理面试", "为什么想做产品经理？", "为什么选择产品经理这个方向？", "为什么认为自己适合做产品经理？", "你做产品经理的优势是什么？", "你如何判断需求优先级？"].join("\n") };
  const make = (original, line) => ({ normalized_question: original, original_question: original, category: "职业动机与岗位认知", topic: null, context: "", start_line: line, end_line: line });
  const extracted = validateExtraction(raw([make("为什么想做产品经理？", 1), make("为什么选择产品经理这个方向？", 2), make("为什么认为自己适合做产品经理？", 3), make("你做产品经理的优势是什么？", 4), { ...make("你如何判断需求优先级？", 5), category: "产品与业务" }]), p).questions;
  const groups = buildClusterGroups(extracted);
  assert.equal(groups.some(group => group.member_ids.length === 4), true);
  assert.equal(groups.some(group => group.member_ids.includes(extracted[4].id) && group.member_ids.length > 1), false);
  const plans = validateClusters({ clusters: [
    { representative_id: extracted[0].id, member_ids: extracted.slice(0, 4).map(question => question.id), canonical_question: "为什么选择产品经理，以及为什么适合这个岗位？", category: "general", topic: "职业动机" },
    { representative_id: extracted[4].id, member_ids: [extracted[4].id], canonical_question: "你如何判断需求优先级？", category: "product_and_user", topic: "需求判断" },
  ] }, extracted);
  const result = aggregateClusters(plans, extracted.map((question, index) => ({ ...question, relevance: index < 4 ? "B" : "A", preparation_relevance: index < 4 ? "relevant" : "strong" })));
  assert.equal(result.questions.length, 2);
  assert.equal(result.questions.find(question => question.category === "general")?.similar_questions.length, 4);
  assert.equal(result.questions.find(question => question.category === "general")?.preparation_relevance, "relevant");
  assert.equal(result.questions.find(question => question.category === "product_and_user")?.preparation_relevance, "strong");
  assert.equal(new Set(result.mapping.map(item => item.extracted_question_id)).size, extracted.length);
});

test("normalization output is limited to four categories and preserves source variants", () => {
  const base = validateExtraction(raw([q]), post()).questions[0];
  const variants = [
    { ...base, id: "category-product", normalized_question: "如何判断用户需求？", source_post_id: "p" },
    { ...base, id: "category-business", normalized_question: "如何分析竞争格局？", source_post_id: "b" },
    { ...base, id: "category-tech", normalized_question: "如何评估 AI 功能的技术约束？", source_post_id: "t" },
    { ...base, id: "category-general", normalized_question: "为什么选择产品经理？", source_post_id: "g" },
  ];
  const categories = ["product_and_user", "business_and_strategy", "technical_and_ai", "general"];
  const plans = validateClusters({ clusters: variants.map((question, index) => ({ representative_id: question.id, member_ids: [question.id], canonical_question: question.normalized_question, category: categories[index], topic: null })) }, variants);
  const result = aggregateClusters(plans, variants);
  assert.deepEqual(new Set(result.questions.map(question => question.category)), new Set(categories));
  assert.equal(result.questions.every(question => question.variants.length === 1 && question.similar_questions[0] === question.variants[0].normalized_question), true);
  assert.equal(result.questions.every(question => ["strong", "relevant", "other"].includes(question.preparation_relevance)), true);
});

test("preparation signatures bridge top-level categories for conflict-resolution questions", () => {
  const p = { ...post(), content_text: ["我参加产品经理面试", "你觉得你的算法同学对你满意吗？", "工作中是否遇到过沟通障碍？你是怎么解决的？", "和研发团队有分歧怎么解决？", "你和研发吵过架吗？怎么解决的？", "销售、算法、客户三方打架，你怎么办？"].join("\n") };
  const prompts = [
    ["你觉得你的算法同学对你满意吗？", "职业动机与岗位认知"],
    ["工作中是否遇到过沟通障碍？你是怎么解决的？", "项目与协作"],
    ["和研发团队有分歧怎么解决？", "产品与业务"],
    ["你和研发吵过架吗？怎么解决的？", "AI 与技术"],
    ["销售、算法、客户三方打架，你怎么办？", "项目与协作"],
  ].map(([original, category], index) => ({ normalized_question: original, original_question: original, category, topic: null, context: "", start_line: index + 1, end_line: index + 1 }));
  const extracted = validateExtraction(raw(prompts), p).questions;
  const groups = buildClusterGroups(extracted);
  assert.equal(groups.length, 1);
  assert.equal(groups[0].member_ids.length, 5);
  const plans = validateClusters({ clusters: [{ representative_id: extracted[0].id, member_ids: extracted.map(q => q.id), canonical_question: "如何处理跨团队分歧与复杂干系人冲突？", category: "general", topic: "跨团队协作" }] }, extracted);
  assert.equal(aggregateClusters(plans, extracted).questions[0].canonical_question, "如何处理跨团队分歧与复杂干系人冲突？");
});
