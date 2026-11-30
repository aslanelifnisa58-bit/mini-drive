import bcrypt from "bcryptjs";
import { publicRoute, ok, fail, body } from "@/lib/http";
import { admin } from "@/lib/supabase";
import { startSession } from "@/lib/session";

export const dynamic = "force-dynamic";

export const POST = publicRoute(async (req) => {
  const b = await body<{ fullName?: string; email?: string; password?: string }>(req);
  const fullName = (b.fullName ?? "").trim();
  const email = (b.email ?? "").trim().toLowerCase();
  const password = b.password ?? "";
  if (!fullName) return fail("Ad soyad boş olamaz.");
  if (fullName.length > 80) return fail("Ad soyad en fazla 80 karakter olabilir.");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 200) return fail("Geçerli bir e-posta adresi girin.");
  if (password.length < 6 || password.length > 100) return fail("Şifre 6-100 karakter arasında olmalıdır.");

  const { data: ex } = await admin().from("users").select("id").eq("email", email).maybeSingle();
  if (ex) return fail("Bu e-posta adresi zaten kayıtlı.", 409);
  const password_hash = await bcrypt.hash(password, 10);
  const { data, error } = await admin().from("users")
    .insert({ full_name: fullName, email, password_hash }).select("id").single();
  if (error) {
    if (error.code === "23505") return fail("Bu e-posta adresi zaten kayıtlı.", 409);
    throw error;
  }
  await startSession(data.id);
  return ok({ ok: true }, 201);
});
