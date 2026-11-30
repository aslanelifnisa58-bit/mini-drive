import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import { admin } from "./supabase";

export const COOKIE = "md_session";
const MAX_AGE = 60 * 60 * 24 * 7;

function key() {
  const s = process.env.JWT_SECRET;
  if (!s) throw new Error("JWT_SECRET tanımlı değil.");
  return new TextEncoder().encode(s);
}

export async function startSession(userId: string) {
  const token = await new SignJWT({})
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(userId)
    .setIssuedAt()
    .setExpirationTime("7d")
    .sign(key());
  cookies().set(COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: MAX_AGE,
  });
}

export function endSession() {
  cookies().set(COOKIE, "", { httpOnly: true, path: "/", maxAge: 0 });
}

export interface SessionUser {
  id: string;
  full_name: string;
  email: string;
}

export async function getSessionUser(): Promise<SessionUser | null> {
  const token = cookies().get(COOKIE)?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, key());
    if (!payload.sub) return null;
    const { data } = await admin()
      .from("users")
      .select("id, full_name, email")
      .eq("id", payload.sub)
      .maybeSingle();
    return (data as SessionUser) ?? null;
  } catch {
    return null;
  }
}
