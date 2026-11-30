import { route, ok } from "@/lib/http";
import { QUOTA_BYTES } from "@/lib/supabase";
import { ownerUsage } from "@/lib/tree";

export const dynamic = "force-dynamic";

// Oturumdaki kullanıcı ve dinamik kota bilgisi
export const GET = route(async (_req, _ctx, user) => {
  const used = await ownerUsage(user.id);
  return ok({ user: { id: user.id, fullName: user.full_name, email: user.email }, used, quota: QUOTA_BYTES });
});
