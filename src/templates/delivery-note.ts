import rawTemplate from "./delivery-note-template.html?raw";
import headerImageUrl from "@/assets/invoice_header.jpg?url";
import footerImageUrl from "@/assets/invoice_footer.jpg?url";
import { Sale, Client, SaleItem } from "@/types";
import { isReactiveType } from "@/lib/utils";
import { formatInvoiceNumberDisplay } from "./invoice";

const escapeHtml = (value: string) =>
  value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

const formatDate = (isoDate: string) =>
  new Date(isoDate).toLocaleDateString("fr-FR", {
    year: "numeric",
    month: "long",
    day: "numeric",
  });

const amountFormatter = new Intl.NumberFormat("fr-FR", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const replaceNarrowSpaces = (input: string) =>
  input.replace(/\u202F/g, " ").replace(/\u00A0/g, " ");

const formatNumber = (value: number) => replaceNarrowSpaces(amountFormatter.format(value));

const formatQuantity = (value: number) => (Number.isInteger(value) ? `${value}` : formatNumber(value));

const ITEMS_PER_PAGE = 13;

const resolveAssetUrl = (assetPath: string) => {
  if (/^(data:|https?:|file:)/i.test(assetPath)) {
    return assetPath;
  }

  try {
    return new URL(assetPath, window.location.href).toString();
  } catch (error) {
    console.error("Failed to resolve asset URL", assetPath, error);
    return assetPath;
  }
};

const formatReactivePeriod = (item: SaleItem) => {
  if (!item.reactiveStartDate || !item.reactiveEndDate) {
    return null;
  }
  const start = new Date(item.reactiveStartDate);
  const end = new Date(item.reactiveEndDate);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
    return null;
  }
  return `P&eacute;riode : ${start.toLocaleDateString("fr-FR")} au ${end.toLocaleDateString("fr-FR")}`;
};

const formatDeliveryNumber = (invoiceNumber: string) => `BL-${formatInvoiceNumberDisplay(invoiceNumber)}`;

const buildItemRows = (items: SaleItem[]) =>
  items
    .map((item) => {
      const reference = item.productCode ? escapeHtml(item.productCode) : "-";
      const quantity = isReactiveType(item.productType) ? "-" : formatQuantity(item.quantity);
      const descriptionParts: string[] = [
        `<div class="item-name">${escapeHtml(item.designation)}</div>`,
        `<div class="item-meta">Type : ${escapeHtml(item.productType)}</div>`,
      ];

      if (isReactiveType(item.productType)) {
        const period = formatReactivePeriod(item);
        if (period) {
          descriptionParts.push(`<div class="item-meta">${period}</div>`);
        }
      }

      return `
        <tr>
          <td class="cell-center">${reference}</td>
          <td>${descriptionParts.join("")}</td>
          <td class="cell-center">${quantity}</td>
        </tr>
      `;
    })
    .join("");

const buildItemsTable = (sale: Sale) => {
  const tableHead = `
    <thead>
      <tr>
        <th>Code produit</th>
        <th>D&eacute;signation</th>
        <th>Quantit&eacute;</th>
      </tr>
    </thead>
  `;

  if (sale.items.length === 0) {
    return `
      <div class="items-page">
        <table class="items-table">
          ${tableHead}
          <tbody>
            <tr>
              <td colspan="3" class="cell-empty">Aucun article ajoute a ce bon de livraison.</td>
            </tr>
          </tbody>
        </table>
      </div>
    `.trim();
  }

  const chunks: SaleItem[][] = [];
  for (let start = 0; start < sale.items.length; start += ITEMS_PER_PAGE) {
    chunks.push(sale.items.slice(start, start + ITEMS_PER_PAGE));
  }

  return chunks
    .map((chunk, index) => {
      const needsPageBreak = index > 0;
      const spacer = needsPageBreak ? '<div class="page-spacer" aria-hidden="true"></div>' : "";
      const pageClass = needsPageBreak ? "items-page page-break" : "items-page";

      return `
        <div class="${pageClass}">
          ${spacer}
          <table class="items-table">
            ${tableHead}
            <tbody>
              ${buildItemRows(chunk)}
            </tbody>
          </table>
        </div>
      `;
    })
    .join("")
    .trim();
};

export const buildDeliveryNoteHtml = (sale: Sale, client: Client) => {
  const resolvedClientCode = client.code && client.code.trim().length > 0 ? client.code : undefined;

  const replacements: Record<string, string> = {
    "{{HEADER_IMAGE}}": escapeHtml(resolveAssetUrl(headerImageUrl)),
    "{{FOOTER_IMAGE}}": escapeHtml(resolveAssetUrl(footerImageUrl)),
    "{{DELIVERY_NUMBER}}": escapeHtml(formatDeliveryNumber(sale.invoiceNumber)),
    "{{DELIVERY_DATE}}": escapeHtml(formatDate(sale.date)),
    "{{REFERENCE_INVOICE}}": escapeHtml(formatInvoiceNumberDisplay(sale.invoiceNumber)),
    "{{CLIENT_CODE}}": escapeHtml(resolvedClientCode || client.ice || client.id || sale.clientId),
    "{{CLIENT_NAME}}": escapeHtml(client.name),
    "{{CLIENT_ADDRESS}}": escapeHtml(client.address || "Adresse non communiquee"),
    "{{CLIENT_PHONE}}": escapeHtml(client.phone || "Non communique"),
    "{{ITEM_TABLE}}": buildItemsTable(sale),
  };

  let html = rawTemplate;

  for (const [token, value] of Object.entries(replacements)) {
    const pattern = new RegExp(token.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "g");
    html = html.replace(pattern, value);
  }

  return html;
};
