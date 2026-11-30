"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Cloud, FolderOpen, Info, LogOut, Search, Share2, Star, Trash2, User } from "lucide-react";
import { api, fmtBytes } from "@/lib/client";

interface Me { user: { fullName: string; email: string }; used: number; quota: number }

const NAV = [
  { href: "/", label: "Drive'ım", icon: FolderOpen },
  { href: "/shared", label: "Benimle Paylaşılanlar", icon: Share2 },
  { href: "/starred", label: "Yıldızlı", icon: Star },
  { href: "/trash", label: "Çöp Kutusu", icon: Trash2 },
  { href: "/profile", label: "Profil", icon: User },
  { href: "/about", label: "Hakkında", icon: Info },
];

function Quota({ me }: { me: Me | null }) {
  const pct = me ? Math.min(100, (me.used / me.quota) * 100) : 0;
  return (
    <div>
      <div className="h-2 overflow-hidden rounded-full bg-stone-200">
        <div className={`h-full ${pct > 90 ? "bg-red-500" : "bg-brand-500"}`} style={{ width: `${pct}%` }} />
      </div>
      <p className="mt-1 text-xs text-stone-600">
        {me ? `${fmtBytes(me.used)} / ${fmtBytes(me.quota)} kullanıldı` : "Hesaplanıyor…"}
      </p>
    </div>
  );
}

export default function Shell({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const router = useRouter();
  const [me, setMe] = useState<Me | null>(null);
  const [q, setQ] = useState("");
  const timer = useRef<ReturnType<typeof setTimeout>>();

  useEffect(() => {
    const load = () => api<Me>("/api/me").then(setMe).catch(() => {});
    load();
    window.addEventListener("quota-refresh", load);
    return () => window.removeEventListener("quota-refresh", load);
  }, []);

  useEffect(() => {
    if (path !== "/search") setQ("");
  }, [path]);

  function onSearch(v: string) {
    setQ(v);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      if (v.trim()) router.push(`/search?q=${encodeURIComponent(v.trim())}`);
      else if (path === "/search") router.push("/");
    }, 250);
  }

  async function logout() {
    await api("/api/auth/logout", { method: "POST" });
    window.location.href = "/login";
  }

  return (
    <div className="flex h-screen">
      <aside className="flex w-16 flex-col border-r border-stone-200 bg-white p-2 md:w-64 md:p-4">
        <Link href="/" className="mb-6 flex items-center gap-2 px-2 text-brand-600">
          <Cloud size={26} />
          <span className="hidden text-lg font-bold md:inline">Mini Drive</span>
        </Link>
        <nav className="flex-1 space-y-1">
          {NAV.map((n) => {
            const active = n.href === "/" ? path === "/" : path.startsWith(n.href);
            return (
              <Link key={n.href} href={n.href} title={n.label}
                className={`flex items-center gap-3 rounded-lg px-3 py-2 text-sm ${active ? "bg-brand-100 font-semibold text-brand-700" : "text-stone-700 hover:bg-stone-100"}`}>
                <n.icon size={18} /> <span className="hidden md:inline">{n.label}</span>
              </Link>
            );
          })}
        </nav>
        <div className="hidden rounded-xl bg-stone-50 p-3 md:block">
          <Quota me={me} />
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex items-center gap-4 border-b border-stone-200 bg-white px-4 py-3">
          <div className="relative max-w-xl flex-1">
            <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-stone-400" />
            <input value={q} onChange={(e) => onSearch(e.target.value)} placeholder="Dosya ve klasörlerde ara…"
              className="w-full rounded-full border border-stone-200 bg-stone-50 py-2 pl-9 pr-4 text-sm outline-none focus:border-brand-500 focus:bg-white" />
          </div>
          <div className="hidden w-48 lg:block"><Quota me={me} /></div>
          <div className="flex items-center gap-2">
            <Link href="/profile" className="hidden text-sm font-medium sm:inline">{me?.user.fullName}</Link>
            <button onClick={logout} title="Çıkış yap" className="btn btn-ghost"><LogOut size={16} /> <span className="hidden sm:inline">Çıkış</span></button>
          </div>
        </header>
        <main className="min-h-0 flex-1 overflow-auto p-4 md:p-6">{children}</main>
      </div>
    </div>
  );
}
