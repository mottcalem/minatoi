import { createFileRoute, Link } from "@tanstack/react-router";
import { getCategories } from "@/data/categoryActions";
import { fetchProductsServer } from "@/data/adminProducts";
import { mixProducts } from "@/data/productOrder";
import { ProductCard } from "@/components/ProductCard";

export const Route = createFileRoute("/urunler")({
  validateSearch: (search: Record<string, unknown>): { q?: string } => ({
    q: typeof search.q === "string" ? search.q.trim().slice(0, 100) : undefined,
  }),
  head: () => ({
    meta: [
      { title: "Tüm Ürünler — MinaToi" },
      {
        name: "description",
        content:
          "MinaToi koleksiyonundaki seçili ürünleri ve kişiye özel tasarım seçeneklerini keşfedin.",
      },
      {
        name: "keywords",
        content: "MinaToi ürünler, kişiye özel tasarım, gözlük kılıfı",
      },
      { property: "og:title", content: "Tüm Ürünler — MinaToi El Yapımı Deri" },
      {
        property: "og:description",
        content: "MinaToi ürün koleksiyonu ve kişiye özel tasarım seçenekleri.",
      },
      { property: "og:url", content: "https://minatoi.com/urunler" },
      { name: "robots", content: "index, follow" },
    ],
    links: [{ rel: "canonical", href: "https://minatoi.com/urunler" }],
  }),
  loader: async () => {
    const [all, categories] = await Promise.all([fetchProductsServer(), getCategories()]);
    const products = mixProducts(all);
    return { products, categories };
  },
  component: AllProducts,
});

function AllProducts() {
  const { products: allProducts, categories } = Route.useLoaderData();
  const { q } = Route.useSearch();
  const normalize = (value: string) =>
    value
      .toLocaleLowerCase("tr-TR")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/ı/g, "i");
  const products = q
    ? allProducts.filter((p) => normalize(p.name).includes(normalize(q)))
    : allProducts;

  return (
    <section className="mx-auto max-w-7xl px-4 py-12">
      <header className="mb-8">
        <p className="text-xs font-semibold uppercase tracking-widest text-primary">Koleksiyon</p>
        <h1 className="mt-2 font-display text-3xl font-bold text-stone-900 sm:text-4xl">
          {q ? `“${q}” için arama sonuçları` : "Tüm Ürünler"}
        </h1>
        <p className="mt-2 text-stone-500">{products.length} ürün listeleniyor.</p>
        <div className="mt-5 flex flex-nowrap gap-2 overflow-x-auto pb-2 [scrollbar-width:thin] sm:flex-wrap sm:overflow-visible [&>a]:shrink-0 [&>a]:whitespace-nowrap">
          <Link
            to="/urunler"
            className="rounded-full bg-stone-900 px-4 py-1.5 text-xs font-semibold text-white"
          >
            Tümü
          </Link>
          {categories.map((c) => (
            <Link
              key={c.slug}
              to="/kategori/$slug"
              params={{ slug: c.slug }}
              className="rounded-full border border-stone-200 bg-white px-4 py-1.5 text-xs font-medium text-stone-600 hover:border-primary hover:text-primary transition-colors"
            >
              {c.label}
            </Link>
          ))}
        </div>
      </header>
      {products.length === 0 ? (
        <div className="py-20 text-center text-stone-400">
          {q
            ? "Aramanızla eşleşen ürün bulunamadı. Farklı bir ürün adı deneyin."
            : "Henüz ürün eklenmemiş."}
        </div>
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {products.map((p) => (
            <ProductCard key={p.slug} product={p} />
          ))}
        </div>
      )}
    </section>
  );
}
