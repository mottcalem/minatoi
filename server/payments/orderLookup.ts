import { createHash, randomBytes } from "node:crypto";
import type { Pool } from "pg";
import type { PaidOrder } from "../../src/lib/order-summary.ts";
import { formatOrderCode, parseOrderCode, type OrderItem } from "./core.ts";

export type OrderSummaryRow = Omit<PaidOrder, "code" | "items" | "created_at"> & {
  order_number: number;
  created_at: string | Date;
  items: OrderItem[];
};

export function publicOrderSummary(order: OrderSummaryRow): PaidOrder {
  return {
    code: formatOrderCode(order.order_number),
    amount: order.amount,
    payment_method: order.payment_method,
    test_mode: order.test_mode,
    customer: order.customer,
    discount: order.discount,
    created_at: new Date(order.created_at).toISOString(),
    items: (order.items ?? []).map((item) => ({
      slug: item.slug,
      name: item.name,
      size: item.size,
      quantity: item.quantity,
      unitAmount: item.unitAmount,
      discount: item.discount,
      ...(item.customization
        ? {
            customization: {
              style: item.customization.style,
              orientation: item.customization.orientation,
            },
          }
        : {}),
    })),
  };
}

export const orderSummaryColumns =
  "o.order_number,o.amount,o.payment_method,o.test_mode,o.customer,o.discount,o.created_at,o.items";

const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

export function lookupPhoneVariants(value: string) {
  if (!/^\+?[\d\s()-]+$/.test(value)) return [];
  const digits = value.replace(/\D/g, "");
  if (digits.length < 10 || digits.length > 15) return [];
  const local = /^(?:(?:00)?90|0)?([2-5]\d{9})$/.exec(digits)?.[1];
  if (local) return [local, "0" + local, "90" + local, "0090" + local];
  const international = digits.replace(/^00/, "");
  return [international, "00" + international];
}

type Match = { id: string; email: string };
export async function findLookupOrders(
  db: Pick<Pool, "query">,
  kind: "phone" | "code",
  value: string,
) {
  const conditions = "status='paid' AND NOT test_mode AND customer->>'email' <> ''";
  const columns = "id, lower(customer->>'email') AS email";
  if (kind === "code") {
    const orderNumber = parseOrderCode(value);
    if (orderNumber === undefined && !/^MT[a-f0-9]{32}$/i.test(value)) return [];
    const result = await db.query<Match>(
      `SELECT ${columns} FROM orders WHERE ${conditions} AND
        ${orderNumber === undefined ? "id=$1" : "order_number=$1"}`,
      [orderNumber ?? "MT" + value.slice(2).toLowerCase()],
    );
    return result.rows;
  }
  const variants = lookupPhoneVariants(value);
  if (!variants.length) return [];
  const { rows } = await db.query<Match>(
    `SELECT ${columns} FROM orders WHERE ${conditions}
      AND regexp_replace(customer->>'phone', '[^0-9]', '', 'g')=ANY($1::text[])
      ORDER BY created_at DESC, id DESC LIMIT 100`,
    [variants],
  );
  const recipient = rows[0]?.email;
  return rows.filter(({ email }) => email === recipient).slice(0, 20);
}

export async function createLookupLink(db: Pick<Pool, "query">, orders: Match[], origin: string) {
  const token = randomBytes(32).toString("hex");
  await db.query(
    `WITH expired AS (DELETE FROM order_lookup_links WHERE expires_at <= now())
     INSERT INTO order_lookup_links(token_hash, order_ids) VALUES ($1, $2::text[])`,
    [hashToken(token), orders.map(({ id }) => id)],
  );
  const link = new URL("/siparis-sorgula", origin);
  link.hash = new URLSearchParams({ token }).toString();
  return link.href;
}

export async function readLookupOrders(db: Pick<Pool, "query">, token: string) {
  const result = await db.query<OrderSummaryRow>(
    `SELECT ${orderSummaryColumns} FROM order_lookup_links l
     JOIN orders o ON o.id=ANY(l.order_ids)
     WHERE l.token_hash=$1 AND l.expires_at>now() AND o.status='paid' AND NOT o.test_mode
     ORDER BY o.created_at DESC, o.id DESC`,
    [hashToken(token)],
  );
  return result.rows.map(publicOrderSummary);
}
