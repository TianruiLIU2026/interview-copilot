import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname } from "node:path";

const SEARCH_ENDPOINT = "https://html.duckduckgo.com/html/";
const BING_SEARCH_ENDPOINT = "https://www.bing.com/search";
const FETCH_TIMEOUT_MS = 15_000;
const MAX_PAGE_BYTES = 1_000_000;
const MIN_BODY_CHARS = 280;
const SUPPORTED_SOURCES = new Set(["nowcoder", "maimai", "zhihu", "xiaohongshu"]);

function argument(name) {
  const index = process.argv.indexOf(name);
  return index === -1 ? undefined : process.argv[index + 1];
}

function htmlDecode(value) {
  return value
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/&nbsp;/gi, " ")
    .replace(/&#(?:x)?[0-9a-f]+;/gi, " ");
}

function textFromHtml(value) {
  return htmlDecode(
    value
      .replace(/<script[\s\S]*?<\/script>/gi, " ")
      .replace(/<style[\s\S]*?<\/style>/gi, " ")
      .replace(/<[^>]+>/g, " ")
      .replace(/\s+/g, " ")
      .trim(),
  );
}

function sourceForUrl(url) {
  const hostname = new URL(url).hostname.toLowerCase();
  if (hostname.endsWith("nowcoder.com")) return "nowcoder";
  if (hostname.endsWith("maimai.cn")) return "maimai";
  if (hostname.endsWith("zhihu.com")) return "zhihu";
  if (hostname.endsWith("xiaohongshu.com") || hostname.endsWith("xhslink.com")) return "xiaohongshu";
  return "unsupported";
}

function isPublicUrl(url) {
  try {
    const parsed = new URL(url);
    const hostname = parsed.hostname.toLowerCase();
    return (
      ["https:", "http:"].includes(parsed.protocol) &&
      !["localhost", "127.0.0.1", "0.0.0.0", "::1"].includes(hostname) &&
      !hostname.endsWith(".local")
    );
  } catch {
    return false;
  }
}

function canonicalize(url) {
  const parsed = new URL(url);
  parsed.hash = "";
  for (const key of [...parsed.searchParams.keys()]) {
    if (/^(utm_|source|spm|from)/i.test(key)) parsed.searchParams.delete(key);
  }
  return parsed.toString();
}

function unwrapSearchUrl(url) {
  const parsed = new URL(url, SEARCH_ENDPOINT);
  if (parsed.hostname.endsWith("duckduckgo.com") && parsed.pathname.startsWith("/l/")) {
    const target = parsed.searchParams.get("uddg");
    if (target) return decodeURIComponent(target);
  }
  return parsed.toString();
}

function unwrapBingUrl(url) {
  const parsed = new URL(url);
  if (!parsed.hostname.endsWith("bing.com") || !parsed.pathname.startsWith("/ck/")) return parsed.toString();
  const encoded = parsed.searchParams.get("u");
  if (!encoded?.startsWith("a1")) return parsed.toString();
  try {
    return Buffer.from(encoded.slice(2), "base64").toString("utf8");
  } catch {
    return parsed.toString();
  }
}

function queryPlan(input) {
  const company = input.company;
  const seniority = input.seniority === "social" ? "社招" : "校招";
  const roleTerms = [
    input.jobTitle,
    input.jd.includes("Agent") ? "AI Agent 产品经理" : null,
    input.jd.includes("公共云") ? "公共云 产品经理" : null,
    input.jd.includes("B 端") ? "B端 AI 产品经理" : null,
    "AI 解决方案产品",
  ];
  const terms = [...new Set(roleTerms.filter(Boolean))];
  const perSource = {
    nowcoder: "site:nowcoder.com",
    maimai: "site:maimai.cn",
    zhihu: "site:zhihu.com",
    xiaohongshu: "site:xiaohongshu.com",
  };

  return Object.entries(perSource).flatMap(([source, site]) =>
    terms.slice(0, 3).map((roleTerm) => ({
      source,
      query: `${site} ${company} ${roleTerm} 面经 ${seniority}`,
    })),
  );
}

async function fetchText(url, { accept = "text/html,application/xhtml+xml" } = {}) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const response = await fetch(url, {
      headers: {
        "User-Agent": "InterviewCopilotResearchValidation/0.2 (+public-page-check)",
        Accept: accept,
      },
      redirect: "follow",
      signal: controller.signal,
    });
    const body = (await response.text()).slice(0, MAX_PAGE_BYTES);
    return { response, body };
  } finally {
    clearTimeout(timeout);
  }
}

function parseSearchResults(html) {
  const results = [];
  const blocks = html.split(/<div[^>]+class="result(?:__body)?[^"]*"[^>]*>/i).slice(1);
  for (const block of blocks) {
    const anchor = block.match(/<a[^>]+class="result__a"[^>]+href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/i);
    if (!anchor) continue;
    const snippet = block.match(/<a[^>]+class="result__snippet"[^>]*>([\s\S]*?)<\/a>/i);
    const href = unwrapSearchUrl(htmlDecode(anchor[1]));
    if (!isPublicUrl(href)) continue;
    results.push({
      url: canonicalize(href),
      title: textFromHtml(anchor[2]).slice(0, 180),
      snippet: textFromHtml(snippet?.[1] ?? "").slice(0, 500),
    });
  }
  return results;
}

function parseBingResults(html) {
  const results = [];
  const blocks = html.match(/<li[^>]+class="b_algo"[\s\S]*?<\/li>/gi) ?? [];
  for (const block of blocks) {
    const anchor = block.match(/<h2[^>]*>\s*<a[^>]+href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/i);
    if (!anchor) continue;
    const href = unwrapBingUrl(htmlDecode(anchor[1]));
    if (!isPublicUrl(href)) continue;
    const snippet = block.match(/<p[^>]*>([\s\S]*?)<\/p>/i);
    results.push({
      url: canonicalize(href),
      title: textFromHtml(anchor[2]).slice(0, 180),
      snippet: textFromHtml(snippet?.[1] ?? "").slice(0, 500),
    });
  }
  return results;
}

async function discoverWithSearchProvider(provider, query) {
  const endpoint = provider === "duckduckgo" ? SEARCH_ENDPOINT : BING_SEARCH_ENDPOINT;
  const url = `${endpoint}?${new URLSearchParams({ q: query })}`;
  const { response, body } = await fetchText(url);
  const parsed = response.ok
    ? provider === "duckduckgo"
      ? parseSearchResults(body)
      : parseBingResults(body)
    : [];
  return { provider, httpStatus: response.status, parsed };
}

async function discover(input) {
  if (Array.isArray(input.seedCandidates)) {
    const candidates = input.seedCandidates
      .filter((candidate) => isPublicUrl(candidate.url))
      .map((candidate) => ({
        ...candidate,
        url: canonicalize(candidate.url),
        source: sourceForUrl(candidate.url),
        discoveredAt: candidate.discoveredAt ?? new Date().toISOString(),
        discoveryQueries: candidate.discoveryQueries ?? ["externally supplied discovery result"],
        discoverySnippets: candidate.discoverySnippets ?? [],
      }))
      .filter((candidate) => SUPPORTED_SOURCES.has(candidate.source));
    return {
      candidates,
      searches: [{
        source: "external-seed",
        query: "externally supplied discovery result",
        discoveryProvider: "external-seed",
        httpStatus: null,
        accepted: candidates.length,
        elapsedMs: 0,
      }],
    };
  }

  const candidates = new Map();
  const searches = [];
  for (const task of queryPlan(input)) {
    const startedAt = Date.now();
    try {
      let search = await discoverWithSearchProvider("duckduckgo", task.query);
      if (search.parsed.length === 0 || search.httpStatus === 202) {
        search = await discoverWithSearchProvider("bing", task.query);
      }
      const parsed = search.parsed;
      let accepted = 0;
      for (const result of parsed) {
        const source = sourceForUrl(result.url);
        if (!SUPPORTED_SOURCES.has(source) || source !== task.source) continue;
        const existing = candidates.get(result.url);
        candidates.set(result.url, {
          ...(existing ?? result),
          source,
          discoveredAt: new Date().toISOString(),
          discoveryQueries: [...new Set([...(existing?.discoveryQueries ?? []), task.query])],
          discoverySnippets: [...new Set([...(existing?.discoverySnippets ?? []), result.snippet])].filter(Boolean),
        });
        accepted += 1;
      }
      searches.push({
        ...task,
        discoveryProvider: search.provider,
        httpStatus: search.httpStatus,
        accepted,
        elapsedMs: Date.now() - startedAt,
      });
    } catch (error) {
      searches.push({
        ...task,
        httpStatus: null,
        accepted: 0,
        elapsedMs: Date.now() - startedAt,
        failureReason: error instanceof Error ? error.message : "Unknown discovery error",
      });
    }
  }
  return { candidates: [...candidates.values()], searches };
}

function robotsAllows(content, pathname) {
  let relevant = false;
  let bestMatch = null;
  for (const line of content.split(/\r?\n/)) {
    const [rawKey, ...rest] = line.split(":");
    const key = rawKey?.trim().toLowerCase();
    const value = rest.join(":").trim();
    if (key === "user-agent") relevant = value === "*" || /interviewcopilotresearchvalidation/i.test(value);
    if (!relevant || (key !== "allow" && key !== "disallow")) continue;
    if (!value || !pathname.startsWith(value)) continue;
    if (!bestMatch || value.length > bestMatch.value.length) bestMatch = { key, value };
  }
  return bestMatch?.key !== "disallow";
}

async function robotsDecision(url, cache) {
  const parsed = new URL(url);
  const key = parsed.origin;
  if (cache.has(key)) return cache.get(key);
  const robotsUrl = `${parsed.origin}/robots.txt`;
  try {
    const { response, body } = await fetchText(robotsUrl, { accept: "text/plain,*/*" });
    const decision = response.ok
      ? { status: "checked", allowed: robotsAllows(body, parsed.pathname), robotsUrl }
      : { status: "unavailable", allowed: false, robotsUrl, httpStatus: response.status };
    cache.set(key, decision);
    return decision;
  } catch (error) {
    const decision = {
      status: "unavailable",
      allowed: false,
      robotsUrl,
      failureReason: error instanceof Error ? error.message : "Unknown robots error",
    };
    cache.set(key, decision);
    return decision;
  }
}

function extractTitle(html, fallback) {
  const og = html.match(/<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)/i);
  const title = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  return textFromHtml(og?.[1] ?? title?.[1] ?? fallback).slice(0, 180);
}

function extractBody(html) {
  const main = html.match(/<(?:article|main)[^>]*>([\s\S]*?)<\/(?:article|main)>/i);
  const body = main?.[1] ?? html.match(/<body[^>]*>([\s\S]*?)<\/body>/i)?.[1] ?? "";
  return textFromHtml(body);
}

function extractPublishedDate(html) {
  const text = textFromHtml(html);
  const iso = text.match(/\b(20\d{2})[-/.](\d{1,2})[-/.](\d{1,2})\b/);
  if (iso) {
    const [, year, month, day] = iso;
    return {
      publishDate: `${year}-${month.padStart(2, "0")}-${day.padStart(2, "0")}`,
      publicationDateRaw: iso[0],
    };
  }
  const chinese = text.match(/\b(20\d{2})年(\d{1,2})月(\d{1,2})日/);
  if (chinese) {
    const [, year, month, day] = chinese;
    return {
      publishDate: `${year}-${month.padStart(2, "0")}-${day.padStart(2, "0")}`,
      publicationDateRaw: chinese[0],
    };
  }
  const partial = text.match(/\b(\d{1,2})-(\d{1,2})\s+\d{1,2}:\d{2}/);
  return { publishDate: null, publicationDateRaw: partial?.[0] ?? null };
}

function relevance(candidate, input) {
  const text = `${candidate.title} ${candidate.discoverySnippets.join(" ")}`.toLowerCase();
  const sameCompany = /阿里云|aliyun/.test(text);
  const product = /产品经理|产品岗|产品/.test(text);
  const agentOrEnterprise = /agent|智能体|ai 原生|公共云|b端|企业/.test(text);
  const similarExternal = /agent|智能体|b端|企业.*ai|ai.*产品/.test(text);

  if (sameCompany && product && agentOrEnterprise) {
    return { level: "A", reason: "搜索标题或摘要同时出现目标公司、产品职能与 Agent／企业 AI／公共云信号；仍需正文核验。" };
  }
  if (sameCompany && (product || agentOrEnterprise)) {
    return { level: "B", reason: "搜索标题或摘要显示目标公司与相近产品或 AI 职能，但岗位、团队或社招条件不完整。" };
  }
  if (!sameCompany && similarExternal) {
    return { level: "C", reason: "其他公司但出现企业 AI、Agent 或 AI 产品信号，可作为扩展材料。" };
  }
  return { level: "D", reason: "仅有泛产品或 AI 求职信号，保留供审查，不作为目标岗位证据。" };
}

async function fetchCandidate(candidate, input, robotsCache) {
  const score = relevance(candidate, input);
  if (candidate.source === "xiaohongshu") {
    return {
      ...candidate,
      relevanceScore: score.level,
      relevanceReason: score.reason,
      fetchStatus: "lead_only",
      publishDate: null,
      publicationDateRaw: null,
      fullText: null,
      bodyPreview: null,
      robots: null,
    };
  }

  const robots = await robotsDecision(candidate.url, robotsCache);
  if (!robots.allowed) {
    return {
      ...candidate,
      relevanceScore: score.level,
      relevanceReason: score.reason,
      fetchStatus: "robots_unavailable_or_disallowed",
      publishDate: null,
      publicationDateRaw: null,
      fullText: null,
      bodyPreview: null,
      robots,
    };
  }

  const startedAt = Date.now();
  try {
    const { response, body } = await fetchText(candidate.url);
    const fullText = extractBody(body);
    const date = extractPublishedDate(body);
    if (!response.ok || fullText.length < MIN_BODY_CHARS) {
      return {
        ...candidate,
        relevanceScore: score.level,
        relevanceReason: score.reason,
        fetchStatus: "body_unavailable",
        fetchHttpStatus: response.status,
        fetchElapsedMs: Date.now() - startedAt,
        ...date,
        fullText: null,
        bodyPreview: null,
        robots,
      };
    }
    return {
      ...candidate,
      title: extractTitle(body, candidate.title),
      relevanceScore: score.level,
      relevanceReason: score.reason,
      fetchStatus: "body_evidence",
      fetchHttpStatus: response.status,
      fetchElapsedMs: Date.now() - startedAt,
      ...date,
      fullText,
      bodyPreview: fullText.slice(0, 500),
      bodyFingerprint: createHash("sha256").update(fullText).digest("hex").slice(0, 16),
      robots,
    };
  } catch (error) {
    return {
      ...candidate,
      relevanceScore: score.level,
      relevanceReason: score.reason,
      fetchStatus: "fetch_failed",
      publishDate: null,
      publicationDateRaw: null,
      fullText: null,
      bodyPreview: null,
      fetchFailureReason: error instanceof Error ? error.message : "Unknown fetch error",
      robots,
    };
  }
}

function deduplicate(candidates) {
  const groups = new Map();
  for (const candidate of candidates) {
    if (!candidate.bodyFingerprint) continue;
    groups.set(candidate.bodyFingerprint, [...(groups.get(candidate.bodyFingerprint) ?? []), candidate.url]);
  }
  return candidates.map((candidate) => ({
    ...candidate,
    duplicateStatus: candidate.bodyFingerprint && groups.get(candidate.bodyFingerprint).length > 1
      ? "possible_duplicate"
      : "no_readable_duplicate_detected",
  }));
}

function countBy(items, key) {
  return Object.fromEntries(
    items.reduce((counts, item) => counts.set(item[key], (counts.get(item[key]) ?? 0) + 1), new Map()),
  );
}

function renderReport(result) {
  const cell = (value) => String(value ?? "").replaceAll("|", "\\|").replace(/\s+/g, " ").trim();
  const rows = result.candidates.map((candidate) =>
    `| ${candidate.source} | ${candidate.relevanceScore} | ${candidate.fetchStatus} | [${cell(candidate.title)}](${candidate.url}) | ${candidate.publishDate ?? candidate.publicationDateRaw ?? "未知"} | ${cell(candidate.bodyPreview?.slice(0, 180) ?? "无正文证据")} | ${candidate.duplicateStatus} | ${cell(candidate.relevanceReason)} |`,
  );
  return `# Retrieval Validation Report\n\n运行时间：${result.completedAt}\n\n目标：${result.input.company}｜${result.input.jobTitle}｜${result.input.seniority}｜${result.input.location}\n\n## 指标\n\n| 指标 | 结果 |\n| --- | ---: |\n| 发现候选链接 | ${result.metrics.discoveredCandidates} |\n| 支持来源覆盖 | ${result.metrics.sourceCoverage} |\n| 正文证据 | ${result.metrics.bodyEvidenceCount} |\n| 小红书线索 | ${result.metrics.leadOnlyCount} |\n| 正文成功率（非小红书） | ${result.metrics.bodySuccessRate}% |\n| 去重后正文样本 | ${result.metrics.deduplicatedBodyCount} |\n| 总耗时 | ${result.metrics.elapsedMs} ms |\n\n来源分布：${JSON.stringify(result.metrics.bySource)}\n\n相关性分布：${JSON.stringify(result.metrics.byRelevance)}\n\n## 候选\n\n| 来源 | 相关性 | 获取状态 | 标题与链接 | 发布时间 | 正文预览 | 重复情况 | 相关性理由 |\n| --- | --- | --- | --- | --- | --- | --- | --- |\n${rows.join("\n")}\n\n搜索摘要仅用于候选相关性初筛；只有 body_evidence 含正文，才可进入后续 Summary Pipeline。\n`;
}

const inputPath = argument("--input");
const outputPath = argument("--output");
const reportPath = argument("--report");
if (!inputPath || !outputPath || !reportPath) {
  throw new Error("Usage: node scripts/run-retrieval-validation.mjs --input <input.json> --output <result.json> --report <report.md>");
}

const startedAt = Date.now();
const input = JSON.parse(await readFile(inputPath, "utf8"));
const discovered = await discover(input);
const robotsCache = new Map();
const fetched = [];
for (const candidate of discovered.candidates) fetched.push(await fetchCandidate(candidate, input, robotsCache));
const candidates = deduplicate(fetched);
const bodyEvidence = candidates.filter((candidate) => candidate.fetchStatus === "body_evidence");
const nonLead = candidates.filter((candidate) => candidate.source !== "xiaohongshu");
const result = {
  input,
  startedAt: new Date(startedAt).toISOString(),
  completedAt: new Date().toISOString(),
  searches: discovered.searches,
  candidates,
  metrics: {
    discoveredCandidates: candidates.length,
    sourceCoverage: new Set(candidates.map((candidate) => candidate.source)).size,
    bySource: countBy(candidates, "source"),
    byRelevance: countBy(candidates, "relevanceScore"),
    bodyEvidenceCount: bodyEvidence.length,
    leadOnlyCount: candidates.filter((candidate) => candidate.fetchStatus === "lead_only").length,
    bodySuccessRate: nonLead.length ? Number(((bodyEvidence.length / nonLead.length) * 100).toFixed(1)) : 0,
    deduplicatedBodyCount: new Set(bodyEvidence.map((candidate) => candidate.bodyFingerprint)).size,
    elapsedMs: Date.now() - startedAt,
  },
  limitations: [
    "普通网页搜索只用于发现候选链接；搜索摘要不是正文证据。",
    "小红书在本验证中只保存线索和原始链接，不读取正文。",
    "正文抓取仅在 robots.txt 可用且允许时进行；未获许可或正文不足的候选保留失败状态。",
  ],
};

await mkdir(dirname(outputPath), { recursive: true });
await writeFile(outputPath, `${JSON.stringify(result, null, 2)}\n`, "utf8");
await writeFile(reportPath, renderReport(result), "utf8");
console.log(JSON.stringify(result.metrics));
