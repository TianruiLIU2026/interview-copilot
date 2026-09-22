import { spawn } from "node:child_process";
import { existsSync, readdirSync } from "node:fs";
import { homedir } from "node:os";
import { join, resolve } from "node:path";
import type { InterviewPost, InterviewSource, PlatformResult, ResearchRequest, ResearchResponse } from "../../types/research";

const SOURCES: InterviewSource[] = ["xiaohongshu", "nowcoder"];
export const MAX_PLATFORM_BODY_READS = 15;
const MAX_PLATFORM_DETAIL_ATTEMPTS = 45;

export function parseResearchRequest(value: unknown): ResearchRequest | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const data = value as Record<string, unknown>;
  if (Object.keys(data).some((key) => key !== "company" && key !== "jobTitle")) return null;
  if (typeof data.company !== "string" || typeof data.jobTitle !== "string") return null;
  const company = data.company.trim().replace(/\s+/g, " ");
  const jobTitle = data.jobTitle.trim().replace(/\s+/g, " ");
  if (!company || !jobTitle || company.length > 100 || jobTitle.length > 100) return null;
  return { company, jobTitle };
}

export function platformFailure(source: InterviewSource, code: string, message: string, previous?: PlatformResult): PlatformResult {
  return {
    posts: previous?.posts ?? [],
    execution: {
      source,
      discovered_count: previous?.execution.discovered_count ?? 0,
      attempted_count: previous?.execution.attempted_count ?? 0,
      returned_count: previous?.posts.length ?? 0,
      skipped_count: previous?.execution.skipped_count ?? 0,
      status: previous?.posts.length ? "partial" : "failed",
      reasons: [...(previous?.execution.reasons ?? []), { code, message }],
    },
  };
}

function validPost(value: unknown, source: InterviewSource): value is InterviewPost {
  if (!value || typeof value !== "object") return false;
  const post = value as InterviewPost;
  if (post.source !== source || typeof post.source_post_id !== "string" || !/^[\w-]{1,100}$/.test(post.source_post_id)) return false;
  if (typeof post.title !== "string" || typeof post.content_text !== "string" || !post.content_text.trim()) return false;
  if (post.content_text.length > 300_000 || typeof post.search_query !== "string") return false;
  if (post.author !== null && typeof post.author !== "string") return false;
  if (post.published_at !== null && (typeof post.published_at !== "string" || !Number.isFinite(Date.parse(post.published_at)))) return false;
  if (typeof post.retrieved_at !== "string" || !Number.isFinite(Date.parse(post.retrieved_at))) return false;
  if (post.content_type !== "text" && post.content_type !== "image_text") return false;
  if (source === "nowcoder" && post.source_post_type !== "feed" && post.source_post_type !== "discuss") return false;
  if (source === "xiaohongshu" && post.source_post_type !== undefined) return false;
  const expected = source === "xiaohongshu"
    ? `https://www.xiaohongshu.com/explore/${post.source_post_id}`
    : `https://www.nowcoder.com/${post.source_post_type === "feed" ? "feed/main/detail" : "discuss"}/${post.source_post_id}`;
  return post.url === expected;
}

export function validPlatformResult(value: unknown, source: InterviewSource): value is PlatformResult {
  if (!value || typeof value !== "object") return false;
  const result = value as PlatformResult;
  const execution = result.execution;
  return Array.isArray(result.posts) && result.posts.length <= MAX_PLATFORM_BODY_READS && result.posts.every((post) => validPost(post, source))
    && !!execution && execution.source === source && ["success", "partial", "restricted", "failed"].includes(execution.status)
    && [execution.discovered_count, execution.attempted_count, execution.returned_count, execution.skipped_count].every((count) => Number.isInteger(count) && count >= 0)
    && execution.attempted_count <= MAX_PLATFORM_DETAIL_ATTEMPTS && execution.returned_count === result.posts.length
    && Array.isArray(execution.reasons) && execution.reasons.every((reason) => typeof reason?.code === "string" && typeof reason?.message === "string");
}

function pythonCommand() {
  if (process.env.INTERVIEW_PYTHON) return process.env.INTERVIEW_PYTHON;
  if (process.platform === "win32") {
    const root = join(homedir(), "AppData", "Local", "Programs", "Python");
    if (existsSync(root)) {
      const installed = readdirSync(root).filter((name) => /^Python\d+$/.test(name)).sort().reverse();
      for (const name of installed) {
        const binary = join(root, name, "python.exe");
        if (existsSync(binary)) return binary;
      }
    }
    return "python";
  }
  return "python3";
}

export function runPlatform(source: InterviewSource, query: string, signal?: AbortSignal): Promise<PlatformResult> {
  return new Promise((resolveResult) => {
    const child = spawn(pythonCommand(), ["-B", join(process.cwd(), "scripts", "research-adapter.py"), source], {
      cwd: process.cwd(),
      env: {
        ...process.env,
        PYTHONIOENCODING: "utf-8",
        PYTHONDONTWRITEBYTECODE: "1",
        INTERVIEW_SPIDER_DIR: process.env.INTERVIEW_SPIDER_DIR || resolve(process.cwd(), "../..", "interview-experience-spider"),
      },
      shell: false, windowsHide: true, stdio: ["pipe", "pipe", "pipe"],
    });
    let previous: PlatformResult | undefined;
    let pending = "";
    let bytes = 0;
    let settled = false;
    const finish = (result: PlatformResult) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      signal?.removeEventListener("abort", abort);
      resolveResult(result);
    };
    const stop = () => {
      // Windows 同时结束 Python 的签名 Node 子进程，避免超时后继续请求。
      if (process.platform === "win32" && child.pid) {
        const killer = spawn("taskkill", ["/PID", String(child.pid), "/T", "/F"], { windowsHide: true, stdio: "ignore" });
        killer.on("error", () => child.kill());
      } else child.kill("SIGKILL");
    };
    const fail = (code: string, message: string) => {
      if (settled) return;
      finish(platformFailure(source, code, message, previous));
      stop();
    };
    const abort = () => fail("cancelled", "本次检索已取消。");
    const timer = setTimeout(() => fail("timeout", "本平台检索超时，已保留此前获取的正文。"), 195_000);
    child.stdout.setEncoding("utf8");
    child.stdout.on("data", (chunk: string) => {
      if (settled) return;
      bytes += Buffer.byteLength(chunk);
      pending += chunk;
      if (bytes > 12_000_000 || pending.length > 2_000_000) {
        fail("invalid_response", "采集输出超过上限，已停止本平台检索。");
        return;
      }
      let newline: number;
      while ((newline = pending.indexOf("\n")) !== -1) {
        const line = pending.slice(0, newline);
        pending = pending.slice(newline + 1);
        try {
          const value: unknown = JSON.parse(line);
          if (!validPlatformResult(value, source) || value.posts.some((post) => post.search_query !== query)) throw new Error("Invalid result");
          previous = value;
        } catch {
          fail("invalid_response", "采集返回格式异常，未使用未经验证的数据。");
          return;
        }
      }
    });
    // 不转发第三方异常文本，以免日志泄露 Cookie、签名或访问令牌。
    child.stderr.resume();
    child.stdin.on("error", () => fail("worker_error", "采集进程输入失败，请检查 Python 运行环境。"));
    child.on("error", () => finish(platformFailure(source, "dependency_missing", "无法启动 Python，请检查 INTERVIEW_PYTHON 配置。", previous)));
    child.on("close", (code) => {
      if (code === 0 && previous && !pending.trim()) finish(previous);
      else finish(platformFailure(source, "worker_error", "采集进程异常退出，请检查爬虫及运行依赖。", previous));
    });
    signal?.addEventListener("abort", abort, { once: true });
    if (signal?.aborted) abort();
    else child.stdin.end(JSON.stringify({ query }));
  });
}

export function deduplicatePosts(posts: InterviewPost[]): InterviewPost[] {
  const ids = new Set<string>();
  const urls = new Set<string>();
  return posts.filter((post) => {
    const id = `${post.source}:${post.source_post_type ?? "note"}:${post.source_post_id}`;
    const url = new URL(post.url);
    url.search = "";
    url.hash = "";
    const canonical = url.toString().replace(/\/$/, "");
    if (ids.has(id) || urls.has(canonical)) return false;
    ids.add(id);
    urls.add(canonical);
    return true;
  });
}

export async function collectResearch(input: ResearchRequest, signal?: AbortSignal, runner = runPlatform): Promise<ResearchResponse> {
  const query = `${input.company} ${input.jobTitle} 面经`;
  const results = await Promise.allSettled(SOURCES.map((source) => runner(source, query, signal)));
  const platforms = results.map((result, index) => result.status === "fulfilled" ? result.value
    : platformFailure(SOURCES[index], "worker_error", "本平台检索失败，其他来源结果不受影响。"));
  const posts = deduplicatePosts(platforms.flatMap((result) => result.posts));
  const executions = platforms.map(({ execution }) => ({ ...execution, returned_count: posts.filter((post) => post.source === execution.source).length }));
  const status = executions.every((execution) => execution.status === "success") ? "success"
    : posts.length || executions.some((execution) => execution.status === "success") ? "partial" : "failed";
  return { posts, execution: { status, platforms: executions } };
}
