// New practice gateway: credentials stay on the server; failures stay visible.
import { NextResponse } from "next/server";
import { gateRequest } from "@deepinterview/ee";
import {
  PracticeConfigSchema,
  PracticeReplySchema,
  PracticeSessionSchema,
} from "@deepinterview/shared";
import { getUser } from "@/lib/supabase/server";
import { serverEnv } from "@/lib/env";

export const dynamic = "force-dynamic";
type Context = { params: Promise<{ path?: string[] }> };

async function gateway(request: Request, context: Context) {
  const user = await getUser();
  if (
    !gateRequest({ pathname: "/api/practice", isAuthenticated: Boolean(user) })
      .allow
  ) {
    return NextResponse.json(
      { error: "Sign in to continue." },
      { status: 401 },
    );
  }
  const { path = [] } = await context.params;
  const validId = path[0] && /^practice_[a-f0-9]{32}$/.test(path[0]);
  const reading = request.method === "GET" && path.length === 1 && validId;
  const creating = request.method === "POST" && path.length === 0;
  const replying =
    request.method === "POST" &&
    path.length === 2 &&
    validId &&
    path[1] === "reply";
  const feedback =
    request.method === "POST" &&
    path.length === 2 &&
    validId &&
    path[1] === "feedback";
  if (!reading && !creating && !replying && !feedback) {
    return NextResponse.json(
      { error: "Unknown practice endpoint." },
      { status: 404 },
    );
  }
  let body: string | undefined;
  if (creating || replying) {
    try {
      const reader = request.body?.getReader();
      if (!reader) throw new Error("Missing body");
      const chunks: Uint8Array[] = [];
      let bytes = 0;
      while (true) {
        const next = await reader.read();
        if (next.done) break;
        bytes += next.value.byteLength;
        if (bytes > 140000) {
          await reader.cancel();
          return NextResponse.json(
            { error: "Input is too large." },
            { status: 413 },
          );
        }
        chunks.push(next.value);
      }
      const raw = JSON.parse(Buffer.concat(chunks).toString("utf8"));
      body = JSON.stringify(
        creating
          ? PracticeConfigSchema.parse(raw)
          : PracticeReplySchema.parse(raw),
      );
    } catch {
      return NextResponse.json(
        { error: "Check your interview settings or answer and try again." },
        { status: 400 },
      );
    }
  }
  try {
    const secret = serverEnv.internalApiSecret;
    const upstream = await fetch(
      `${serverEnv.agentApiUrl}/api/practice${path.length ? `/${path.join("/")}` : ""}`,
      {
        method: request.method,
        headers: {
          "Content-Type": "application/json",
          ...(secret ? { "x-internal-secret": secret } : {}),
        },
        body,
        cache: "no-store",
        signal: AbortSignal.timeout(55000),
      },
    );
    if (!upstream.ok) {
      const data = await upstream.json().catch(() => null);
      const message =
        typeof data?.detail === "string"
          ? data.detail
          : "The interview request failed. Please try again.";
      return NextResponse.json({ error: message }, { status: upstream.status });
    }
    return NextResponse.json(
      PracticeSessionSchema.parse(await upstream.json()),
    );
  } catch {
    return NextResponse.json(
      {
        error:
          "Cannot reach the interview service. Start the agent API and try again.",
      },
      { status: 503 },
    );
  }
}
export const GET = gateway;
export const POST = gateway;
