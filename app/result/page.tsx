import Link from "next/link";

const companySignals = [
  {
    label: "Official website",
    text: "The company presents itself as a product-led technology business with a focus on practical user value and measurable outcomes.",
  },
  {
    label: "Third-party report",
    text: "Public market commentary suggests the company is investing in AI-enabled workflows and operational efficiency.",
  },
  {
    label: "Xiaohongshu post",
    text: "Candidate discussion mentions fast-moving teams and frequent product iteration. Treat this as a community signal, not verified fact.",
  },
  {
    label: "Weibo discussion",
    text: "Some posts discuss workload and work-life balance concerns. This should be verified through interview questions and additional sources.",
  },
  {
    label: "Candidate forum",
    text: "Mock candidate reviews mention structured interviews, product case questions, and emphasis on cross-functional communication.",
  },
];

const knowledgeAreas = [
  "LLM basics",
  "AI Agent",
  "RAG",
  "Prompt Engineering",
  "Product Metrics",
  "User Research",
  "Data Analysis",
];

const strategyItems = [
  "Emphasize past work where you turned ambiguous user problems into a clear product plan.",
  "Prepare one project story that shows collaboration with engineering and trade-off decisions.",
  "Expect interviewers to question depth of AI product experience if the resume only mentions high-level AI concepts.",
  "Position yourself as a product builder who can connect user needs, technical constraints, and measurable outcomes.",
  "Use talking points around MVP scope, iteration speed, user feedback, and product metrics.",
];

const questions = [
  {
    question: "How would you design an AI interview preparation product for job candidates?",
    source: "Mock interview experience post",
    why: "The interviewer may want to evaluate product sense, user understanding, and AI workflow thinking.",
    strategy: "Start with the user scenario, define the core job-to-be-done, then explain MVP scope and success metrics.",
    points: ["Target user", "Core workflow", "MVP boundary", "Quality and trust", "Success metric"],
    knowledge: ["User Research", "Product Metrics", "Prompt Engineering"],
  },
  {
    question: "How do you decide whether a feature should be in Sprint 1 or a later sprint?",
    source: "Candidate forum",
    why: "The interviewer may be testing prioritization and whether you can avoid over-building.",
    strategy: "Explain the product goal first, then separate must-have validation from future optimization.",
    points: ["MVP first", "Risk reduction", "Delivery speed", "User value", "Trade-offs"],
    knowledge: ["Product Metrics", "User Research", "Data Analysis"],
  },
  {
    question: "What are the risks of using AI-generated company analysis?",
    source: "Mock interview experience post",
    why: "The interviewer may want to see whether you understand AI reliability, sources, and user trust.",
    strategy: "Discuss source separation, confidence display, and avoiding unsupported claims.",
    points: ["Official sources", "Community signals", "AI inference", "Uncertainty", "User trust"],
    knowledge: ["RAG", "Prompt Engineering", "Data Analysis"],
  },
];

export default function ResultPage() {
  return (
    <main className="min-h-screen px-6 py-10">
      <section className="mx-auto flex w-full max-w-5xl flex-col gap-8">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <p className="text-sm font-medium uppercase tracking-wide text-slate-500">Mock Result</p>
            <h1 className="mt-3 text-4xl font-semibold tracking-normal text-slate-950">
              Interview Preparation Report
            </h1>
            <p className="mt-4 max-w-3xl text-lg leading-8 text-slate-700">
              Demo content for the Sprint 1 UI prototype. No AI model, database, web search, OCR, or file storage is connected.
            </p>
          </div>
          <Link
            className="inline-flex h-10 items-center justify-center rounded-md border border-slate-300 bg-white px-4 text-sm font-medium text-slate-700 transition hover:border-slate-400 hover:text-slate-950"
            href="/"
          >
            Back
          </Link>
        </div>

        <section className="rounded-lg border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="text-xl font-semibold tracking-normal text-slate-950">Company Intelligence</h2>
          <p className="mt-3 leading-7 text-slate-700">
            Future analysis should separate official information, third-party reports, community discussions, and AI inference.
          </p>
          <div className="mt-5 grid gap-3">
            {companySignals.map((signal) => (
              <div className="rounded-md border border-slate-200 bg-slate-50 p-4" key={signal.label}>
                <p className="text-sm font-medium text-slate-950">{signal.label}</p>
                <p className="mt-2 text-sm leading-6 text-slate-700">{signal.text}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="rounded-lg border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="text-xl font-semibold tracking-normal text-slate-950">
            Role Analysis & Knowledge Map
          </h2>
          <div className="mt-4 grid gap-4 md:grid-cols-2">
            <div>
              <h3 className="text-sm font-semibold text-slate-950">JD Summary</h3>
              <p className="mt-2 text-sm leading-6 text-slate-700">
                The role focuses on AI product execution, user problem definition, cross-functional delivery, and measurable product outcomes.
              </p>
            </div>
            <div>
              <h3 className="text-sm font-semibold text-slate-950">Core Responsibilities</h3>
              <p className="mt-2 text-sm leading-6 text-slate-700">
                Define product requirements, coordinate with engineering, analyze user feedback, and iterate AI workflows.
              </p>
            </div>
            <div>
              <h3 className="text-sm font-semibold text-slate-950">Capability Requirements</h3>
              <p className="mt-2 text-sm leading-6 text-slate-700">
                Product judgment, AI literacy, data-informed decision making, user research, and clear communication.
              </p>
            </div>
            <div>
              <h3 className="text-sm font-semibold text-slate-950">Industry Comparison</h3>
              <p className="mt-2 text-sm leading-6 text-slate-700">
                Compared with similar AI product roles, this position appears to place more weight on MVP delivery and applied AI workflows.
              </p>
            </div>
          </div>
          <div className="mt-5">
            <h3 className="text-sm font-semibold text-slate-950">Knowledge Domains to Review</h3>
            <div className="mt-3 flex flex-wrap gap-2">
              {knowledgeAreas.map((area) => (
                <span className="rounded-md border border-slate-200 bg-slate-50 px-3 py-1 text-sm text-slate-700" key={area}>
                  {area}
                </span>
              ))}
            </div>
          </div>
        </section>

        <section className="rounded-lg border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="text-xl font-semibold tracking-normal text-slate-950">Interview Strategy</h2>
          <p className="mt-3 leading-7 text-slate-700">
            This section does not score the resume. It helps the candidate decide how to position experience and tell the right stories.
          </p>
          <ul className="mt-4 grid gap-3">
            {strategyItems.map((item) => (
              <li className="rounded-md border border-slate-200 bg-slate-50 p-4 text-sm leading-6 text-slate-700" key={item}>
                {item}
              </li>
            ))}
          </ul>
        </section>

        <section className="rounded-lg border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="text-xl font-semibold tracking-normal text-slate-950">
            Interview Questions & Preparation
          </h2>
          <p className="mt-3 leading-7 text-slate-700">
            The goal is not to generate one perfect answer. The goal is to help users understand how to answer strategically.
          </p>
          <div className="mt-5 grid gap-4">
            {questions.map((item) => (
              <article className="rounded-md border border-slate-200 bg-slate-50 p-4" key={item.question}>
                <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                  <h3 className="text-base font-semibold text-slate-950">{item.question}</h3>
                  <span className="shrink-0 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-600">
                    {item.source}
                  </span>
                </div>
                <div className="mt-4 grid gap-3 text-sm leading-6 text-slate-700">
                  <p>
                    <span className="font-medium text-slate-950">Why ask: </span>
                    {item.why}
                  </p>
                  <p>
                    <span className="font-medium text-slate-950">Strategy: </span>
                    {item.strategy}
                  </p>
                  <p>
                    <span className="font-medium text-slate-950">Key points: </span>
                    {item.points.join(", ")}
                  </p>
                  <p>
                    <span className="font-medium text-slate-950">Review: </span>
                    {item.knowledge.join(", ")}
                  </p>
                </div>
              </article>
            ))}
          </div>
        </section>
      </section>
    </main>
  );
}
