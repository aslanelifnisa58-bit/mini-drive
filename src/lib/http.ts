import { NextResponse } from "next/server";
import { getSessionUser, SessionUser } from "./session";

export class HttpError extends Error {
  constructor(message: string, public status = 400) {
    super(message);
  }
}

export const ok = (data: unknown, status = 200) => NextResponse.json(data, { status });
export const fail = (message: string, status = 400) =>
  NextResponse.json({ error: message }, { status });

type Ctx = { params: Record<string, string> };
type Handler = (req: Request, ctx: Ctx, user: SessionUser) => Promise<Response>;
type PublicHandler = (req: Request, ctx: Ctx) => Promise<Response>;

function wrap(e: unknown) {
  if (e instanceof HttpError) return fail(e.message, e.status);
  console.error(e);
  return fail("Beklenmeyen bir sunucu hatası oluştu.", 500);
}

/** Oturum zorunlu API rotası. */
export function route(fn: Handler) {
  return async (req: Request, ctx: Ctx) => {
    try {
      const user = await getSessionUser();
      if (!user) return fail("Oturum açmanız gerekiyor.", 401);
      return await fn(req, ctx, user);
    } catch (e) {
      return wrap(e);
    }
  };
}

/** Oturum gerektirmeyen rota (login, seed, genel bağlantı). */
export function publicRoute(fn: PublicHandler) {
  return async (req: Request, ctx: Ctx) => {
    try {
      return await fn(req, ctx);
    } catch (e) {
      return wrap(e);
    }
  };
}

export async function body<T = Record<string, unknown>>(req: Request): Promise<T> {
  try {
    return (await req.json()) as T;
  } catch {
    return {} as T;
  }
}

export const forbidden = () => new HttpError("Bu işlem için yetkiniz yok.", 403);
export const notFound = (m = "Öğe bulunamadı.") => new HttpError(m, 404);

export function downloadResponse(buf: ArrayBuffer, name: string, mime: string) {
  const ascii = name.replace(/[^\x20-\x7e]/g, "_").replace(/["\\]/g, "_");
  return new NextResponse(buf, {
    headers: {
      "Content-Type": mime,
      "Content-Disposition": `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(name)}`,
      "Cache-Control": "private, no-store",
    },
  });
}
