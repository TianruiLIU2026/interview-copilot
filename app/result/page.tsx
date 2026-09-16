"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  isAnalysisResult,
  type AnalysisResult,
  type ConfidenceLevel,
  type InterviewerType,
  type PriorityLevel,
} from "@/app/types/analysis";

const STORAGE_KEY = "interview-copilot-analysis";

function levelClass(level: ConfidenceLevel | PriorityLevel) {
  if (level === "high") {
    return "border-emerald-200 bg-emerald-50 text-emerald-700";
  }

  if (level === "medium") {
    return "border-amber-200 bg-amber-50 text-amber-700";
  }

  return "border-slate-200 bg-slate-100 text-slate-600";
}

function interviewerLabel(type: InterviewerType) {
  const labels: Record<InterviewerType, string> = {
    HR: "HR",
    business: "Business",
    technical: "Technical",
    management: "Management",
  };

  return labels[type];
}

function TextList({ items }: { items: string[] }) {
  return (
    <ul className="mt-3 grid gap-2 text-sm leading-6 text-slate-700">
      {items.map((item, index) => (
        <li className="flex gap-2" key={`${item}-${index}`}>
          <span aria-hidden="true" className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-slate-400" />
          <span>{item}</span>
        </li>
      ))}
    </ul>
  );
}

function DetailList({ label, items }: { label: string; items: string[] }) {
  if (items.length === 0) {
    return null;
  }

  return (
    <div>
      <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-500">{label}</h4>
      <TextList items={items} />
    </div>
  );
}

export default function ResultPage() {
  const [result, setResult] = useState<AnalysisResult | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    const storedResult = sessionStorage.getItem(STORAGE_KEY);

    if (!storedResult) {
      setError("No analysis result found. Please run a new analysis from the homepage.");
      return;
    }

    try {
      const parsed = JSON.parse(storedResult) as unknown;

      if (!isAnalysisResult(parsed)) {
        setError("The analysis format has been updated. Please run the analysis again.");
        return;
      }

      setResult(parsed);
    } catch {
      setError("The saved analysis result could not be loaded. Please run a new analysis.");
    }
  }, []);

  return (
    <main className="min-h-screen px-6 py-10">
      <section className="mx-auto flex w-full max-w-5xl flex-col gap-8">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <p className="text-sm font-medium uppercase tracking-wide text-slate-500">AI Result</p>
            <h1 className="mt-3 text-4xl font-semibold tracking-normal text-slate-950">
              Interview Preparation Report
            </h1>
            <p className="mt-4 max-w-3xl text-lg leading-8 text-slate-700">
              Analysis generated from your uploaded Resume and Job Description.
            </p>
          </div>
          <Link
            className="inline-flex h-10 items-center justify-center rounded-md border border-slate-300 bg-white px-4 text-sm font-medium text-slate-700 transition hover:border-slate-400 hover:text-slate-950"
            href="/"
          >
            Back
          </Link>
        </div>

        {error ? (
          <section className="rounded-lg border border-red-200 bg-red-50 p-5 text-sm leading-6 text-red-700">
            {error}
          </section>
        ) : null}

        {!result && !error ? (
          <section className="rounded-lg border border-slate-200 bg-white p-5 text-sm leading-6 text-slate-700 shadow-sm">
            Loading analysis result...
          </section>
        ) : null}

        {result ? (
          <>
            <section className="rounded-lg border border-slate-200 bg-white p-5 shadow-sm">
              <h2 className="text-xl font-semibold tracking-normal text-slate-950">Company Intelligence</h2>
              <p className="mt-3 leading-7 text-slate-700">{result.companyIntelligence.summary}</p>

              <div className="mt-5 border-t border-slate-200 pt-5">
                <h3 className="text-sm font-semibold text-slate-950">Role Context</h3>
                <p className="mt-2 text-sm leading-6 text-slate-700">
                  {result.companyIntelligence.roleContext}
                </p>
              </div>

              <div className="mt-5 grid gap-4">
                {result.companyIntelligence.signals.map((signal, index) => (
                  <article className="border-t border-slate-200 pt-4 first:border-t-0 first:pt-0" key={`${signal.insight}-${index}`}>
                    <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                      <h3 className="text-sm font-semibold text-slate-950">{signal.insight}</h3>
                      <span
                        className={`w-fit rounded-md border px-2 py-1 text-xs font-medium uppercase ${levelClass(signal.confidence)}`}
                      >
                        {signal.confidence} confidence
                      </span>
                    </div>
                    <p className="mt-2 text-sm leading-6 text-slate-700">
                      <span className="font-medium text-slate-950">Basis: </span>
                      {signal.basis}
                    </p>
                  </article>
                ))}
              </div>

              {result.companyIntelligence.uncertainties.length > 0 ? (
                <div className="mt-5 rounded-md border border-amber-200 bg-amber-50 p-4">
                  <h3 className="text-sm font-semibold text-amber-900">Information to Verify</h3>
                  <TextList items={result.companyIntelligence.uncertainties} />
                </div>
              ) : null}
            </section>

            <section className="rounded-lg border border-slate-200 bg-white p-5 shadow-sm">
              <h2 className="text-xl font-semibold tracking-normal text-slate-950">
                Role Analysis &amp; Candidate Positioning
              </h2>
              <div className="mt-5">
                <h3 className="text-sm font-semibold text-slate-950">Role Focus</h3>
                <p className="mt-2 text-sm leading-6 text-slate-700">{result.roleAnalysis.roleFocus}</p>
              </div>

              <div className="mt-5 grid gap-5 border-t border-slate-200 pt-5 md:grid-cols-3">
                <div>
                  <h3 className="text-sm font-semibold text-slate-950">Success Criteria</h3>
                  <TextList items={result.roleAnalysis.successCriteria} />
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-slate-950">Core Responsibilities</h3>
                  <TextList items={result.roleAnalysis.coreResponsibilities} />
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-slate-950">Capability Requirements</h3>
                  <TextList items={result.roleAnalysis.capabilityRequirements} />
                </div>
              </div>

              <div className="mt-6 border-t border-slate-200 pt-5">
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Candidate Positioning</p>
                <h3 className="mt-2 text-lg font-semibold text-slate-950">
                  {result.roleAnalysis.candidatePositioning.statement}
                </h3>
                <p className="mt-3 text-sm leading-6 text-slate-700">
                  {result.roleAnalysis.candidatePositioning.careerNarrative}
                </p>
              </div>

              <div className="mt-6">
                <h3 className="text-sm font-semibold text-slate-950">Three Key Messages</h3>
                <div className="mt-3 grid gap-4">
                  {result.roleAnalysis.candidatePositioning.keyMessages.map((item, index) => (
                    <article className="rounded-md border border-slate-200 bg-slate-50 p-4" key={`${item.title}-${index}`}>
                      <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                        <div>
                          <p className="text-xs font-medium text-slate-500">KM {index + 1}</p>
                          <h4 className="mt-1 font-semibold text-slate-950">{item.title}</h4>
                        </div>
                        <span className={`w-fit rounded-md border px-2 py-1 text-xs font-medium uppercase ${levelClass(item.proofStrength)}`}>
                          {item.proofStrength} proof
                        </span>
                      </div>
                      <p className="mt-3 text-sm leading-6 text-slate-700">{item.message}</p>
                      <p className="mt-3 text-sm leading-6 text-slate-700">
                        <span className="font-medium text-slate-950">Target requirement: </span>
                        {item.targetRequirement}
                      </p>
                      <DetailList label="Resume evidence" items={item.evidence} />
                    </article>
                  ))}
                </div>
              </div>

              <div className="mt-6">
                <h3 className="text-sm font-semibold text-slate-950">Potential Concerns</h3>
                <div className="mt-3 grid gap-4 md:grid-cols-2">
                  {result.roleAnalysis.candidatePositioning.concerns.map((item, index) => (
                    <article className="rounded-md border border-slate-200 p-4" key={`${item.concern}-${index}`}>
                      <h4 className="font-semibold text-slate-950">{item.concern}</h4>
                      <p className="mt-3 text-sm leading-6 text-slate-700">
                        <span className="font-medium text-slate-950">Why it matters: </span>
                        {item.whyItMatters}
                      </p>
                      <p className="mt-3 text-sm leading-6 text-slate-700">
                        <span className="font-medium text-slate-950">Response: </span>
                        {item.responseStrategy}
                      </p>
                      <DetailList label="Evidence needed" items={item.evidenceNeeded} />
                    </article>
                  ))}
                </div>
              </div>
            </section>

            <section className="rounded-lg border border-slate-200 bg-white p-5 shadow-sm">
              <h2 className="text-xl font-semibold tracking-normal text-slate-950">Interview Strategy</h2>

              <div className="mt-5 grid gap-4 md:grid-cols-2">
                {result.interviewStrategy.interviewerPerspectives.map((perspective) => (
                  <article className="rounded-md border border-slate-200 bg-slate-50 p-4" key={perspective.type}>
                    <h3 className="font-semibold text-slate-950">
                      {interviewerLabel(perspective.type)} Interviewer
                    </h3>
                    <div className="mt-4 grid gap-4">
                      <DetailList label="What they validate" items={perspective.validates} />
                      <DetailList label="Emphasize" items={perspective.emphasize} />
                      <DetailList label="Avoid" items={perspective.avoid} />
                    </div>
                  </article>
                ))}
              </div>

              <div className="mt-6 border-t border-slate-200 pt-5">
                <h3 className="text-sm font-semibold text-slate-950">Project Story Bank</h3>
                <div className="mt-3 grid gap-5">
                  {result.interviewStrategy.projectStories.map((story, index) => (
                    <article className="rounded-md border border-slate-200 p-4" key={`${story.project}-${index}`}>
                      <h4 className="text-base font-semibold text-slate-950">{story.project}</h4>
                      <p className="mt-2 text-sm leading-6 text-slate-700">
                        <span className="font-medium text-slate-950">Supports: </span>
                        {story.targetKeyMessages.join(", ")}
                      </p>
                      <div className="mt-4 grid gap-4 md:grid-cols-2">
                        <div>
                          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Context</p>
                          <p className="mt-2 text-sm leading-6 text-slate-700">{story.storyOutline.context}</p>
                        </div>
                        <div>
                          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Challenge</p>
                          <p className="mt-2 text-sm leading-6 text-slate-700">{story.storyOutline.challenge}</p>
                        </div>
                        <div>
                          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Action</p>
                          <p className="mt-2 text-sm leading-6 text-slate-700">{story.storyOutline.action}</p>
                        </div>
                        <div>
                          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Result</p>
                          <p className="mt-2 text-sm leading-6 text-slate-700">{story.storyOutline.result}</p>
                        </div>
                      </div>
                      <div className="mt-4 rounded-md border border-emerald-200 bg-emerald-50 p-4">
                        <p className="text-xs font-semibold uppercase tracking-wide text-emerald-700">Role Transfer</p>
                        <p className="mt-2 text-sm leading-6 text-emerald-900">{story.transferStatement}</p>
                      </div>
                      <div className="mt-4 grid gap-4 md:grid-cols-2">
                        <DetailList label="Likely follow-ups" items={story.likelyFollowUps} />
                        <DetailList label="Facts to verify" items={story.factsToVerify} />
                      </div>
                    </article>
                  ))}
                </div>
              </div>

              <div className="mt-6 grid gap-6 border-t border-slate-200 pt-5 md:grid-cols-2">
                <div>
                  <h3 className="text-sm font-semibold text-slate-950">Answer Principles</h3>
                  <TextList items={result.interviewStrategy.answerPrinciples} />
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-slate-950">Reverse Questions</h3>
                  <div className="mt-3 grid gap-4">
                    {result.interviewStrategy.reverseQuestions.map((item, index) => (
                      <article className="border-t border-slate-200 pt-4 first:border-t-0 first:pt-0" key={`${item.question}-${index}`}>
                        <h4 className="text-sm font-semibold text-slate-950">{item.question}</h4>
                        <p className="mt-2 text-sm leading-6 text-slate-700">
                          <span className="font-medium text-slate-950">Purpose: </span>
                          {item.purpose}
                        </p>
                        <p className="mt-2 text-sm leading-6 text-slate-700">
                          <span className="font-medium text-slate-950">Follow-up opportunity: </span>
                          {item.followUpOpportunity}
                        </p>
                      </article>
                    ))}
                  </div>
                </div>
              </div>
            </section>

            <section className="rounded-lg border border-slate-200 bg-white p-5 shadow-sm">
              <h2 className="text-xl font-semibold tracking-normal text-slate-950">
                Interview Questions &amp; Preparation
              </h2>
              <div className="mt-5 grid gap-5">
                {result.interviewPreparation.questions.map((item, index) => (
                  <article className="rounded-md border border-slate-200 bg-slate-50 p-4" key={`${item.question}-${index}`}>
                    <div className="flex flex-wrap gap-2">
                      <span className={`rounded-md border px-2 py-1 text-xs font-medium uppercase ${levelClass(item.priority)}`}>
                        {item.priority} priority
                      </span>
                      <span className="rounded-md border border-slate-200 bg-white px-2 py-1 text-xs font-medium text-slate-600">
                        {interviewerLabel(item.interviewerType)}
                      </span>
                      <span className="rounded-md border border-slate-200 bg-white px-2 py-1 text-xs font-medium text-slate-600">
                        {item.category}
                      </span>
                    </div>
                    <h3 className="mt-3 text-base font-semibold text-slate-950">{item.question}</h3>
                    <div className="mt-4 grid gap-3 text-sm leading-6 text-slate-700">
                      <p>
                        <span className="font-medium text-slate-950">What they are testing: </span>
                        {item.intent}
                      </p>
                      <p>
                        <span className="font-medium text-slate-950">Answer approach: </span>
                        {item.answerApproach}
                      </p>
                      <div className="grid gap-4 md:grid-cols-3">
                        <DetailList label="Evidence" items={item.evidence} />
                        <DetailList label="Follow-ups" items={item.followUps} />
                        <DetailList label="Knowledge" items={item.knowledge} />
                      </div>
                      <p className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-amber-900">
                        <span className="font-medium">Caution: </span>
                        {item.caution}
                      </p>
                    </div>
                  </article>
                ))}
              </div>

              <div className="mt-6 border-t border-slate-200 pt-5">
                <h3 className="text-sm font-semibold text-slate-950">Knowledge Preparation</h3>
                <div className="mt-3 grid gap-4 md:grid-cols-2">
                  {result.interviewPreparation.knowledge.map((item, index) => (
                    <article className="rounded-md border border-slate-200 p-4" key={`${item.topic}-${index}`}>
                      <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                        <h4 className="font-semibold text-slate-950">{item.topic}</h4>
                        <span className={`w-fit rounded-md border px-2 py-1 text-xs font-medium uppercase ${levelClass(item.priority)}`}>
                          {item.priority}
                        </span>
                      </div>
                      <p className="mt-3 text-sm leading-6 text-slate-700">{item.whyRelevant}</p>
                      <div className="mt-4 grid gap-4">
                        <DetailList label="Key points" items={item.keyPoints} />
                        <DetailList label="Facts to verify" items={item.factsToVerify} />
                      </div>
                    </article>
                  ))}
                </div>
              </div>
            </section>
          </>
        ) : null}
      </section>
    </main>
  );
}
