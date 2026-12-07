export type PaidOrder = {
  code: string;
  created_at: string;
  payment_method: "card" | "bank_transfer";
  test_mode: boolean;
  amount: number;
  discount: number;
  customer: {
    name: string;
    address: string;
    district: string;
    city: string;
    phone: string;
    email: string;
  };
  items: {
    slug: string;
    name: string;
    size: string;
    quantity: number;
    unitAmount: number;
    discount: number;
    customization?: { style?: string; orientation?: string };
  }[];
};

export function orderSummary(order: PaidOrder) {
  const money = (amount: number) =>
    new Intl.NumberFormat("tr-TR", { style: "currency", currency: "TRY" }).format(amount / 100);
  return {
    date: new Intl.DateTimeFormat("tr-TR", {
      dateStyle: "medium",
      timeStyle: "short",
      timeZone: "Europe/Istanbul",
    }).format(new Date(order.created_at)),
    payment: order.payment_method === "bank_transfer" ? "Havale/EFT" : "Kart",
    items: order.items.map((item) => ({
      name: item.name,
      options: [item.size, item.customization?.style, item.customization?.orientation]
        .filter(Boolean)
        .join(" · "),
      quantity: `${item.quantity} adet × ${money(item.unitAmount)}`,
      total: money(item.unitAmount * item.quantity - (item.discount ?? 0)),
    })),
    totals: [
      { label: "Ara toplam", amount: money(order.amount + order.discount) },
      ...(order.discount ? [{ label: "İndirim", amount: "−" + money(order.discount) }] : []),
      { label: "Kargo", amount: "Ücretsiz" },
      { label: "Ödenen toplam", amount: money(order.amount) },
    ],
    delivery: [
      order.customer.name,
      order.customer.address,
      `${order.customer.district} / ${order.customer.city}`,
      order.customer.phone,
      order.customer.email,
    ],
  };
}
