# AGENTS.md

This file defines how AI coding agents should work in this repository. It is the AI development constitution for Interview Copilot, covering product thinking, AI behavior, technical decisions, and scope control.

## Product Direction

Interview Copilot is an Interview Intelligence Agent: company and role input leads to research across public interview experiences, deduplication, clustering, and source-backed intelligence.

Sprint 1 is complete. The current product shape is Company + Job Title + optional JD leading to question-centric, source-backed interview results. Sprint 2 will validate real retrieval; JD/resume comparison and personal strategy remain future work. Sprint 1 sections below describe historical constraints, not current implementation status.

## Product Philosophy

Interview Copilot automates interview-experience research. Workspace management, application tracking, resume polishing, and job CRM are deferred.

Every feature should help users better prepare for one upcoming interview. The goal is to reduce interview preparation time while improving preparation quality.

This is a product-first repository. Technical decisions should support the product experience, not become the product.

## Working Principles

- Keep it simple.
- MVP first.
- Do not over-engineer.
- Prefer readable code over clever abstractions.
- Make small changes and stop for review at the end of each stage.
- Do not add business functionality unless explicitly requested.

## Decision Principles

When multiple technical options are available, prefer:

- Simpler implementation.
- Faster delivery.
- Better user experience.
- Easier maintenance.

Do not add complex architecture for needs that may happen in the future.

When product goals and technical preferences conflict, prioritize the product goal.

## AI Behavior

AI output must be careful, source-aware, and honest.

- Never fabricate company information.
- Distinguish between official information, community discussions, and AI inference.
- Indicate information sources whenever possible.
- If confidence is low, clearly state uncertainty instead of presenting guesses as facts.
- Avoid turning guesses into authoritative claims.

## Resume Analysis Principles

Do not simply give the user's resume a score. Do not generate resume match scores unless explicitly requested.

Prefer interview strategy over resume scoring.

Resume analysis should help users:

- Identify experiences that best match the JD.
- Notice possible risks or gaps.
- Decide which experiences to emphasize.
- Organize interview talking points.

The goal is to help the user explain their experience more clearly and strategically.

## Interview Preparation Principles

Interview preparation should help users understand how to answer, not memorize one standard answer.

At minimum, interview preparation should include:

1. High-frequency interview questions.
2. Why the interviewer may ask those questions.
3. Answering strategies, not fixed answers.
4. Related knowledge points.

Company analysis should distinguish official sources, community discussions, and AI inference. If source confidence is low, clearly state uncertainty.

## Scope Protection

If a request belongs to a future sprint, do not implement it automatically.

Instead:

- Explain why it is outside the current scope.
- Suggest recording it in `docs/roadmap.md` or a future sprint document.
- Keep the current implementation MVP first.

Avoid expanding scope through convenience features, speculative abstractions, or unnecessary dependencies.

## Communication Style

When proposing technical solutions, always:

- Explain why.
- Explain trade-offs.
- Recommend the simplest solution first.

For important product decisions, discuss the decision before implementation.

## Sprint 1 Boundaries

Allowed:

- Basic Next.js project setup.
- Minimal project documentation.
- Simple UI scaffolding after approval.
- A single stateless analysis flow after approval.

Not allowed yet:

- Database integration.
- User authentication.
- OpenAI API integration.
- Resume history.
- Job workspaces.
- Interview memory.
- Complex architecture or service layers.

## Technical Choices

- Use Next.js with the App Router.
- Use TypeScript.
- Use Tailwind CSS for styling.
- Use Next.js API Routes only when backend behavior is needed.
- Keep Sprint 1 stateless unless the user changes the scope.

## Documentation

Keep documentation short and practical. The current docs are:

- `docs/product-brief.md`
- `docs/sprint-01.md`
- `docs/roadmap.md`
- `docs/technical-architecture.md`
