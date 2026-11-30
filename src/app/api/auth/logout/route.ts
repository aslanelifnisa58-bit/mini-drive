import { publicRoute, ok } from "@/lib/http";
import { endSession } from "@/lib/session";

export const dynamic = "force-dynamic";

export const POST = publicRoute(async () => {
  endSession();
  return ok({ ok: true });
});
