import { useState } from "react";
import { Download } from "lucide-react";
import { orderSummary, type PaidOrder } from "@/lib/order-summary";

export function PaidOrderDetails({ order }: { order: PaidOrder }) {
  const summary = orderSummary(order);
  const [downloading, setDownloading] = useState(false);
  const [downloadError, setDownloadError] = useState("");

  async function download() {
    setDownloading(true);
    setDownloadError("");
    try {
      const { downloadOrderPdf } = await import("@/lib/order-pdf");
      await downloadOrderPdf(order);
    } catch {
      setDownloadError("PDF indirilemedi. Lütfen tekrar deneyin.");
    } finally {
      setDownloading(false);
    }
  }

  return (
    <div className="mt-7 rounded-2xl border border-stone-200 bg-white p-5 text-left text-sm sm:p-7">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
        <h2 className="text-lg font-semibold">Sipariş detayları</h2>
        <time dateTime={order.created_at} className="text-stone-600">
          {summary.date}
        </time>
      </div>
      <p className="mt-2 text-stone-600">
        {summary.payment} ile ödeme · {order.test_mode ? "Test ödemesi" : "Onaylandı"}
      </p>
      <ul className="mt-4 divide-y border-y border-stone-200">
        {summary.items.map((item, index) => (
          <li key={index} className="flex items-start justify-between gap-4 py-3">
            <div className="min-w-0 wrap-break-word">
              <p className="font-medium">{item.name}</p>
              {item.options && <p className="mt-1 text-stone-600">{item.options}</p>}
              <p className="mt-1 text-stone-600">{item.quantity}</p>
            </div>
            <span className="shrink-0 font-medium">{item.total}</span>
          </li>
        ))}
      </ul>
      <dl className="mt-4 space-y-2">
        {summary.totals.map(({ label, amount }, index) => (
          <div
            key={label}
            className={`flex justify-between gap-4 ${index === summary.totals.length - 1 ? "border-t pt-3 text-base font-semibold" : "text-stone-600"}`}
          >
            <dt>{label}</dt>
            <dd>{amount}</dd>
          </div>
        ))}
      </dl>
      <div className="mt-6 border-t pt-4">
        <h3 className="font-semibold">Teslimat ve iletişim</h3>
        <address className="mt-2 space-y-1 wrap-break-word text-stone-600 not-italic">
          {summary.delivery.map((line, index) => (
            <p key={index}>{line}</p>
          ))}
        </address>
      </div>
      <button
        type="button"
        onClick={download}
        disabled={downloading}
        className="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-full border border-stone-300 px-5 py-3 font-semibold hover:bg-stone-50 disabled:opacity-60 sm:w-auto"
      >
        <Download className="size-4" aria-hidden="true" />
        {downloading ? "PDF hazırlanıyor…" : "PDF olarak indir"}
      </button>
      {downloadError && (
        <p role="alert" className="mt-2 text-red-700">
          {downloadError}
        </p>
      )}
    </div>
  );
}
