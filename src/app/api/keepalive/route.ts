import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

// Called daily by the Vercel cron (vercel.json) and every 2 days by a GitHub Action
// (.github/workflows/keepalive.yml) so the free Supabase project never hits the
// 7-day inactivity pause. Does a real write + read, not just "select 1".
export const dynamic = "force-dynamic";

export async function GET() {
  const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    auth: { persistSession: false },
  });
  const stamp = new Date().toISOString().slice(0, 13).replace(/[^0-9]/g, ""); // one row per hour max
  const [rpc, write, read] = await Promise.all([
    sb.rpc("keepalive"),
    sb.from("import_stash").insert({ id: `keepalive-${stamp}`, payload: { keepalive: true } }),
    sb.from("settings").select("id").limit(1),
  ]);
  const duplicate = write.error?.code === "23505"; // already pinged this hour = fine
  return NextResponse.json(
    {
      ok: !rpc.error && (!write.error || duplicate) && !read.error,
      rpc: rpc.error?.message ?? "ok",
      write: duplicate ? "ok (already this hour)" : (write.error?.message ?? "ok"),
      read: read.error?.message ?? "ok",
      at: new Date().toISOString(),
    },
    { headers: { "cache-control": "no-store" } },
  );
}
