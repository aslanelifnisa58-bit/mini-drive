export default function AboutPage() {
  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <h1 className="text-lg font-semibold">Hakkında</h1>
      <section className="rounded-xl border border-stone-200 bg-white p-5 text-sm leading-relaxed">
        <h2 className="mb-2 text-base font-semibold">Mini Drive</h2>
        <p>
          BTÖ-303 dersi kapsamında geliştirilen, Google Drive ve OneDrive&apos;dan esinlenen bulut dosya yönetim sistemidir.
          Klasör ağacı, güvenli dosya yükleme (magic bytes doğrulaması), çöp kutusu, kullanıcılar arası paylaşım
          (görüntüleyici / düzenleyici), genel bağlantıyla paylaşma, yıldızlama, arama ve ızgara/liste görünümü sunar.
        </p>
        <p className="mt-3 text-stone-600">
          Teknolojiler: Next.js (App Router, TypeScript), Tailwind CSS, Lucide Icons, Supabase (PostgreSQL + Storage), Vercel.
        </p>
      </section>
      <section className="rounded-xl border border-brand-200 bg-brand-50 p-5 text-sm leading-relaxed">
        <h2 className="mb-2 text-base font-semibold">Neden Supabase Storage?</h2>
        <p>
          Bu uygulamada bulut dosya depolama servisi olarak hem ilişkisel PostgreSQL veri tabanını hem de özel (private) dosya
          depolama alanını tek bir çatı altında sunması nedeniyle Supabase Storage tercih edilmiştir. Ayrıca sunucu tarafında
          yetki kontrolü sonrası kısa süreli imzalı bağlantılar (Signed URL) üretebilmesi, dosyaların yetkisiz doğrudan erişime
          karşı güvenli tutulmasını sağlamaktadır.
        </p>
      </section>
    </div>
  );
}
