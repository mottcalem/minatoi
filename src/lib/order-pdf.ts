import pdfMake from "pdfmake/build/pdfmake.min.js";
import fonts from "pdfmake/build/vfs_fonts.js";
import type { Content, TDocumentDefinitions } from "pdfmake/interfaces";
import { orderSummary, type PaidOrder } from "./order-summary.ts";

pdfMake.addVirtualFileSystem(fonts);

export function orderPdf(order: PaidOrder) {
  const summary = orderSummary(order);
  const heading = (text: string): Content => ({
    text,
    fontSize: 14,
    bold: true,
    margin: [0, 18, 0, 8],
  });
  const document: TDocumentDefinitions = {
    info: { title: `MinaToi sipariş özeti ${order.code}` },
    pageSize: "A4",
    pageMargins: [40, 42, 40, 46],
    defaultStyle: { fontSize: 10, color: "#292524", lineHeight: 1.15 },
    footer: (page, count) => ({
      text: `${page} / ${count}`,
      alignment: "right",
      margin: [40, 8, 40, 0],
      fontSize: 9,
      color: "#57534e",
    }),
    content: [
      { text: "MinaToi", fontSize: 14, bold: true, color: "#57534e" },
      { text: "Sipariş özeti", fontSize: 24, bold: true, margin: [0, 8, 0, 10] },
      { text: `Sipariş numarası ${order.code}`, fontSize: 12, bold: true },
      { text: summary.date },
      { text: `${summary.payment} ile ödeme · ${order.test_mode ? "Test ödemesi" : "Onaylandı"}` },
      heading("Ürünler"),
      {
        layout: "lightHorizontalLines",
        table: {
          headerRows: 1,
          dontBreakRows: true,
          widths: ["*", 98, 90],
          body: [
            [
              { text: "Ürün", bold: true },
              { text: "Adet ve birim fiyat", bold: true },
              { text: "Tutar", bold: true, alignment: "right" },
            ],
            ...summary.items.map((item) => [
              { stack: [{ text: item.name, bold: true }, ...(item.options ? [item.options] : [])] },
              { text: item.quantity },
              { text: item.total, alignment: "right" as const },
            ]),
          ],
        },
      },
      {
        unbreakable: true,
        stack: [
          heading("Ödeme özeti"),
          {
            layout: "noBorders",
            table: {
              widths: ["*", 120],
              body: summary.totals.map(({ label, amount }, index) => {
                const bold = index === summary.totals.length - 1;
                return [
                  { text: label, bold },
                  { text: amount, bold, alignment: "right" },
                ];
              }),
            },
          },
        ],
      },
      {
        unbreakable: true,
        stack: [heading("Teslimat ve iletişim"), ...summary.delivery],
      },
    ],
    language: "tr",
  };
  return pdfMake.createPdf(document);
}

export async function downloadOrderPdf(order: PaidOrder) {
  await orderPdf(order).download(`minatoi-siparis-${order.code}.pdf`);
}
