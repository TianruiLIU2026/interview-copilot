"use client";

import { useState } from "react";
import { getEntryById, reviewQuestions, type ReviewEntry } from "@/app/data/interview-review";

function badgeClass(value: "A" | "B" | "C") {
  if (value === "A") return "border-emerald-200 bg-emerald-50 text-emerald-800";
  if (value === "B") return "border-blue-200 bg-blue-50 text-blue-800";
  return "border-amber-200 bg-amber-50 text-amber-800";
}

function QuestionCard({ question }: { question: (typeof reviewQuestions)[number] }) {
  const entrySources = question.sourceIds.map(getEntryById).filter((entry): entry is ReviewEntry => Boolean(entry));
  const label = question.relevance === "A" ? "A · 强相关" : question.relevance === "B" ? "B · 相关" : "C · 补充参考";

  return <article className="border border-slate-200 bg-white p-5">
    <div className="flex items-start justify-between gap-4"><p className="text-xs font-medium text-slate-500">{question.topic}</p><span className={`shrink-0 rounded-md border px-2 py-1 text-xs font-medium ${badgeClass(question.relevance)}`}>{label}</span></div>
    <h3 className="mt-3 text-lg font-semibold leading-7 text-slate-950">{question.question}</h3>
    <div className="mt-5 border-t border-slate-200 pt-4"><p className="text-xs font-medium text-slate-500">原始出处</p><div className="mt-3 grid gap-3">{entrySources.map((entry) => <div className="border-l-2 border-slate-200 pl-3" key={entry.id}><div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between"><div><p className="text-sm font-medium text-slate-800">{entry.title}</p><div className="mt-1 flex flex-wrap gap-2 text-xs text-slate-500"><span>{entry.platform === "nowcoder" ? "牛客" : "小红书"}</span>{entry.seniority ? <span>{entry.seniority}</span> : null}{entry.stage ? <span>{entry.stage}</span> : null}</div></div><a className="w-fit text-sm font-medium text-blue-700 underline" href={entry.url} rel="noreferrer" target="_blank">查看原帖</a></div><p className="mt-2 text-sm leading-6 text-slate-600">{entry.body}</p></div>)}</div></div>
  </article>;
}

export default function ReviewPage() {
  const [company, setCompany] = useState("阿里云智能");
  const [jobTitle, setJobTitle] = useState("AI 原生产品－公共云业务产品经理");
  const [jd, setJd] = useState("");
  const [hasSearched, setHasSearched] = useState(true);
  const groups = ["A", "B", "C"] as const;
  const labels = { A: ["A · 强相关", "与阿里云及目标产品岗位最接近的已提取问题"], B: ["B · 相关", "集团内相近 AI 产品岗位，或对目标岗位有直接参考价值的问题"], C: ["C · 补充参考", "其他公司相似岗位中的可参考问题"] } as const;
  const strongCount = reviewQuestions.filter((question) => question.relevance === "A").length;

  return <main className="min-h-screen px-4 py-8 sm:px-6"><section className="mx-auto flex max-w-4xl flex-col gap-10">
    <header><p className="text-sm font-medium text-slate-500">Interview Copilot</p><h1 className="mt-2 text-3xl font-semibold text-slate-950">真实面试问题</h1><p className="mt-3 max-w-2xl text-sm leading-6 text-slate-700">针对目标岗位，从公开面经正文中提取问题，并保留每个问题的原始出处。</p></header>
    <form className="grid gap-4 border border-slate-200 bg-white p-5" onSubmit={(event) => { event.preventDefault(); setHasSearched(true); }}><div className="grid gap-4 sm:grid-cols-2"><label className="grid gap-2"><span className="text-sm font-medium text-slate-950">Company</span><input className="h-10 border border-slate-300 px-3 text-sm" onChange={(event) => setCompany(event.target.value)} required value={company} /></label><label className="grid gap-2"><span className="text-sm font-medium text-slate-950">Job Title</span><input className="h-10 border border-slate-300 px-3 text-sm" onChange={(event) => setJobTitle(event.target.value)} required value={jobTitle} /></label></div><label className="grid gap-2"><span className="text-sm font-medium text-slate-950">JD <span className="font-normal text-slate-500">（可选）</span></span><textarea className="min-h-24 border border-slate-300 px-3 py-2 text-sm leading-6" onChange={(event) => setJd(event.target.value)} placeholder="粘贴岗位描述，可用于后续相关性判断" value={jd} /></label><div className="flex justify-end"><button className="h-10 bg-slate-950 px-5 text-sm font-medium text-white hover:bg-slate-800" type="submit">开始检索面经</button></div></form>
    {hasSearched ? <><section className="border-y border-slate-200 py-5"><p className="text-lg font-semibold text-slate-950">共整理出 {reviewQuestions.length} 个与你目标岗位相关的真实面试问题，其中 {strongCount} 个与“{company || "目标岗位"}”高度相关。</p><p className="mt-2 text-sm leading-6 text-slate-600">问题来自牛客、小红书等公开面经；每个问题均可查看原始出处。当前为基于已有本地样本的结果展示，尚未调用新的在线检索。</p></section>{groups.map((group) => { const [title, description] = labels[group]; const questions = reviewQuestions.filter((question) => question.relevance === group); return <section key={group}><h2 className="text-xl font-semibold text-slate-950">{title}</h2><p className="mt-2 text-sm text-slate-600">{description}</p><div className="mt-4 grid gap-4">{questions.map((question) => <QuestionCard key={question.topic} question={question} />)}</div></section>; })}</> : null}
  </section></main>;
}
