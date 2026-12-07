import {
  requiresCustomization,
  type OrderCustomization,
} from "../../src/data/orderCustomization.ts";
import {
  DEFAULT_PROMOTIONS,
  promotionsSchema,
  type Promotions,
} from "../../src/data/promotions.ts";
import { createHmac, timingSafeEqual } from "node:crypto";
import { normalizeSize, priceForSize, type SizePrice } from "../../src/data/productPricing.ts";
import { z } from "zod";
import { attributionSchema } from "../../src/lib/orderAttribution.ts";

export const cartSchema = z
  .array(
    z
      .object({
        slug: z.string().min(1).max(160),
        size: z.string().max(100).default(""),
        quantity: z.number().int().min(1).max(20),
        customization: z.object({ uploadId: z.string().uuid() }).strict().optional(),
      })
      .strict(),
  )
  .min(1)
  .max(50);
export const checkoutSchema = z
  .object({
    items: cartSchema,
    couponCode: z.string().trim().toUpperCase().max(40).default(""),
    customer: z
      .object({
        name: z.string().trim().min(3).max(60),
        email: z.string().trim().email().max(100),
        phone: z
          .string()
          .trim()
          .regex(/^\+?[\d\s()-]{10,20}$/),
        city: z.string().trim().min(2).max(60),
        district: z.string().trim().min(2).max(60),
        address: z.string().trim().min(10).max(250),
      })
      .strict(),
    consent: z.literal(true),
    requestId: z.string().uuid(),
    expectedAmount: z.number().int().positive(),
    attribution: attributionSchema.optional(),
  })
  .strict();
export type OrderItem = {
  customization?: Pick<OrderCustomization, "uploadId"> & Partial<OrderCustomization>;
  slug: string;
  size: string;
  quantity: number;
  name: string;
  unitAmount: number;
  discount: number;
  image: string;
};
export function priceCart(
  input: unknown,
  products: {
    slug: string;
    category?: string;
    customization?: unknown;
    name: string;
    price: number;
    image: string;
    sizes?: string[];
    sizePrices?: SizePrice[];
  }[],
  settings: Promotions = DEFAULT_PROMOTIONS,
  couponInput: unknown = "",
) {
  settings = promotionsSchema.parse(settings);
  const couponCode = z.string().trim().toUpperCase().max(40).parse(couponInput);
  const coupon = couponCode
    ? settings.codes.find((c) => c.active && c.code === couponCode)
    : undefined;
  if (couponCode && !coupon) throw new Error("İndirim kodu geçersiz veya kullanıma kapalı.");
  const cart = cartSchema.parse(input);
  const seen = new Set<string>();
  const items: OrderItem[] = cart.map((item) => {
    const key = JSON.stringify([
      item.slug,
      normalizeSize(item.size),
      item.customization?.uploadId ?? "",
    ]);
    if (seen.has(key)) throw new Error("Sepette tekrarlanan ürün var.");
    seen.add(key);
    const p = products.find((p) => p.slug === item.slug);
    if (!p)
      throw new Error("Sepetteki bir ürün artık satışta değil. Lütfen sepetinizi güncelleyin.");
    if (
      p.sizes?.length
        ? !p.sizes.some((size) => normalizeSize(size) === normalizeSize(item.size))
        : item.size !== ""
    )
      throw new Error("Ürün ölçüsü geçersiz. Lütfen ürünü yeniden ekleyin.");
    if (requiresCustomization(p) && !item.customization)
      throw new Error("Bu ürün için fotoğraf yükleyin ve yeniden sepete ekleyin.");
    if (!requiresCustomization(p) && item.customization)
      throw new Error("Bu ürün kişiselleştirilemiyor.");
    const unitAmount = Math.round(priceForSize(p, item.size).price * 100);
    if (!Number.isSafeInteger(unitAmount) || unitAmount <= 0)
      throw new Error("Ürün fiyatı geçersiz.");
    return { ...item, name: p.name, unitAmount, image: p.image, discount: 0 };
  });
  const subtotal = items.reduce((n, i) => n + i.unitAmount * i.quantity, 0);
  const quantity = items.reduce((n, i) => n + i.quantity, 0);
  const cheapest = items.reduce((min, item) => (item.unitAmount < min.unitAmount ? item : min));
  const campaignDiscount =
    settings.secondProductEnabled && quantity >= 2
      ? Math.round((cheapest.unitAmount * settings.secondProductPercent) / 100)
      : 0;
  const discount = coupon ? Math.round((subtotal * coupon.percent) / 100) : campaignDiscount;
  if (coupon) {
    let allocated = 0;
    let running = 0;
    for (const item of items) {
      running += item.unitAmount * item.quantity;
      const target = Math.round((running * coupon.percent) / 100);
      item.discount = target - allocated;
      allocated = target;
    }
  } else cheapest.discount = discount;
  const discountLabel = coupon
    ? `İndirim kodu: ${coupon.code} (%${coupon.percent})`
    : campaignDiscount
      ? `İkinci ürün indirimi (%${settings.secondProductPercent})`
      : "";
  const amount = subtotal - discount;
  if (!Number.isSafeInteger(amount) || amount > 100000000)
    throw new Error("Sepet tutarı sınırı aşıldı.");
  return { items, subtotal, discount, amount, shipping: 0, discountLabel, couponCode };
}
export function sign(value: string, key: string) {
  return createHmac("sha256", key).update(value).digest("base64");
}
export function verifyCallback(body: Record<string, string>, key: string, salt: string) {
  if (
    !/^[a-zA-Z0-9]{1,64}$/.test(body.merchant_oid ?? "") ||
    !["success", "failed"].includes(body.status) ||
    !/^\d{1,12}$/.test(body.total_amount ?? "")
  )
    return false;
  const expected = Buffer.from(
    sign(body.merchant_oid + salt + body.status + body.total_amount, key),
  );
  const actual = Buffer.from(body.hash ?? "");
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}
const orderCodeAlphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export function formatOrderCode(orderNumber: number) {
  return Array.from(
    orderNumber.toString(32).padStart(5, "0"),
    (digit) => orderCodeAlphabet[parseInt(digit, 32)],
  ).join("");
}

export function parseOrderCode(value: string) {
  const digits = Array.from(value.toUpperCase(), (character) =>
    orderCodeAlphabet.indexOf(character),
  );
  if (digits.length !== 5 || digits.includes(-1)) return undefined;
  return digits.reduce((value, digit) => value * 32 + digit, 0);
}

export const ORDER_SCHEMA = `CREATE TABLE IF NOT EXISTS orders (
 id text PRIMARY KEY, request_id uuid NOT NULL UNIQUE, request_hash text NOT NULL,
 access_hash text NOT NULL, customer jsonb NOT NULL, items jsonb NOT NULL,
 amount integer NOT NULL CHECK(amount>0), shipping integer NOT NULL DEFAULT 0 CHECK(shipping=0),
 status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','awaiting_transfer','paid','failed')),
 payment_method text NOT NULL DEFAULT 'card' CHECK(payment_method IN ('card','bank_transfer')),
 test_mode boolean NOT NULL, iframe_token text, token_created_at timestamptz,
 failure_code text, created_at timestamptz NOT NULL DEFAULT now(), paid_at timestamptz,
 consent_at timestamptz NOT NULL DEFAULT now(), consent_version text NOT NULL DEFAULT 'checkout-v1'
); CREATE INDEX IF NOT EXISTS orders_created_idx ON orders(created_at DESC);
ALTER TABLE orders ADD COLUMN IF NOT EXISTS order_number integer GENERATED ALWAYS AS IDENTITY
  (START WITH 0 MINVALUE 0 MAXVALUE 33554431);
CREATE UNIQUE INDEX IF NOT EXISTS orders_order_number_idx ON orders(order_number);
ALTER TABLE orders ADD COLUMN IF NOT EXISTS failure_message text;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS discount integer NOT NULL DEFAULT 0 CHECK(discount>=0);
ALTER TABLE orders ADD COLUMN IF NOT EXISTS attribution jsonb NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS payment_method text NOT NULL DEFAULT 'card';
ALTER TABLE orders DROP CONSTRAINT IF EXISTS orders_status_check;
ALTER TABLE orders ADD CONSTRAINT orders_status_check CHECK(status IN ('pending','awaiting_transfer','paid','failed'));
ALTER TABLE orders DROP CONSTRAINT IF EXISTS orders_payment_method_check;
ALTER TABLE orders ADD CONSTRAINT orders_payment_method_check CHECK(payment_method IN ('card','bank_transfer'));
CREATE INDEX IF NOT EXISTS orders_lookup_phone_idx
  ON orders ((regexp_replace(customer->>'phone', '[^0-9]', '', 'g')))
  WHERE status='paid' AND NOT test_mode;
CREATE TABLE IF NOT EXISTS order_lookup_links (
  token_hash text PRIMARY KEY,
  order_ids text[] NOT NULL,
  expires_at timestamptz NOT NULL DEFAULT now() + interval '20 minutes'
);
CREATE INDEX IF NOT EXISTS order_lookup_links_expiry_idx ON order_lookup_links(expires_at);`;

/** Called under SELECT FOR UPDATE; terminal orders cannot be fulfilled twice. */
export function paymentTransition(
  order: { amount: number; status: string; test_mode: boolean },
  data: Record<string, string>,
): "paid" | "failed" | null {
  if (data.status === "success" && Number(data.total_amount) !== order.amount)
    throw new Error("Amount mismatch");
  if (data.test_mode !== undefined && data.test_mode !== (order.test_mode ? "1" : "0"))
    throw new Error("Mode mismatch");
  if (order.status !== "pending") return null;
  return data.status === "success" ? "paid" : "failed";
}

/** Distribute kuruş rounding across units so basket and charged total match exactly. */
export function paymentBasket(items: OrderItem[]): [string, string, number][] {
  return items.flatMap((item): [string, string, number][] => {
    const name =
      item.name + (item.size ? " — " + item.size : "") + (item.discount ? " (indirim)" : "");
    const total = item.unitAmount * item.quantity - item.discount;
    const unit = Math.floor(total / item.quantity);
    const remainder = total % item.quantity;
    const rows: [string, string, number][] = [];
    if (item.quantity > remainder)
      rows.push([name, (unit / 100).toFixed(2), item.quantity - remainder]);
    if (remainder) rows.push([name, ((unit + 1) / 100).toFixed(2), remainder]);
    return rows;
  });
}
