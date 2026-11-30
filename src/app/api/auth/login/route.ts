import bcrypt from "bcryptjs";
import { publicRoute, ok, fail, body } from "@/lib/http";
import { admin } from "@/lib/supabase";
import { startSession } from "@/lib/session";

export const dynamic = "force-dynamic";

export const POST = publicRoute(async (req) => {
  const { email, password } = await body<{ email?: string; password?: string }>(req);
  if (!email || !password) return fail("E-posta ve şifre gereklidir.");
  const { data } = await admin().from("users").select("*").eq("email", email.trim().toLowerCase()).maybeSingle();
  const valid = data ? await bcrypt.compare(password, data.password_hash) : false;
  if (!data || !valid) return fail("E-posta veya şifre hatalı.", 401);
  await startSession(data.id);
  return ok({ ok: true });
});
