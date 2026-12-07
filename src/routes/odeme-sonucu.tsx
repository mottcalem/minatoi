import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { PaidOrderDetails } from "@/components/PaidOrderDetails";
import type { PaidOrder } from "@/lib/order-summary";
import { useCart } from "@/components/CartProvider";
import { CheckoutError, checkoutRequest } from "@/lib/checkout";
import { trackPaidOrder } from "@/lib/purchase-tracking";
export const Route = createFileRoute("/odeme-sonucu")({
  head: () => ({
    meta: [
      { title: "Sipariş durumu — MinaToi" },
      { name: "robots", content: "noindex, nofollow" },
      { name: "referrer", content: "no-referrer" },
    ],
  }),
  component: Result,
});
function Result() {
  const navigate = Route.useNavigate();
  const { clear, ready } = useCart();
  const [status, setStatus] = useState<string>();
  const [code, setCode] = useState("");
  const [paidOrder, setPaidOrder] = useState<PaidOrder>();
  const [error, setError] = useState("");
  useEffect(() => {
    if (!ready) return;
    let active = true;
    let timer: ReturnType<typeof setTimeout>;
    let attempts = 0;
    const params = new URLSearchParams(window.location.hash.slice(1));
    let saved: { id?: string; access?: string; cart?: string } = {};
    try {
      saved = JSON.parse(sessionStorage.getItem("minatoi-order") ?? "{}") ?? {};
    } catch {
      /* The return URL remains a fallback when storage is unavailable. */
    }
    const fromReturnURL = params.has("id") || params.has("access");
    const order = fromReturnURL ? params.get("id") : saved.id;
    const access = fromReturnURL ? params.get("access") : saved.access;
    const openLookup = () => {
      try {
        sessionStorage.removeItem("minatoi-order");
      } catch {
        /* Optional storage. */
      }
      void navigate({ to: "/siparis-sorgula", replace: true, hash: "" });
    };
    if (!order || !access || !/^MT[a-f0-9]{32}$/.test(order) || !/^[a-f0-9]{64}$/.test(access)) {
      openLookup();
      return;
    }
    try {
      sessionStorage.setItem(
        "minatoi-order",
        JSON.stringify({ id: order, access, cart: saved.id === order ? saved.cart : undefined }),
      );
      history.replaceState(history.state, "", window.location.pathname);
    } catch {
      /* Keep the fragment so refreshing can still retrieve the order. */
    }
    async function poll() {
      try {
        const result = await checkoutRequest("status", { id: order, access });
        if (!active) return;
        setStatus(result.status);
        setCode(result.code);
        setError("");
        if (result.status === "paid" || result.status === "failed") {
          try {
            sessionStorage.removeItem("minatoi-payment-attempt");
            sessionStorage.removeItem("minatoi-order");
          } catch {
            /* Optional storage. */
          }
        }
        if (result.status === "paid") {
          setPaidOrder(result);
          trackPaidOrder(result);
          if (saved.id === order && saved.cart) clear(saved.cart);
          return;
        }
        if (result.status === "failed") return;
      } catch (e) {
        if (!active) return;
        if (e instanceof CheckoutError && e.status === 404) {
          openLookup();
          return;
        }
        setError(e instanceof Error ? e.message : "Durum alınamadı.");
      }
      if (active && ++attempts < 40) timer = setTimeout(poll, 3000);
    }
    void poll();
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [ready, clear, navigate]);
  if (!status && !error) return null;

  return (
    <section className="mx-auto max-w-2xl px-4 py-10 sm:py-16 text-center">
      <h1 className="font-display text-3xl font-bold">
        {status === "paid"
          ? "Siparişiniz alındı"
          : status === "awaiting_transfer"
            ? "Havale/EFT ödemeniz bekleniyor"
            : status === "failed"
              ? "Ödeme tamamlanamadı"
              : status === "pending"
                ? "Ödeme sonucu bekleniyor"
                : "Ödeme durumu alınamadı"}
      </h1>
      <p className="mt-5 text-stone-600">
        {status === "paid"
          ? "Ödemeniz doğrulandı. Siparişiniz hazırlanmak üzere kaydedildi."
          : status === "awaiting_transfer"
            ? "Sipariş numaranızı havale açıklamasına yazarak ödemeyi tamamlayın. Ödeme kontrol edildiğinde siparişiniz hazırlanacaktır."
            : status === "failed"
              ? "Sepetiniz korunuyor. Bilgilerinizi kontrol ederek yeniden ödeme yapabilirsiniz."
              : status === "pending"
                ? "Ödeme sonucu doğrulandığında bu ekran güncellenecek. Kartınızdan çekim yapıldıysa yeniden ödeme başlatmadan durumu kontrol edin."
                : ""}
      </p>
      {code && (
        <p className="mt-5 text-sm">
          Sipariş numarası{" "}
          <strong className="ml-1 rounded-md bg-stone-100 px-2 py-1 font-mono tracking-wider">
            {code}
          </strong>
        </p>
      )}
      {paidOrder && <PaidOrderDetails order={paidOrder} />}
      {error && (
        <p role="alert" className="mt-4 text-red-700">
          {error}
        </p>
      )}
      {(status || error) && (
        <div className="mt-8 flex flex-wrap justify-center gap-4">
          {status === "pending" && (
            <button
              onClick={() => window.location.reload()}
              className="rounded-full border px-5 py-3"
            >
              Durumu yenile
            </button>
          )}
          <Link
            to={status === "paid" ? "/urunler" : "/sepet"}
            className="rounded-full bg-primary px-5 py-3 text-white"
          >
            {status === "paid" ? "Alışverişe devam et" : "Sepete dön"}
          </Link>
          <Link to="/siparis-sorgula" className="rounded-full border px-5 py-3">
            Sipariş sorgula
          </Link>
        </div>
      )}
    </section>
  );
}
