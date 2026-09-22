"use client";

import { useRef, useState, type FormEvent } from "react";
import type { InterviewPost, ResearchRequest, ResearchResponse } from "@/app/types/research";
import { NORMALIZED_CATEGORIES, NORMALIZED_CATEGORY_LABELS, type PostAnalysis, type QuestionCluster, type QuestionOverview } from "@/app/types/question-overview";

const sourceNames = { nowcoder: "牛客", xiaohongshu: "小红书" };
const experienceNames = { firsthand: "亲历", secondhand: "非亲历", unknown: "非亲历" };
const relevanceGroups = [{ value: "A", label: "A · 强相关" }, { value: "B", label: "B · 相关" }, { value: "C", label: "C · 补充参考" }];
const preparationRelevanceNames = { strong: "强相关", relevant: "相关", other: "补充参考" };
const categoryDescriptions = {
  product_and_user: "用户需求、产品设计、用户体验",
  business_and_strategy: "商业模式、市场分析、战略规划",
  technical_and_ai: "技术原理、AI 应用、架构设计",
  general: "沟通协作、职业发展、团队管理",
};

function QuestionCard({ question, sources, index }: { question: QuestionCluster; sources: QuestionOverview["sources"]; index: number }) {
  const entries = [...new Set(question.variants.map(v => v.post_key))].map(key => sources.find(s => s.post_key === key)).filter(s => s !== undefined);
  const relevanceLabel = relevanceGroups.find(g => g.value === question.relevance)?.label;
  const preparationLabel = preparationRelevanceNames[question.preparation_relevance] ?? "补充参考";
  const canonicalQuestion = question.canonical_question || question.normalized_question;
  const categoryLabel = NORMALIZED_CATEGORY_LABELS[question.category];
  const preparationTopic = question.variants.find(variant => variant.preparation_topic)?.preparation_topic;
  return <article className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
    <div className="grid gap-5 lg:grid-cols-[1fr_190px]">
      <div className="min-w-0">
        <div className="flex gap-4">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-xl font-semibold text-blue-600">{index}</span>
          <div className="min-w-0 flex-1">
            <h3 className="text-lg font-semibold leading-7 text-slate-950 sm:text-xl">{canonicalQuestion}</h3>
            <div className="mt-3 flex flex-wrap gap-2 text-xs font-medium">
              <span className="rounded-full bg-blue-50 px-3 py-1.5 text-blue-700">{categoryLabel}</span>
              {question.topic ? <span className="rounded-full bg-violet-50 px-3 py-1.5 text-violet-700">{question.topic}</span> : null}
              {preparationTopic ? <span className="rounded-full bg-slate-100 px-3 py-1.5 text-slate-600">{preparationTopic}</span> : null}
            </div>
          </div>
        </div>
        {question.relevance_reason ? <p className="mt-4 text-sm leading-6 text-slate-600">{question.relevance_reason}</p> : null}
        {question.similar_questions.length ? <details className="mt-4 rounded-lg bg-slate-50 p-4 text-sm text-slate-700">
          <summary className="cursor-pointer font-semibold text-slate-900">相似问法（{question.similar_questions.length}）</summary>
          <ul className="mt-3 list-disc space-y-2 pl-5">{question.similar_questions.map((variant, variantIndex) => <li key={`${question.id}-similar-${variantIndex}`}>{variant}</li>)}</ul>
        </details> : null}
      </div>
      <div className="flex flex-col justify-between gap-4 border-t border-slate-100 pt-4 lg:border-l lg:border-t-0 lg:pl-5 lg:pt-0">
        <div>
          {relevanceLabel ? <p className="text-base font-semibold text-blue-700">{relevanceLabel}</p> : null}
          <p className="mt-1 text-sm text-slate-600">{preparationLabel}</p>
          <p className="mt-2 text-xs text-slate-500">出现 {question.occurrence_count} 次 · 来源 {question.source_post_count} 篇</p>
        </div>
        {entries.length ? <div>
          <p className="mb-2 text-xs font-medium text-slate-500">来源于</p>
          <div className="flex flex-wrap gap-2">{entries.map(entry => <span className="inline-flex max-w-full flex-wrap items-center gap-1" key={entry.post_key}>
            <a className="inline-flex min-h-10 items-center rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-xs font-medium text-blue-700 underline underline-offset-2 hover:bg-blue-100 focus-visible:outline-2 focus-visible:outline-blue-600" href={entry.url} title={entry.title} aria-label={`${sourceNames[entry.source]}：${entry.title}（新标签页打开）`} rel="noreferrer noopener" target="_blank">{sourceNames[entry.source]} ↗</a>
            <span className="rounded-lg border border-amber-200 bg-amber-50 px-2 py-2 text-xs text-amber-900">{experienceNames[entry.source_experience?.experience_type ?? "unknown"]}</span>
          </span>)}</div>
        </div> : null}
      </div>
    </div>
  </article>;
}

function PostCard({ post, analysis }: { post: InterviewPost; analysis?: PostAnalysis }) {
  return <article className="border border-slate-200 bg-white p-5">
    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
      <span>{sourceNames[post.source]}</span>
      <span>·</span><span>{post.author || "作者未提供"}</span>
      <span>·</span><span>{post.published_at ? `发布于 ${post.published_at.slice(0, 10)}` : "发布时间未知"}</span>
    </div>
    <h3 className="mt-3 text-lg font-semibold leading-7 text-slate-950">{post.title}</h3>
    {analysis?.source_experience ? <p className="mt-3 text-sm leading-6 text-slate-600">{experienceNames[analysis.source_experience.experience_type]} · 判断依据：{analysis.source_experience.experience_evidence || "正文没有足够证据确认亲历性"}</p> : null}
    <p className="mt-4 whitespace-pre-wrap break-words text-sm leading-7 text-slate-700">{post.content_text.slice(0, 500)}{post.content_text.length > 500 ? "…" : ""}</p>
    {post.content_text.length > 500 ? <details className="mt-3 text-sm text-slate-700">
      <summary className="cursor-pointer font-medium">展开已获取正文</summary>
      <p className="mt-3 whitespace-pre-wrap break-words leading-7">{post.content_text}</p>
    </details> : null}
    {analysis?.questions.length ? <details className="mt-3 text-sm text-slate-700"><summary className="cursor-pointer font-medium">核对问题原文与证据</summary><div className="mt-3 grid gap-3">{analysis.questions.map(q => <div key={q.id}><p className="font-medium">{q.original_question}</p><blockquote className="whitespace-pre-wrap break-words leading-7">{q.evidence_text}</blockquote></div>)}</div></details> : null}
    <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3">
      <span className="text-xs text-slate-500">{post.content_type === "image_text" ? "图文帖子 · 仅文字正文" : "文字正文"}</span>
      <a className="text-sm font-medium text-blue-700 underline" href={post.url} rel="noreferrer noopener" target="_blank">查看原帖</a>
    </div>
  </article>;
}

export default function ReviewPage() {
  const [company, setCompany] = useState("阿里云");
  const [jobTitle, setJobTitle] = useState("产品经理");
  const [jd, setJd] = useState("");
  const [target, setTarget] = useState<ResearchRequest | null>(null);
  const [retrieval, setRetrieval] = useState<ResearchResponse | null>(null);
  const [analysis, setAnalysis] = useState<QuestionOverview | null>(null);
  const [phase, setPhase] = useState<"idle" | "retrieval" | "analysis">("idle");
  const [error, setError] = useState("");
  const [filter, setFilter] = useState("all");
  const activeRequest = useRef(false);
  const loading = phase !== "idle";

  async function analyze(input: ResearchRequest, posts: InterviewPost[], previous?: QuestionOverview) {
    setPhase("analysis");
    const response = await fetch("/api/research/analyze", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...input, posts, ...(previous ? { previousPostAnalyses: previous.post_analyses, previousClusterGroups: previous.cluster_groups, previousInputId: previous.analysis_input_id } : {}) }) });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "问题整理未完成，可保留本次面经重试。");
    if (!Array.isArray(data.questions) || !Array.isArray(data.sources)) throw new Error("问题结果格式异常，请重试分析。");
    setAnalysis(data as QuestionOverview);
  }

  async function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (activeRequest.current) return;
    const input = { company: company.trim(), jobTitle: jobTitle.trim() };
    if (!input.company || !input.jobTitle) { setError("请填写公司和岗位。"); return; }
    activeRequest.current = true;
    setPhase("retrieval"); setError(""); setRetrieval(null); setAnalysis(null);
    setFilter("all"); setTarget(input);
    try {
      const response = await fetch("/api/research", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(input) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "检索未完成，请稍后再试。");
      if (!Array.isArray(data.posts) || !data.execution) throw new Error("检索结果格式异常。");
      setRetrieval(data as ResearchResponse);
      if (data.posts.length) await analyze(input, data.posts);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "本次请求未完成，请重试。"); }
    finally { activeRequest.current = false; setPhase("idle"); }
  }

  async function retryAnalysis() {
    if (!target || !retrieval || activeRequest.current) return;
    if (analysis?.retry_not_before && Date.parse(analysis.retry_not_before) > Date.now()) {
      setError(`模型服务要求等待，请在 ${new Date(analysis.retry_not_before).toLocaleTimeString()} 后重试。已有结果已保留。`);
      return;
    }
    activeRequest.current = true; setError("");
    try { await analyze(target, retrieval.posts, analysis ?? undefined); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "问题整理失败。"); }
    finally { activeRequest.current = false; setPhase("idle"); }
  }

  const visibleQuestions = analysis?.questions.filter(question => ["A", "B", "C"].includes(question.relevance ?? "")) ?? [];
  const usedPostKeys = new Set(visibleQuestions.flatMap(q => q.variants.map(v => v.post_key)));
  const sourcePosts = retrieval?.posts.filter(post => analysis?.sources.some(s => usedPostKeys.has(s.post_key) && s.source === post.source && s.url === post.url)) ?? [];
  const questions = visibleQuestions.filter(question => filter === "all" || question.category === filter);
  return <main className="min-h-screen bg-slate-50 text-slate-950">
    <header className="border-b border-slate-200 bg-white px-5 py-5 sm:px-8">
      <div className="mx-auto max-w-[1440px]"><p className="text-2xl font-bold tracking-tight text-slate-950">Interview Cases</p><p className="mt-1 text-sm text-slate-500">Real Questions. Better Preparation.</p></div>
    </header>
    <div className="mx-auto grid max-w-[1440px] gap-6 px-4 py-6 sm:px-6 lg:grid-cols-[300px_minmax(0,1fr)] lg:gap-8 lg:px-8">
      <aside className="self-start lg:sticky lg:top-5">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="text-xl font-semibold">问题分类</h2>
          <nav className="mt-4 grid gap-2" aria-label="问题分类">
            <button type="button" onClick={() => setFilter("all")} className={`flex items-start justify-between rounded-lg p-3 text-left transition ${filter === "all" ? "bg-blue-50 text-blue-700" : "text-slate-700 hover:bg-slate-50"}`}><span><span className="block font-semibold">全部问题</span><span className="mt-1 block text-xs text-slate-500">按主题查看全部整理结果</span></span><span className="font-semibold">{visibleQuestions.length}</span></button>
            {NORMALIZED_CATEGORIES.map(category => {
              const count = visibleQuestions.filter(question => question.category === category).length;
              return <button type="button" key={category} onClick={() => setFilter(category)} className={`flex items-start justify-between rounded-lg p-3 text-left transition ${filter === category ? "bg-blue-50 text-blue-700" : "text-slate-700 hover:bg-slate-50"}`}><span><span className="block font-semibold">{NORMALIZED_CATEGORY_LABELS[category]}</span><span className="mt-1 block text-xs leading-5 text-slate-500">{categoryDescriptions[category]}</span></span><span className="font-semibold">{count}</span></button>;
            })}
          </nav>
          <div className="my-6 border-t border-slate-200" />
          <h2 className="text-xl font-semibold">检索入口</h2>
          <form className="mt-4 grid gap-4" onSubmit={search}>
            <label className="grid gap-2"><span className="text-sm font-medium">公司</span><input className="h-11 rounded-lg border border-slate-300 px-3 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 disabled:bg-slate-50" name="company" maxLength={100} disabled={loading} onChange={event => setCompany(event.target.value)} required value={company} /></label>
            <label className="grid gap-2"><span className="text-sm font-medium">岗位</span><input className="h-11 rounded-lg border border-slate-300 px-3 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 disabled:bg-slate-50" name="jobTitle" maxLength={100} disabled={loading} onChange={event => setJobTitle(event.target.value)} required value={jobTitle} /></label>
            <label className="grid gap-2"><span className="text-sm font-medium">JD <span className="font-normal text-slate-500">（可选）</span></span><textarea className="min-h-24 rounded-lg border border-slate-300 px-3 py-2 text-sm leading-6 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 disabled:bg-slate-50" disabled={loading} onChange={event => setJd(event.target.value)} placeholder="粘贴职位描述（可选）" value={jd} /></label>
            <button className="h-11 rounded-lg bg-blue-600 px-5 text-sm font-semibold text-white shadow-sm hover:bg-blue-700 disabled:cursor-wait disabled:bg-slate-400" disabled={loading} type="submit">{loading ? "正在整理…" : "开始检索"}</button>
            {retrieval ? <button type="button" className="h-10 rounded-lg border border-slate-300 bg-white px-5 text-sm font-medium text-slate-700 hover:bg-slate-50" onClick={() => setFilter("all")}>清除筛选</button> : null}
          </form>
        </div>
      </aside>
      <section className="min-w-0 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7">
        <div className="border-b border-slate-200 pb-6">
          <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">面试问题归纳结果</h1>
          <p className="mt-2 text-sm leading-6 text-slate-500">基于真实面经清洗、去重、结构化整理</p>
        </div>
        {loading ? <p role="status" className="mt-6 rounded-lg bg-blue-50 p-4 text-sm text-blue-800">{phase === "retrieval" ? "正在查找面经来源…" : "正在整理有原文依据的面试问题，请稍候…"}</p> : null}
        {error ? <p role="alert" className="mt-6 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800">{error}</p> : null}
        {!loading && retrieval?.posts.length && (!analysis || analysis.status !== "success") ? <button className="mt-6 text-sm font-medium text-blue-700 underline" onClick={retryAnalysis}>使用本次面经重试分析</button> : null}
        {retrieval && analysis ? <>
          <div className="mt-6 flex flex-wrap items-center justify-between gap-3" aria-live="polite"><p className="text-sm font-medium text-slate-700">{target?.company} · {target?.jobTitle}</p><p className="text-xs text-slate-500">{filter === "all" ? "全部主题" : NORMALIZED_CATEGORY_LABELS[filter as keyof typeof NORMALIZED_CATEGORY_LABELS]}</p></div>
          {analysis.status !== "success" ? <p className="mt-4 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">部分分析尚未完成，已完成的问题保留，可使用本次面经重试。</p> : null}
          {retrieval.execution.status !== "success" ? <p className="mt-4 text-sm text-amber-900">部分来源未能获取，本次结果基于已取得的面经。</p> : null}
          <div className="mt-7 grid gap-9">
            {NORMALIZED_CATEGORIES.map(category => {
              const grouped = questions.filter(q => q.category === category).sort((a, b) => (a.relevance ?? "C").localeCompare(b.relevance ?? "C"));
              return grouped.length ? <section key={category} aria-label={NORMALIZED_CATEGORY_LABELS[category]}><div className="flex items-end justify-between gap-3"><div><h2 className="text-xl font-semibold">{NORMALIZED_CATEGORY_LABELS[category]}</h2><p className="mt-1 text-sm text-slate-500">{categoryDescriptions[category]}</p></div><span className="text-sm text-slate-400">{grouped.length} 题</span></div><div className="mt-4 grid gap-4">{grouped.map(question => <QuestionCard key={question.id} index={questions.findIndex(item => item.id === question.id) + 1} question={question} sources={analysis.sources} />)}</div></section> : null;
            })}
          </div>
          {!questions.length ? <p className="mt-8 text-sm leading-7 text-slate-600">{analysis.status !== "success" ? "问题整理尚未完成，已有面经保留，可重试。" : visibleQuestions.length ? "当前主题下没有问题。" : "本次没有足够证据形成问题列表。这不代表该岗位不考这些内容。"}</p> : null}
        </> : !loading ? <p className="mt-8 text-sm text-slate-500">{retrieval?.posts.length ? "问题整理尚未完成，可重试分析。" : "提交公司和岗位后查看有原文出处的真实面试问题。"}</p> : null}
        {sourcePosts.length ? <details className="mt-10 border-t border-slate-200 pt-5"><summary className="w-fit cursor-pointer text-sm font-medium text-slate-600">查看来源材料（次级视图）</summary><div className="mt-5 grid gap-5"><p className="text-sm leading-6 text-slate-600">以下仅展示已保留问题关联的原始材料，供核对出处。</p><p className="text-xs leading-6 text-slate-500">亲历表示作者叙述本人面试，非亲历包括转述、汇总或正文无法确认亲历的来源；不代表身份或经历已独立核实。</p>{sourcePosts.map(post => <PostCard key={`${post.source}:${post.source_post_type || "note"}:${post.source_post_id || post.url}`} post={post} analysis={analysis?.post_analyses.find(a => a.post_key === analysis.sources.find(source => source.source === post.source && source.url === post.url)?.post_key)} />)}</div></details> : null}
      </section>
    </div>
  </main>;
}
