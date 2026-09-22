import { NextResponse } from "next/server";
import { mkdir, writeFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { analyzePosts, validatePosts, validatePreviousAnalyses, validatePreviousClusterGroups, compatibleAnalysisInputId } from "../analysis";
import { parseResearchRequest } from "../retrieval";
import { enrichOverview } from "../presentation";
import { structuredCall, type StructuredCall } from "../../llm";

export const runtime = "nodejs";

async function persistLiveSnapshot(input: { company: string; jobTitle: string }, result: Awaited<ReturnType<typeof enrichOverview>>) {
  const runId = `${new Date().toISOString().replace(/[:.]/g, "-")}-${randomUUID()}`;
  const snapshotDir = "work/live-analysis-snapshots";
  const extractedClusters = result.extracted_clusters ?? result.questions;
  const rawIncludedIds = result.questions.flatMap(cluster => cluster.variants.map(question => question.id));
  const rawExcludedIds = (result.excluded_from_primary ?? []).map(item => item.source_question_id);
  const rawExplicitFailedIds = (result.cluster_groups ?? []).filter(group => group.status === "failed").flatMap(group => group.member_ids);
  const includedIds = [...new Set(rawIncludedIds)];
  const excludedIds = [...new Set(rawExcludedIds)];
  const explicitFailedIds = [...new Set(rawExplicitFailedIds)];
  const inputIds = [...new Set([
    ...extractedClusters.flatMap(cluster => cluster.variants.map(question => question.id)),
    ...excludedIds,
    ...explicitFailedIds,
  ])];
  const accountedIds = new Set([...includedIds, ...excludedIds, ...explicitFailedIds]);
  const missingIds = inputIds.filter(id => !accountedIds.has(id));
  const failedIds = [...new Set([...explicitFailedIds, ...missingIds])];
  const allOutputIds = [...rawIncludedIds, ...rawExcludedIds, ...rawExplicitFailedIds, ...missingIds];
  const duplicatedIds = [...new Set(allOutputIds.filter((id, index) => allOutputIds.indexOf(id) !== index))];
  const stage1ProvisionalClusterCount = (result.cluster_groups ?? [])
    .filter(group => group.group_key.startsWith("two-stage-stage1-") || group.group_key.startsWith("two-stage-stage1"))
    .reduce((count, group) => count + (group.clusters?.length ?? 0), 0);
  const snapshot = {
    run_id: runId,
    created_at: new Date().toISOString(),
    target: input,
    quality_approved_question_count: inputIds.length,
    stage1_provisional_cluster_count: stage1ProvisionalClusterCount,
    final_canonical_question_count: result.questions.length,
    included_question_ids: includedIds,
    excluded_from_primary_ids: excludedIds,
    excluded_from_primary_count: excludedIds.length,
    genuinely_failed_ids: failedIds,
    genuinely_failed_count: failedIds.length,
    missing_ids: missingIds,
    duplicated_ids: duplicatedIds,
    analysis_status: result.status,
    final_canonical_result_ids: result.questions.map(question => question.id),
  };
  await mkdir(snapshotDir, { recursive: true });
  await writeFile(`${snapshotDir}/${runId}.json`, `${JSON.stringify(snapshot, null, 2)}\n`, "utf8");
  return snapshot;
}

export async function POST(request: Request) {
  try {
    const body = await request.text();
    if (Buffer.byteLength(body) > 1_000_000) return NextResponse.json({ error: "本次分析输入过大。" }, { status: 413 });
    const raw = JSON.parse(body);
    if (!raw || Object.keys(raw).some(key => !["company", "jobTitle", "posts", "previousPostAnalyses", "previousClusterGroups", "previousInputId"].includes(key))) return NextResponse.json({ error: "仅支持公司、岗位和本次帖子。" }, { status: 400 });
    const input = parseResearchRequest({ company: raw.company, jobTitle: raw.jobTitle });
    const posts = validatePosts(raw.posts);
    if (!input || !posts) return NextResponse.json({ error: "公司、岗位或正文来源格式不正确。" }, { status: 400 });
    if (raw.previousPostAnalyses && !compatibleAnalysisInputId(raw.previousInputId, input, posts)) return NextResponse.json({ error: "已有结果与本次目标或正文不一致，请重新分析。" }, { status: 400 });
    const previous = validatePreviousAnalyses(raw.previousPostAnalyses, posts);
    const previousGroups = validatePreviousClusterGroups(raw.previousClusterGroups);
    if (!previous || !previousGroups) return NextResponse.json({ error: "已有分析结果格式不正确。" }, { status: 400 });
    const started = Date.now();
    const callMetrics = { calls: {} as Record<string, number>, callMs: {} as Record<string, number>, active: 0, maxConcurrency: 0, retries: 0, timeouts: 0 };
    const timedCall: StructuredCall = async (name, schema, prompt, signal) => {
      const callStarted = Date.now();
      callMetrics.calls[name] = (callMetrics.calls[name] ?? 0) + 1;
      callMetrics.active += 1;
      callMetrics.maxConcurrency = Math.max(callMetrics.maxConcurrency, callMetrics.active);
      try {
        return await structuredCall(name, schema, prompt, signal, { onAttempt: (_name, attempt) => { if (attempt) callMetrics.retries += 1; } });
      } catch (error) {
        if ((error as { code?: string }).code === "timeout") callMetrics.timeouts += 1;
        throw error;
      } finally {
        callMetrics.active -= 1;
        callMetrics.callMs[name] = (callMetrics.callMs[name] ?? 0) + Date.now() - callStarted;
      }
    };
    const analysis = await analyzePosts(input, posts, request.signal, timedCall, previous, previousGroups);
    const result = await enrichOverview(input, posts, analysis, request.signal, timedCall);
    result.performance = { ...(result.performance ?? { stages: {}, maas_calls: {}, maas_call_ms: {}, maas_max_concurrency: 0, cache_hits: {}, cache_misses: {}, retries: 0, timeouts: 0 }),
      total_ms: Date.now() - started, maas_calls: callMetrics.calls, maas_call_ms: callMetrics.callMs, maas_max_concurrency: callMetrics.maxConcurrency, retries: callMetrics.retries, timeouts: callMetrics.timeouts };
    await persistLiveSnapshot(input, result);
    return NextResponse.json(result, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ error: "分析请求未完成，请重试。" }, { status: 400 });
  }
}
