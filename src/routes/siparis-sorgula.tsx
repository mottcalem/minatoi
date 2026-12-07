import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState, type FormEvent } from "react";
import { PaidOrderDetails } from "@/components/PaidOrderDetails";
import { checkoutRequest } from "@/lib/checkout";
import type { PaidOrder } from "@/lib/order-summary";

export const Route = createFileRoute("/siparis-sorgula")({
  head: () => ({
    meta: [
      { title: "Sipariş sorgula — MinaToi" },
      { name: "referrer", content: "no-referrer" },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  component: OrderLookup,
});

const methods = [
  { kind: "code", label: "Sipariş numarası" },
  { kind: "phone", label: "Telefon numarası" },
] as const;

function OrderLookup() {
  const [method, setMethod] = useState<(typeof methods)[number]>(methods[0]);
  const [value, setValue] = useState("");
  const [busy, setBusy] = useState(false);
  const [checkingLink, setCheckingLink] = useState(false);
  const [sent, setSent] = useState(false);
  const [orders, setOrders] = useState<PaidOrder[]>([]);
  const [error, setError] = useState("");

  useEffect(() => {
    const token = new URLSearchParams(window.location.hash.slice(1)).get("token");
    if (!token) return;
    let active = true;
    setCheckingLink(true);
    void checkoutRequest("order-lookup-details", { token })
      .then((result) => {
        if (active) setOrders(result.orders);
      })
      .catch((error: unknown) => {
        if (active) setError(error instanceof Error ? error.message : "Bağlantı açılamadı.");
      })
      .finally(() => {
        if (!active) return;
        window.history.replaceState(window.history.state, "", window.location.pathname);
        setCheckingLink(false);
      });
    return () => {
      active = false;
    };
  }, []);

  async function lookup(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      await checkoutRequest("order-lookup", { kind: method.kind, value });
      setSent(true);
    } catch (error) {
      setError(error instanceof Error ? error.message : "Sipariş sorgulanamadı.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="mx-auto max-w-2xl px-4 py-10 sm:py-16">
      <h1 className="font-display text-3xl font-bold">
        {orders.length ? "Siparişleriniz" : "Sipariş sorgula"}
      </h1>
      {checkingLink ? (
        <p role="status" className="mt-4 text-stone-600">
          Sipariş özeti açılıyor…
        </p>
      ) : orders.length ? (
        <>
          {orders.map((order) => (
            <section key={order.code} className="mt-8">
              <h2 className="text-base font-semibold">
                Sipariş numarası <span className="font-mono tracking-wider">{order.code}</span>
              </h2>
              <PaidOrderDetails order={order} />
            </section>
          ))}
        </>
      ) : sent ? (
        <div className="mt-6 rounded-2xl border border-stone-200 bg-white p-5 sm:p-7">
          <h2 className="text-lg font-semibold">E-posta kutunuzu kontrol edin</h2>
          <p role="status" className="mt-3 text-sm leading-relaxed text-stone-600">
            Eşleşen bir sipariş varsa siparişte kayıtlı e-posta adresine bir bağlantı gönderdik.
            Sipariş özetini açmak için bağlantıyı 20 dakika içinde kullanın. E-postayı
            göremiyorsanız spam klasörünü de kontrol edin.
          </p>
          <button
            type="button"
            className="mt-5 font-semibold underline underline-offset-4"
            onClick={() => setSent(false)}
          >
            Yeniden sorgula
          </button>
        </div>
      ) : (
        <form
          onSubmit={lookup}
          className="mt-6 rounded-2xl border border-stone-200 bg-white p-5 sm:p-7"
        >
          <p className="mb-5 text-sm leading-relaxed text-stone-600">
            Sipariş numaranızı veya siparişte kullandığınız telefonu girin. Özeti açmanız için
            kayıtlı e-posta adresinize bir bağlantı göndereceğiz.
          </p>
          <fieldset disabled={busy}>
            <legend className="mb-2 text-sm font-semibold">Sorgulama yöntemi</legend>
            <div className="flex flex-wrap gap-x-5 gap-y-2">
              {methods.map((option) => (
                <label key={option.kind} className="flex cursor-pointer items-center gap-2 text-sm">
                  <input
                    type="radio"
                    name="method"
                    value={option.kind}
                    checked={method.kind === option.kind}
                    onChange={() => {
                      setMethod(option);
                      setValue("");
                      setError("");
                    }}
                  />
                  {option.label}
                </label>
              ))}
            </div>
            <label htmlFor="lookup-value" className="mt-5 block text-sm font-semibold">
              {method.label}
            </label>
            <input
              id="lookup-value"
              type={method.kind === "phone" ? "tel" : "text"}
              autoComplete={method.kind === "phone" ? "tel" : "off"}
              autoCapitalize={method.kind === "code" ? "characters" : "off"}
              spellCheck={false}
              placeholder={method.kind === "phone" ? "05XX XXX XX XX" : "ABC23"}
              value={value}
              onChange={(event) => setValue(event.target.value)}
              maxLength={40}
              required
              className="mt-2 w-full rounded-xl border border-stone-300 px-4 py-3"
            />
          </fieldset>
          {error && (
            <p role="alert" className="mt-3 text-sm text-red-700">
              {error}
            </p>
          )}
          <button
            disabled={busy}
            className="mt-5 rounded-full bg-primary px-5 py-3 text-sm font-semibold text-white disabled:opacity-60"
          >
            {busy ? "Sorgulanıyor…" : "Bağlantı gönder"}
          </button>
        </form>
      )}
      {!orders.length && (
        <p className="mt-6 text-sm text-stone-600">
          Yardım için{" "}
          <Link to="/iletisim" className="underline underline-offset-4">
            bize ulaşın
          </Link>
          .
        </p>
      )}
    </section>
  );
}
