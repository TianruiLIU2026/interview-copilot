# Interview Cases — Codex Working Rules

## Goal

Build the product incrementally while minimizing unnecessary exploration, execution time, token usage, and product drift.

Prefer the smallest correct change that satisfies the requested outcome.

## Product Direction

The product priority is:

1. Interview experience retrieval and interview-question summarization.
2. JD analysis and resume matching.
3. Interview answer / expression preparation.

Do not expand into unrelated job-search features unless explicitly requested.

## Core Product Model

Interview research is **question-centered**, not source-post-centered.

The intended flow is:

`source posts → extract questions → normalize → deduplicate / cluster → categorize → question-centered results → evidence`

Raw Xiaohongshu / Nowcoder posts are evidence, not the primary final result.

The result page should primarily show interview questions and their supporting evidence.

Do not replace approved question-centered results with a simple list of retrieved posts.

## Preserve Approved Behavior

Previously approved product behavior is the baseline.

Do not redesign, remove, simplify, or replace approved UI or product behavior unless the current task explicitly requires it.

Later sprints should extend earlier approved behavior rather than silently replacing it.

## Scope Discipline

Only modify files directly required by the current task.

Unless explicitly requested:

- do not refactor unrelated code;
- do not rename or reorganize unrelated files;
- do not upgrade dependencies;
- do not change unrelated UI;
- do not rewrite working components;
- do not modify crawler behavior when the task is about another layer.

If you find an unrelated issue, report it but do not fix it.

## Investigation Rules

Start with the smallest relevant file set.

Do not inspect the entire repository unless necessary.

Prefer targeted search for relevant files, symbols, routes, APIs, or components.

Once enough information exists to implement the requested change, stop exploring and implement it.

Avoid repeatedly reading the same large files.

## Task Size

Treat one Codex task as one primary outcome whenever possible.

Do not expand a task into adjacent improvements unless they are required to complete the requested outcome.

If the request contains multiple independent outcomes, handle them sequentially and keep each change narrowly scoped.

## Testing

Use the smallest useful verification first.

Preferred order:

1. targeted feature/unit test;
2. targeted API/component verification;
3. affected integration test;
4. full build only when appropriate.

Do not repeatedly run the full test suite after small changes.

Do not fix unrelated existing test failures automatically.

## Retry Rules

Do not enter long retry loops.

If the same command or approach fails twice:

1. stop repeating it;
2. inspect the failure;
3. try one materially different approach.

If the issue still requires major scope expansion, report the blocker instead.

## Network Use

Do not browse the web or use external network access unless the task specifically requires live external information.

For crawler/retrieval tasks, live validation is allowed when necessary.

Do not perform unrelated web research.

## Retrieval Pipeline

Keep these stages conceptually separate:

1. retrieval;
2. extraction;
3. normalization;
4. deduplication / clustering;
5. presentation.

Successful retrieval does not mean the product requirement is complete.

For example, retrieving 5 Xiaohongshu posts and 5 Nowcoder posts does not mean the final UI should display 10 raw posts.

## UI Rules

Preserve the established UI structure unless redesign is explicitly requested.

Do not expose raw backend or crawler output as the primary product experience.

Implementation should adapt to the product design, not redefine it for technical convenience.

## Documentation

Do not update documentation unless:

- behavior or architecture materially changes;
- the sprint specification changes;
- the user explicitly requests it.

Do not rewrite unrelated docs.

## Completion

Before declaring completion, verify only the acceptance criteria relevant to the current task.

Final report should stay concise and include:

- what changed;
- key files affected;
- verification performed;
- blocker or known issue, if any.

Do not provide a long development diary.

## Efficiency Priority

When several valid approaches exist, prefer the one that:

1. changes fewer files;
2. preserves existing behavior;
3. requires fewer tool calls;
4. requires fewer broad tests;
5. is easier to revert;
6. directly satisfies the acceptance criteria.

Do not optimize for hypothetical future requirements.

## Override Rule

Specific instructions in the current task override these defaults only where necessary.

All unrelated rules remain active.
