import type { OrderCustomization } from "@/data/orderCustomization";
import { useCallback, useEffect, useState } from "react";
import { checkoutRequest } from "@/lib/checkout";
import { formatTL } from "@/data/products";
import { attributionLabel, type OrderAttribution } from "@/lib/orderAttribution";
type Order = {
  id: string;
  code: string;
  customer: {
    name: string;
    email: string;
    phone: string;
    address: string;
    city: string;
    district: string;
  };
  items: { name: string; size: string; quantity: number; customization?: OrderCustomization }[];
  amount: number;
  discount: number;
  status: OrderStatus;
  failure_code?: string | null;
  failure_message?: string | null;
  created_at: string;
  test_mode: boolean;
  payment_method: "card" | "bank_transfer";
  attribution?: OrderAttribution;
};
const paymentStatuses = {
  paid: { label: "Başarılı", style: "bg-emerald-50 text-emerald-800" },
  failed: { label: "Başarısız", style: "bg-red-50 text-red-800" },
  pending: { label: "Kart ödemesi bekleniyor", style: "bg-amber-50 text-amber-900" },
  awaiting_transfer: { label: "Havale bekleniyor", style: "bg-amber-50 text-amber-900" },
};
type OrderStatus = keyof typeof paymentStatuses;
type PaymentFilter = "all" | OrderStatus;
const defaultFilter: PaymentFilter = "paid";

const paytrReasons: Record<string, string> = {
  "1": "Kimlik doğrulaması tamamlanmadı.",
  "2": "Kimlik doğrulaması başarısız oldu.",
  "3": "Güvenlik kontrolünde işlem onaylanmadı.",
  "6": "Ödeme süresi doldu veya müşteri ödeme sayfasından ayrıldı.",
  "8": "Kart seçilen taksite izin vermedi.",
  "9": "Bu kartla işlem yapma yetkisi bulunmuyor.",
  "10": "İşlem için 3D Secure gerekiyor.",
  "11": "PayTR güvenlik uyarısı verdi.",
  "99": "PayTR teknik entegrasyon hatası bildirdi.",
};

function paymentNote(order: Order) {
  if (order.payment_method !== "card") return null;
  if (order.status === "paid") return "PayTR ödemeyi onayladı.";
  if (order.status === "pending") return "PayTR ödeme sonucu bekleniyor.";
  if (order.failure_code === "token_rejected") return "PayTR ödeme oturumunu açmayı reddetti.";
  const code = order.failure_code;
  const reason = order.failure_message || (code ? paytrReasons[code] : undefined);
  if (code || reason)
    return `PayTR${code ? ` · Kod ${code}` : ""}${reason ? ` · ${reason}` : " · Ayrıntılı açıklama kaydedilmemiş."}`;
  return "Bu sipariş için PayTR açıklaması kaydedilmemiş.";
}

export function OrderManager() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [page, setPage] = useState(0);
  const [filter, setFilter] = useState<PaymentFilter>(defaultFilter);
  const load = useCallback(async (nextPage: number, status: PaymentFilter) => {
    setBusy(true);
    setError("");
    setFilter(status);
    setPage(nextPage);
    setLoaded(false);
    setOrders([]);
    try {
      const token = localStorage.getItem("admin_token") ?? "";
      setOrders(await checkoutRequest("admin", { token, page: nextPage, status }));
      setLoaded(true);
    } catch (e) {
      setOrders([]);
      setLoaded(false);
      setError(e instanceof Error ? e.message : "Siparişler alınamadı.");
    } finally {
      setBusy(false);
    }
  }, []);
  async function updateBankOrder(id: string, status: "paid" | "failed") {
    if (
      !window.confirm(
        status === "paid" ? "Havale hesaba ulaştı mı?" : "Bu havale siparişi iptal edilsin mi?",
      )
    )
      return;
    setBusy(true);
    setError("");
    try {
      const token = localStorage.getItem("admin_token") ?? "";
      await checkoutRequest("admin-order-status", { token, id, status });
      await load(page, filter);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Sipariş güncellenemedi.");
      setBusy(false);
    }
  }
  useEffect(() => {
    void load(0, defaultFilter);
  }, [load]);
  return (
    <section className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h2 className="font-display text-2xl font-bold">Sipariş Yönetimi</h2>
        <div className="flex flex-wrap items-end gap-3">
          <label className="grid gap-1 text-sm font-medium">
            Ödeme durumu
            <select
              value={filter}
              disabled={busy}
              onChange={(event) => void load(0, event.target.value as PaymentFilter)}
              className="rounded-lg border bg-white px-3 py-2"
            >
              <option value="paid">Başarılı ödemeler</option>
              <option value="failed">Başarısız ödemeler</option>
              <option value="all">Tümü</option>
              <option value="pending">Kart ödemesi bekleniyor</option>
              <option value="awaiting_transfer">Havale bekleniyor</option>
            </select>
          </label>
          <button
            onClick={() => void load(page, filter)}
            disabled={busy}
            className="rounded-lg border bg-white px-3 py-2 text-sm font-medium disabled:opacity-50"
          >
            Siparişleri yenile
          </button>
        </div>
      </div>
      {busy && <p role="status">Siparişler yükleniyor…</p>}
      {error && (
        <p role="alert" className="text-red-700">
          {error}
        </p>
      )}
      {loaded && !orders.length && <p>Bu filtrede sipariş bulunamadı.</p>}
      {!!orders.length && (
        <div className="divide-y overflow-hidden rounded-xl border bg-white">
          <div
            aria-hidden="true"
            className="hidden grid-cols-[1.2fr_9rem_2fr_0.8fr_5rem_1rem] gap-4 bg-stone-50 px-4 py-3 text-xs font-semibold text-stone-600 lg:grid"
          >
            <span>Müşteri</span>
            <span>Tarih</span>
            <span>Ödeme</span>
            <span>Kaynak</span>
            <span className="text-right">Tutar</span>
            <span className="w-4" />
          </div>
          {orders.map((o) => {
            const status = paymentStatuses[o.status];
            const note = paymentNote(o);
            const source = attributionLabel(o.attribution);
            const showFailure = o.status === "failed" && o.payment_method === "card";
            return (
              <details key={o.id} className="group">
                <summary className="grid cursor-pointer list-none grid-cols-[minmax(0,1fr)_auto_1rem] items-center gap-x-4 gap-y-1 px-4 py-3 text-sm hover:bg-stone-50 [&::-webkit-details-marker]:hidden lg:grid-cols-[1.2fr_9rem_2fr_0.8fr_5rem_1rem]">
                  <strong className="break-words">{o.customer.name}</strong>
                  <span className="text-stone-600 max-lg:order-4">
                    <time dateTime={o.created_at}>
                      {new Date(o.created_at).toLocaleString("tr-TR", {
                        dateStyle: "short",
                        timeStyle: "short",
                        timeZone: "Europe/Istanbul",
                      })}
                    </time>
                    <span className="block break-words text-xs lg:hidden">{source}</span>
                  </span>
                  <span className="min-w-0 max-lg:order-5 max-lg:col-span-2">
                    <span
                      className={`inline-block rounded-full px-2 py-1 text-xs font-semibold ${status.style}`}
                    >
                      {status.label}
                    </span>
                    {o.test_mode && <span className="ml-2 text-xs text-stone-600">Test</span>}
                    {showFailure && (
                      <span className="mt-1 block text-xs break-words text-stone-700">{note}</span>
                    )}
                  </span>
                  <span className="hidden min-w-0 break-words text-xs text-stone-600 lg:block">
                    {source}
                  </span>
                  <strong className="text-right max-lg:order-2">{formatTL(o.amount / 100)}</strong>
                  <span
                    aria-hidden="true"
                    className="w-4 text-center text-stone-500 transition-transform group-open:rotate-180 max-lg:order-3"
                  >
                    ⌄
                  </span>
                </summary>
                <div className="border-t bg-stone-50/60 px-4 py-4 text-sm">
                  <p className="break-all">
                    <strong>Sipariş no</strong> {o.code}
                  </p>
                  <p>{o.payment_method === "bank_transfer" ? "Havale/EFT" : "Kart"}</p>
                  {note && !showFailure && <p className="font-medium break-words">{note}</p>}
                  <p className="mt-4">
                    {o.customer.name} · {o.customer.phone} · {o.customer.email}
                  </p>
                  <p>
                    {o.customer.address}, {o.customer.district} / {o.customer.city}
                  </p>
                  <ul className="my-4 space-y-1">
                    {o.items.map((i, n) => (
                      <li key={n}>
                        {i.quantity} × {i.name}
                        {i.size ? " · " + i.size : ""}
                        {i.customization && (
                          <div className="mt-2 mb-4 flex items-center gap-3">
                            <a href={i.customization.photoUrl} target="_blank" rel="noreferrer">
                              <img
                                src={i.customization.photoUrl}
                                alt="Müşterinin yüklediği görsel"
                                className="h-24 w-24 rounded-lg object-contain"
                              />
                            </a>
                            <div>
                              <p>
                                {i.customization.style} · {i.customization.orientation}
                              </p>
                              <a
                                href={i.customization.photoUrl}
                                target="_blank"
                                rel="noreferrer"
                                className="underline"
                              >
                                Orijinal görseli aç
                              </a>
                            </div>
                          </div>
                        )}
                      </li>
                    ))}
                  </ul>
                  <strong>
                    {formatTL(o.amount / 100)} · Kargo ücretsiz
                    {o.discount > 0 && ` · İndirim: ${formatTL(o.discount / 100)}`}
                  </strong>
                  {o.payment_method === "bank_transfer" && o.status === "awaiting_transfer" && (
                    <div className="mt-4 flex flex-wrap gap-3">
                      <button
                        disabled={busy}
                        onClick={() => updateBankOrder(o.id, "paid")}
                        className="rounded-lg bg-green-700 px-4 py-2 text-sm font-semibold text-white"
                      >
                        Ödeme geldi
                      </button>
                      <button
                        disabled={busy}
                        onClick={() => updateBankOrder(o.id, "failed")}
                        className="rounded-lg border border-red-300 px-4 py-2 text-sm text-red-700"
                      >
                        İptal et
                      </button>
                    </div>
                  )}
                </div>
              </details>
            );
          })}
        </div>
      )}
      {loaded && (page > 0 || orders.length === 50) && (
        <div className="flex gap-4 text-sm [&_button:disabled]:opacity-40">
          <button disabled={busy || page === 0} onClick={() => load(page - 1, filter)}>
            ← Önceki
          </button>
          <span>Sayfa {page + 1}</span>
          <button disabled={busy || orders.length < 50} onClick={() => load(page + 1, filter)}>
            Sonraki →
          </button>
        </div>
      )}
    </section>
  );
}
