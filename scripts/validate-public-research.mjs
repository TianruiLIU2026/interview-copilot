import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname } from "node:path";

const MAX_BYTES = 1_000_000;
const BODY_MIN_CHARS = 280;
const FETCH_TIMEOUT_MS = 15_000;

function readArgument(name) {
  const index = process.argv.indexOf(name);
  return index === -1 ? undefined : process.argv[index + 1];
}

function stripHtml(value) {
  return value
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&#(?:x)?[0-9a-f]+;/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function findTitle(html, fallback) {
  const ogTitle = html.match(/<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)/i);
  const title = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  return stripHtml(ogTitle?.[1] ?? title?.[1] ?? fallback).slice(0, 180);
}

function extractReadableText(html) {
  const main = html.match(/<(?:article|main)[^>]*>([\s\S]*?)<\/(?:article|main)>/i);
  const body = main?.[1] ?? html.match(/<body[^>]*>([\s\S]*?)<\/body>/i)?.[1] ?? "";
  return stripHtml(body);
}

function isPublicHttpUrl(url) {
  const parsed = new URL(url);
  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return false;
  const hostname = parsed.hostname.toLowerCase();
  return ![
    "localhost",
    "127.0.0.1",
    "::1",
    "0.0.0.0",
  ].includes(hostname) && !hostname.endsWith(".local");
}

async function fetchCandidate(candidate) {
  const startedAt = Date.now();
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

  try {
    if (!isPublicHttpUrl(candidate.url)) {
      throw new Error("Rejected non-public URL");
    }

    const response = await fetch(candidate.url, {
      headers: {
        "User-Agent": "InterviewCopilotResearchValidation/0.1 (+public-page-check)",
        Accept: "text/html,application/xhtml+xml",
      },
      redirect: "follow",
      signal: controller.signal,
    });
    const contentType = response.headers.get("content-type") ?? "";
    const raw = await response.text();
    const clipped = raw.slice(0, MAX_BYTES);
    const readableText = extractReadableText(clipped);
    const hasReadableBody = response.ok && readableText.length >= BODY_MIN_CHARS;

    return {
      ...candidate,
      finalUrl: response.url,
      httpStatus: response.status,
      contentType,
      fetchedAt: new Date().toISOString(),
      elapsedMs: Date.now() - startedAt,
      title: findTitle(clipped, candidate.discoveredTitle),
      bodyStatus: hasReadableBody ? "readable" : "shell-or-insufficient-body",
      bodyPreview: hasReadableBody ? readableText.slice(0, 500) : "",
      bodyChars: readableText.length,
      bodyFingerprint: hasReadableBody
        ? createHash("sha256").update(readableText).digest("hex").slice(0, 16)
        : null,
      failureReason: hasReadableBody
        ? null
        : "Public response did not contain enough readable article text; it is not counted as a usable interview record.",
    };
  } catch (error) {
    return {
      ...candidate,
      finalUrl: null,
      httpStatus: null,
      contentType: null,
      fetchedAt: new Date().toISOString(),
      elapsedMs: Date.now() - startedAt,
      title: candidate.discoveredTitle,
      bodyStatus: "fetch-failed",
      bodyPreview: "",
      bodyChars: 0,
      bodyFingerprint: null,
      failureReason: error instanceof Error ? error.message : "Unknown fetch error",
    };
  } finally {
    clearTimeout(timeout);
  }
}

function addDuplicateGroups(records) {
  const groups = new Map();
  for (const record of records) {
    if (!record.bodyFingerprint) continue;
    const existing = groups.get(record.bodyFingerprint) ?? [];
    existing.push(record.candidateId);
    groups.set(record.bodyFingerprint, existing);
  }

  return records.map((record) => {
    const matches = record.bodyFingerprint ? groups.get(record.bodyFingerprint) ?? [] : [];
    return {
      ...record,
      duplicateStatus:
        matches.length > 1 ? `possible-duplicate-with:${matches.filter((id) => id !== record.candidateId).join(",")}` : "no-readable-duplicate-detected",
    };
  });
}

const input = readArgument("--input");
const output = readArgument("--output");

if (!input || !output) {
  throw new Error("Usage: node scripts/validate-public-research.mjs --input <candidates.json> --output <result.json>");
}

const startedAt = Date.now();
const payload = JSON.parse(await readFile(input, "utf8"));
const records = [];

for (const candidate of payload.candidates) {
  records.push(await fetchCandidate(candidate));
}

const completed = addDuplicateGroups(records);
const usable = completed.filter(
  (record) =>
    record.bodyStatus === "readable" &&
    record.interviewType === "first-hand" &&
    record.employmentType === "social" &&
    record.relevanceTier === "direct",
);

const result = {
  researchTarget: payload.researchTarget,
  startedAt: new Date(startedAt).toISOString(),
  completedAt: new Date().toISOString(),
  elapsedMs: Date.now() - startedAt,
  candidateCount: completed.length,
  readableBodyCount: completed.filter((record) => record.bodyStatus === "readable").length,
  directUsableRecordCount: usable.length,
  deduplicatedDirectUsableRecordCount: new Set(usable.map((record) => record.bodyFingerprint)).size,
  candidates: completed,
  limitations: [
    "Candidate discovery is supplied as a reviewable seed list for this validation; it is not a production search connector.",
    "Only readable first-hand social-hire records in the direct relevance tier are eligible for target-role frequency statistics.",
    "Search snippets, blocked pages, curated collections, campus posts, and cross-company materials are retained for audit only.",
  ],
};

await mkdir(dirname(output), { recursive: true });
await writeFile(output, `${JSON.stringify(result, null, 2)}\n`, "utf8");
console.log(JSON.stringify({
  candidateCount: result.candidateCount,
  readableBodyCount: result.readableBodyCount,
  directUsableRecordCount: result.directUsableRecordCount,
  deduplicatedDirectUsableRecordCount: result.deduplicatedDirectUsableRecordCount,
  elapsedMs: result.elapsedMs,
}));
