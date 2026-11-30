import { publicRoute, ok, body } from "@/lib/http";
import { ensureSeed } from "@/lib/seed";

export const dynamic = "force-dynamic";

// Demo hesapları hazırlar (idempotent). { reset: true } gönderilirse demo verileri sıfırlanır.
export const POST = publicRoute(async (req) => {
  const b = await body<{ reset?: boolean }>(req);
  const r = await ensureSeed(b.reset === true);
  return ok({ ok: true, ...r });
});
