import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { useCart } from "@/components/CartProvider";
import { priceForSize } from "@/data/productPricing";
import { useEffect, useRef, useState } from "react";
import { trackMetaProduct } from "@/lib/meta-product-tracking";
import { SERIES, formatTL } from "@/data/products";
import type { Product, GlassesDetails, WalletDetails } from "@/data/products";
import { getCategories } from "@/data/categoryActions";
import { getHeroContent } from "@/data/heroActions";
import { fetchProductsServer } from "@/data/adminProducts";
import { DesignRequestForm } from "@/components/DesignRequestForm";
import { WhatsAppButton } from "@/components/WhatsAppButton";
import { ProductCarousel } from "@/components/ProductCarousel";
import { TestimonialsCarousel } from "@/components/TestimonialsCarousel";
import { isCustomProduct } from "@/data/customProducts";
import { isCostumeProduct } from "@/data/catalog";

const PET_EXAMPLES = [
  ["Korsan", "/products/Patili Dostlara Özel_Kostümlü Portre Yeni Sistem/Korsan/Korsan_1.png"],
  ["Prens", "/products/Patili Dostlara Özel_Kostümlü Portre Yeni Sistem/Prens/Prens_1.png"],
  ["Prenses", "/products/Patili Dostlara Özel_Kostümlü Portre Yeni Sistem/Prenses/Prenses_1.png"],
  ["Sulu boya", "/images/patili-ornek-2.jpg"],
] as const;

export const Route = createFileRoute("/urun/$slug")({
  loader: async ({ params }) => {
    const [all, categories, hero] = await Promise.all([
      fetchProductsServer(),
      getCategories(),
      getHeroContent(),
    ]);
    const product = all.find((p) => p.slug === params.slug);
    if (!product) throw notFound();
    return {
      product: product as Product,
      categories,
      hero,
      related: all
        .filter((p) => p.category === product.category && p.slug !== params.slug)
        .slice(0, 10),
    };
  },
  head: ({ loaderData, params }) => {
    const product = loaderData?.product;
    const SITE = "https://minatoi.com";
    const canonical = `${SITE}/urun/${params.slug}`;

    if (!product) {
      return {
        meta: [
          { title: "Ürün Bulunamadı — MinaToi" },
          { name: "robots", content: "noindex, follow" },
        ],
        links: [{ rel: "canonical", href: canonical }],
      };
    }

    const catLabel = loaderData?.categories?.find((c) => c.slug === product.category)?.label ?? "";
    const title = `${product.name} | MinaToi`;
    const desc = product.shortDescription
      ? `${product.shortDescription} ${formatTL(product.price)}. Türkiye geneli kargo.`
      : `${catLabel} — ${formatTL(product.price)}. Türkiye geneli kargo.`;
    const image = product.images?.[0] ? `${SITE}${product.images[0]}` : `${SITE}${product.image}`;

    return {
      meta: [
        { title },
        { name: "description", content: desc },
        { property: "og:title", content: title },
        { property: "og:description", content: desc },
        { property: "og:type", content: "product" },
        { property: "og:url", content: canonical },
        { property: "og:image", content: image },
        { name: "twitter:card", content: "summary_large_image" },
        { name: "twitter:title", content: title },
        { name: "twitter:description", content: desc },
        { name: "twitter:image", content: image },
        { name: "robots", content: "index, follow" },
      ],
      links: [{ rel: "canonical", href: canonical }],
    };
  },
  notFoundComponent: () => (
    <div className="mx-auto max-w-3xl px-4 py-20 text-center">
      <h1 className="font-display text-3xl font-bold">Ürün bulunamadı</h1>
      <Link to="/urunler" className="mt-6 inline-block text-primary hover:underline">
        Tüm ürünlere dön
      </Link>
    </div>
  ),
  errorComponent: ({ error }) => (
    <div className="mx-auto max-w-3xl px-4 py-20 text-center">
      <h1 className="font-display text-2xl font-bold">Bir hata oluştu</h1>
      <p className="mt-2 text-stone-500">{error.message}</p>
    </div>
  ),
  component: ProductDetailRoute,
});

function ProductDetailRoute() {
  const { product } = Route.useLoaderData();
  return <ProductDetail key={product.slug} />;
}

function ProductDetail() {
  const { add, ready } = useCart();
  const [quantity, setQuantity] = useState(1);
  const [added, setAdded] = useState(false);
  const [upload, setUpload] = useState<File | null>(null);
  const { product, categories, related, hero } = Route.useLoaderData();
  const [selectedSize, setSelectedSize] = useState<string>(product.sizes?.[0] ?? "");
  const selectedPrice = priceForSize(product, selectedSize);
  const viewedSlug = useRef<string | null>(null);
  useEffect(() => {
    if (viewedSlug.current === product.slug) return;
    viewedSlug.current = product.slug;
    trackMetaProduct("ViewContent", product, product.sizes?.[0] ?? "");
  }, [product]);
  const isPetProduct =
    product.category === "patili-dostalara-ozel" ||
    (isCustomProduct(product) && product.customization.group === "pet");
  const isCostumePortrait = isCostumeProduct(product) || product.slug === "kostumlu-portre";
  const cat = categories.find((c) => c.slug === product.category) ?? {
    slug: product.category,
    label: product.category,
  };
  const waMsg =
    `Merhaba 👋\n"${product.name}" ürünü (${formatTL(selectedPrice.price)}${
      selectedSize ? `, ölçü: ${selectedSize}` : ""
    }) hakkında bilgi almak istiyorum.\n` +
    `Stok durumu ve kargo süreci hakkında bilgi verir misiniz?${upload ? `\nYüklediğim görsel: ${upload.name}` : ""}`;

  return (
    <article className="mx-auto max-w-7xl px-4 py-10 overflow-x-hidden">
      {/* Breadcrumb */}
      <nav className="mb-6 text-xs text-stone-400 overflow-hidden">
        <Link to="/" className="hover:text-primary transition-colors">
          Anasayfa
        </Link>
        <span className="mx-2">/</span>
        <Link
          to="/kategori/$slug"
          params={{ slug: cat.slug }}
          className="hover:text-primary transition-colors"
        >
          {cat.label}
        </Link>
        <span className="mx-2">/</span>
        <span className="text-stone-700 break-words">{product.name}</span>
      </nav>
      <div className="grid gap-10 lg:grid-cols-2">
        {/* Image gallery */}
        <div className="relative min-w-0">
          <div className="absolute -inset-4 -z-10 rounded-3xl bg-gradient-gold opacity-15 blur-2xl" />
          <ProductGallery product={product} />
        </div>

        {/* Info */}
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-widest text-primary">
            {cat.label}
          </p>
          <h1 className="mt-2 font-sans text-3xl font-bold leading-tight tracking-tight sm:text-4xl break-words">
            {product.name}
          </h1>
          {product.glasses && (
            <p className="mt-1 text-xs font-medium uppercase tracking-widest text-accent">
              {SERIES[product.glasses.series].label}
            </p>
          )}
          <p className="mt-3 text-muted-foreground">{product.shortDescription}</p>

          <div className="mt-5 flex flex-wrap items-baseline gap-3">
            {selectedPrice.oldPrice && selectedPrice.oldPrice > selectedPrice.price && (
              <>
                <span className="text-base text-muted-foreground line-through">
                  {formatTL(selectedPrice.oldPrice)}
                </span>
                <span className="font-sans text-4xl font-bold tracking-tight text-primary sm:text-5xl">
                  {formatTL(selectedPrice.price)}
                </span>
                <span className="rounded-full bg-accent/20 px-2 py-0.5 text-xs font-semibold text-accent">
                  %{Math.round((1 - selectedPrice.price / selectedPrice.oldPrice) * 100)} indirim
                </span>
              </>
            )}
            {!(selectedPrice.oldPrice && selectedPrice.oldPrice > selectedPrice.price) && (
              <span className="font-sans text-4xl font-bold tracking-tight text-primary sm:text-5xl">
                {formatTL(selectedPrice.price)}
              </span>
            )}
          </div>

          {/* Ölçü varyasyonları — admin panelden tanımlanır */}
          {product.sizes && product.sizes.length > 0 && (
            <div className="mt-6">
              <p className="text-sm font-semibold text-stone-700">
                Ölçü: <span className="font-normal text-stone-500">{selectedSize}</span>
              </p>
              <div className="mt-2 flex flex-wrap gap-2" role="radiogroup" aria-label="Ölçü seçimi">
                {product.sizes.map((size: string) => (
                  <button
                    key={size}
                    type="button"
                    role="radio"
                    aria-checked={selectedSize === size}
                    onClick={() => {
                      if (selectedSize === size) return;
                      setSelectedSize(size);
                      setQuantity(1);
                      setAdded(false);
                    }}
                    className={`rounded-lg border px-4 py-2 text-sm font-medium transition ${
                      selectedSize === size
                        ? "border-stone-900 bg-stone-900 text-white"
                        : "border-stone-300 bg-white text-stone-700 hover:border-stone-500"
                    }`}
                  >
                    {size}
                  </button>
                ))}
              </div>
            </div>
          )}

          {(isCustomProduct(product) || isPetProduct) && (
            <div className="mt-6 rounded-2xl border border-stone-200 bg-stone-50 p-4">
              <label htmlFor="custom-photo" className="block text-sm font-semibold text-stone-900">
                {isCustomProduct(product)
                  ? product.customization.uploadLabel
                  : "Patili dostunuzun fotoğrafı"}{" "}
                yükleyin
              </label>
              <p className="mt-1 text-xs text-stone-500">
                JPG, PNG veya WebP · en fazla 12 MB. Görseliniz yalnızca siparişiniz için
                kullanılır.
              </p>
              <input
                id="custom-photo"
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={(event) => setUpload(event.target.files?.[0] ?? null)}
                className="mt-3 block w-full text-sm text-stone-600 file:mr-3 file:rounded-full file:border-0 file:bg-stone-900 file:px-4 file:py-2 file:text-sm file:font-semibold file:text-white"
              />
              {upload && (
                <p className="mt-2 text-xs font-medium text-stone-700">
                  Seçilen dosya: {upload.name}
                </p>
              )}
            </div>
          )}

          {isPetProduct && !isCostumePortrait && (
            <section
              className="mt-5 overflow-hidden rounded-2xl bg-stone-950 p-4 text-white"
              aria-label="Örnek çalışmalar"
            >
              <p className="text-xs font-bold uppercase tracking-widest text-amber-300">
                Örnek çalışmalar
              </p>
              <div className="mt-3 flex gap-3 overflow-x-auto pb-1">
                {PET_EXAMPLES.map(([label, src]) => (
                  <figure key={src} className="w-24 shrink-0">
                    <img
                      src={src}
                      alt={`${label} patili dost portresi`}
                      className="aspect-[3/4] w-full rounded-xl object-cover"
                    />
                    <figcaption className="mt-1 truncate text-center text-[11px] text-stone-300">
                      {label}
                    </figcaption>
                  </figure>
                ))}
              </div>
            </section>
          )}

          <div className="mt-7 space-y-3">
            <div className="flex items-center gap-4">
              <span className="text-sm font-semibold">Adet</span>
              <div className="flex items-center rounded-full border border-stone-300">
                <button
                  type="button"
                  aria-label="Adet azalt"
                  disabled={quantity <= 1}
                  onClick={() => {
                    setQuantity((q) => q - 1);
                    setAdded(false);
                  }}
                  className="h-11 w-11 disabled:opacity-30"
                >
                  −
                </button>
                <select
                  aria-label="Ürün adedi"
                  value={quantity}
                  onChange={(e) => {
                    setQuantity(Number(e.target.value));
                    setAdded(false);
                  }}
                  className="bg-transparent p-2 text-center"
                >
                  {Array.from({ length: 20 }, (_, i) => (
                    <option key={i + 1} value={i + 1}>
                      {i + 1}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  aria-label="Adet artır"
                  disabled={quantity >= 20}
                  onClick={() => {
                    setQuantity((q) => q + 1);
                    setAdded(false);
                  }}
                  className="h-11 w-11 disabled:opacity-30"
                >
                  +
                </button>
              </div>
            </div>
            {!(isCustomProduct(product) || isPetProduct) && (
              <button
                type="button"
                disabled={!ready}
                onClick={() => {
                  add(product, selectedSize, quantity);
                  setAdded(true);
                }}
                className="block w-full rounded-full bg-gradient-gold px-6 py-4 text-center text-sm font-semibold text-primary-foreground shadow-glow transition hover:brightness-110"
              >
                Sepete ekle
              </button>
            )}
            {added && (
              <div
                role="status"
                aria-live="polite"
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900"
              >
                <span className="flex items-center gap-2 font-medium">
                  <span className="grid h-5 w-5 place-items-center rounded-full bg-emerald-600 text-xs font-bold text-white">
                    ✓
                  </span>
                  {quantity} adet{selectedSize ? ` · ${selectedSize}` : ""} sepete eklendi.
                </span>
                <a href="/sepet" className="font-semibold underline underline-offset-2">
                  Sepete git →
                </a>
              </div>
            )}
            {isCustomProduct(product) || isPetProduct ? (
              <DesignRequestForm
                file={upload}
                product={product}
                size={selectedSize}
                quantity={quantity}
                style={isCustomProduct(product) ? product.customization.style : product.name}
              />
            ) : (
              <WhatsAppButton message={waMsg} size="lg" className="w-full">
                WhatsApp'tan Bu Ürünü Sor
              </WhatsAppButton>
            )}
          </div>

          {/* Features */}
          <div className="mt-8 rounded-2xl border border-stone-100 bg-stone-50 p-5">
            <h3 className="font-display text-base font-semibold text-stone-900">
              Ürün Özellikleri
            </h3>
            <ul className="mt-3 space-y-2 text-sm">
              {product.features.map((f: string) => (
                <li key={f} className="flex items-start gap-3 text-stone-700">
                  <span className="mt-1 grid h-4 w-4 shrink-0 place-items-center rounded-full bg-primary/10 text-primary text-[10px] font-bold">
                    ✓
                  </span>
                  {f}
                </li>
              ))}
            </ul>
          </div>

          {/* Trust */}
          {hero.stats.length > 0 && (
            <div className="mt-5 grid grid-cols-1 sm:grid-cols-3 gap-3 text-center text-xs">
              <div className="sm:hidden rounded-xl border border-stone-100 bg-white p-3 text-stone-600 shadow-sm">
                {hero.stats
                  .slice(0, 3)
                  .map((stat) => `${stat.label} ${stat.value}`)
                  .join(" · ")}
              </div>
              {hero.stats.slice(0, 3).map((stat, index) => (
                <div
                  key={`${stat.label}-${index}`}
                  className="hidden sm:block rounded-xl border border-stone-100 bg-white p-3 shadow-sm"
                >
                  <div className="text-lg">{["🚚", "🛡️", "💵"][index]}</div>
                  <div className="mt-1 font-semibold text-stone-800">{stat.label}</div>
                  <div className="text-stone-400">{stat.value}</div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Description — rich text (sunucuda sanitize edilir) */}
      <section className="mt-16">
        <h2 className="font-display text-2xl font-bold">Ürün Açıklaması</h2>
        <div
          className="blog-content mt-3 max-w-3xl"
          dangerouslySetInnerHTML={{ __html: product.description }}
        />
      </section>

      <TestimonialsCarousel />

      {related.length > 0 && (
        <ProductCarousel
          products={related}
          eyebrow="Koleksiyondan"
          title="Bunlar da ilginizi çekebilir"
          description="Aynı kategoriden diğer ürünlerimizi keşfedin."
          viewAllSlug={product.category}
        />
      )}

      {/* Glasses details */}
      {product.glasses && <GlassesInfo details={product.glasses} />}

      {/* Wallet details */}
      {product.wallet && <WalletInfo details={product.wallet} />}
    </article>
  );
}

function GlassesInfo({ details }: { details: GlassesDetails }) {
  return (
    <div className="mt-12 space-y-12">
      {/* Tech specs table */}
      <section>
        <h2 className="font-display text-2xl font-bold">Teknik Özellikler</h2>
        <div className="mt-4 overflow-hidden rounded-2xl border border-border">
          <table className="w-full text-sm">
            <tbody>
              {details.techSpecs.map((s, i) => (
                <tr key={s.label} className={i % 2 === 0 ? "bg-card/50" : ""}>
                  <th className="w-1/3 border-b border-border px-4 py-3 text-left font-medium text-foreground">
                    {s.label}
                  </th>
                  <td className="border-b border-border px-4 py-3 text-muted-foreground">
                    {s.value}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Filter info */}
      <section>
        <h2 className="font-display text-2xl font-bold">Filtre Bilgisi</h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <div className="rounded-2xl border border-border bg-card p-5">
            <h3 className="font-display text-base font-semibold">
              Filtre Tipi: {details.filterInfo.type}
            </h3>
            <ul className="mt-3 space-y-2 text-sm text-muted-foreground">
              {details.filterInfo.notes.map((n, i) => (
                <li key={i} className="flex items-start gap-2">
                  <span className="mt-1 text-primary">•</span>
                  {n}
                </li>
              ))}
            </ul>
          </div>
          <div className="rounded-2xl border border-border bg-card p-5">
            <h3 className="font-display text-base font-semibold">
              Filtre Kategorisi: {details.filterInfo.category}
            </h3>
            <p className="mt-3 text-sm text-muted-foreground">
              Işık geçirgenliği:{" "}
              <strong className="text-foreground">{details.filterInfo.lightTransmission}</strong>
            </p>
            <p className="mt-2 text-sm text-muted-foreground">
              Güçlü güneş ışığında, yaz aylarında sahil, şehir ve açık hava aktivitelerinde ideal
              koruma sağlar.
            </p>
          </div>
        </div>
      </section>

      {/* Materials */}
      <section>
        <h2 className="font-display text-2xl font-bold">Malzeme Özellikleri</h2>
        <p className="mt-2 text-sm text-muted-foreground">Üründe kullanılan malzemeler:</p>
        <ul className="mt-3 grid gap-2 sm:grid-cols-2">
          {details.materials.map((m, i) => (
            <li key={i} className="flex items-start gap-2 text-sm text-muted-foreground">
              <span className="mt-1 grid h-4 w-4 shrink-0 place-items-center rounded-full bg-primary text-primary-foreground text-[10px]">
                ✓
              </span>
              {m}
            </li>
          ))}
        </ul>
      </section>

      {/* Care & Usage */}
      <div className="grid gap-8 lg:grid-cols-2">
        <section>
          <h2 className="font-display text-2xl font-bold">Bakım ve Temizlik</h2>
          <p className="mt-2 text-sm text-muted-foreground">
            Gözlüğünüzün uzun ömürlü olması için aşağıdaki önerilere dikkat ediniz.
          </p>
          <ul className="mt-3 space-y-2 text-sm text-muted-foreground">
            {details.care.map((c, i) => (
              <li key={i} className="flex items-start gap-2">
                <span className="mt-1 text-primary">•</span>
                {c}
              </li>
            ))}
          </ul>
        </section>
        <section>
          <h2 className="font-display text-2xl font-bold">Kullanım Önerileri</h2>
          <ul className="mt-4 space-y-2 text-sm text-muted-foreground">
            {details.usage.map((u, i) => (
              <li key={i} className="flex items-start gap-2">
                <span className="mt-1 text-primary">•</span>
                {u}
              </li>
            ))}
          </ul>
        </section>
      </div>

      {/* Safety */}
      <section>
        <h2 className="font-display text-2xl font-bold">Güvenlik Bilgileri</h2>
        <ul className="mt-4 space-y-2 text-sm text-muted-foreground">
          {details.safety.map((s, i) => (
            <li key={i} className="flex items-start gap-2">
              <span className="mt-1 text-primary">•</span>
              {s}
            </li>
          ))}
        </ul>
      </section>

      {/* Box contents */}
      <section>
        <h2 className="font-display text-2xl font-bold">Kutu İçeriği</h2>
        <ul className="mt-4 grid gap-2 sm:grid-cols-2">
          {details.boxContents.map((b, i) => (
            <li key={i} className="flex items-start gap-2 text-sm text-muted-foreground">
              <span className="mt-1 grid h-4 w-4 shrink-0 place-items-center rounded-full bg-primary text-primary-foreground text-[10px]">
                ✓
              </span>
              {b}
            </li>
          ))}
        </ul>
      </section>

      {/* Summary */}
      <section className="rounded-2xl border border-primary/30 bg-primary/5 p-6">
        <h2 className="font-display text-xl font-bold">Kısa Teknik Özellikler</h2>
        <ul className="mt-4 grid gap-2 sm:grid-cols-2">
          {details.summary.map((s, i) => (
            <li key={i} className="flex items-start gap-2 text-sm">
              <span className="mt-1 grid h-4 w-4 shrink-0 place-items-center rounded-full bg-primary text-primary-foreground text-[10px]">
                ✓
              </span>
              {s}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

function WalletInfo({ details }: { details: WalletDetails }) {
  return (
    <div className="mt-12 space-y-12">
      {/* Tech specs table */}
      <section>
        <h2 className="font-display text-2xl font-bold">Teknik Özellikler</h2>
        <div className="mt-4 overflow-hidden rounded-2xl border border-border">
          <table className="w-full text-sm">
            <tbody>
              {details.techSpecs.map((s, i) => (
                <tr key={s.label} className={i % 2 === 0 ? "bg-card/50" : ""}>
                  <th className="w-1/3 border-b border-border px-4 py-3 text-left font-medium text-foreground">
                    {s.label}
                  </th>
                  <td className="border-b border-border px-4 py-3 text-muted-foreground">
                    {s.value}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Materials */}
      <section>
        <h2 className="font-display text-2xl font-bold">Malzeme Özellikleri</h2>
        <p className="mt-2 text-sm text-muted-foreground">Üründe kullanılan malzemeler:</p>
        <ul className="mt-3 grid gap-2 sm:grid-cols-2">
          {details.materials.map((m, i) => (
            <li key={i} className="flex items-start gap-2 text-sm text-muted-foreground">
              <span className="mt-1 grid h-4 w-4 shrink-0 place-items-center rounded-full bg-primary text-primary-foreground text-[10px]">
                ✓
              </span>
              {m}
            </li>
          ))}
        </ul>
      </section>

      {/* Care */}
      <section>
        <h2 className="font-display text-2xl font-bold">Bakım ve Temizlik</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          Cüzdanınızın uzun ömürlü olması için aşağıdaki önerilere dikkat ediniz.
        </p>
        <ul className="mt-3 space-y-2 text-sm text-muted-foreground">
          {details.care.map((c, i) => (
            <li key={i} className="flex items-start gap-2">
              <span className="mt-1 text-primary">•</span>
              {c}
            </li>
          ))}
        </ul>
      </section>

      {/* Box contents */}
      <section>
        <h2 className="font-display text-2xl font-bold">Kutu İçeriği</h2>
        <ul className="mt-4 grid gap-2 sm:grid-cols-2">
          {details.boxContents.map((b, i) => (
            <li key={i} className="flex items-start gap-2 text-sm text-stone-600">
              <span className="mt-1 grid h-4 w-4 shrink-0 place-items-center rounded-full bg-primary/10 text-primary text-[10px] font-bold">
                ✓
              </span>
              {b}
            </li>
          ))}
        </ul>
      </section>

      {/* Summary */}
      <section className="rounded-2xl border border-primary/20 bg-amber-50/60 p-6">
        <h2 className="font-display text-xl font-bold">Kısa Teknik Özellikler</h2>
        <ul className="mt-4 grid gap-2 sm:grid-cols-2">
          {details.summary.map((s, i) => (
            <li key={i} className="flex items-start gap-2 text-sm text-stone-700">
              <span className="mt-1 grid h-4 w-4 shrink-0 place-items-center rounded-full bg-primary/10 text-primary text-[10px] font-bold">
                ✓
              </span>
              {s}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

function ProductGallery({ product }: { product: Product }) {
  const images = product.images?.length ? product.images : [product.image];
  const [active, setActive] = useState(0);

  return (
    <div className="flex flex-col gap-3">
      {/* Ana görsel */}
      <div className="relative overflow-hidden rounded-3xl bg-stone-100 shadow-elegant">
        <img
          src={images[active]}
          alt={product.name}
          width={800}
          height={800}
          className="w-full object-cover aspect-square"
        />
        {product.badge && (
          <span className="absolute left-4 top-4 rounded-full bg-gradient-gold px-3 py-1 text-xs font-semibold text-white shadow-sm">
            {product.badge}
          </span>
        )}
        {/* Prev/Next */}
        {images.length > 1 && (
          <>
            <button
              onClick={() => setActive((a) => (a - 1 + images.length) % images.length)}
              className="absolute left-3 top-1/2 -translate-y-1/2 grid h-9 w-9 place-items-center rounded-full bg-white/90 shadow hover:bg-white transition"
              aria-label="Önceki"
            >
              ‹
            </button>
            <button
              onClick={() => setActive((a) => (a + 1) % images.length)}
              className="absolute right-3 top-1/2 -translate-y-1/2 grid h-9 w-9 place-items-center rounded-full bg-white/90 shadow hover:bg-white transition"
              aria-label="Sonraki"
            >
              ›
            </button>
          </>
        )}
      </div>

      {/* Thumbnail şeridi */}
      {images.length > 1 && (
        <div
          className="flex gap-2 overflow-x-auto pb-1 scrollbar-hide"
          style={{ WebkitOverflowScrolling: "touch" }}
        >
          {images.map((img, i) => (
            <button
              key={i}
              onClick={() => setActive(i)}
              className={`shrink-0 h-20 w-20 rounded-xl overflow-hidden border-2 transition ${i === active ? "border-primary" : "border-transparent hover:border-stone-300"}`}
            >
              <img
                src={img}
                alt={`${product.name} ${i + 1}`}
                loading="lazy"
                className="h-full w-full object-cover"
              />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
