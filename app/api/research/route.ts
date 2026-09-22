import { NextResponse } from "next/server";
import { collectResearch, parseResearchRequest } from "./retrieval";

export const runtime = "nodejs";

export async function POST(request: Request) {
  let input;
  try {
    const body = await request.text();
    if (Buffer.byteLength(body) > 4096) throw new Error("Input too large");
    input = parseResearchRequest(JSON.parse(body));
  } catch {
    return NextResponse.json({ error: "请输入有效的公司和岗位，请求正文不得超过 4 KB。" }, { status: 400 });
  }
  if (!input) {
    return NextResponse.json({ error: "仅支持 company 和 jobTitle，均为 1–100 字的必填文本。" }, { status: 400 });
  }
  const started = Date.now();
  const result = await collectResearch(input, request.signal);
  result.execution.duration_ms = Date.now() - started;
  return NextResponse.json(result, { headers: { "Cache-Control": "no-store" } });
}
