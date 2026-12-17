// 60×20mm thermal label (Xprinter XP-233B, 203dpi).
// One template for both the on-screen preview and the printout.
// Requires: npm i jsbarcode
import JsBarcode from "jsbarcode";

const esc = (value) =>
  String(value ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c],
  );

const barcodeSvg = (code) => {
  if (!code) return "";
  try {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    JsBarcode(svg, String(code), {
      format: "CODE128",
      width: 1,
      height: 40,
      margin: 0,
      displayValue: false,
    });
    const modules = parseFloat(svg.getAttribute("width"));
    // Bar widths are whole printer dots (1 dot = 0.125mm) so they print sharp
    const moduleMm = [0.375, 0.25].find((m) => modules * m <= 39) ?? 0.125;
    svg.setAttribute("width", `${modules * moduleMm}mm`);
    svg.setAttribute("height", "100%");
    svg.setAttribute("preserveAspectRatio", "none");
    svg.setAttribute("shape-rendering", "crispEdges");
    return svg.outerHTML;
  } catch {
    return ""; // CODE128 cannot encode Arabic or other non-ASCII characters
  }
};

export const LABEL_CSS = `
.lb{box-sizing:border-box;width:60mm;height:20mm;padding:1.25mm 2mm;background:#fff;color:#000;
  display:flex;gap:1.5mm;overflow:hidden;font-family:"Segoe UI",Tahoma,Arial,sans-serif;line-height:1.2;
  -webkit-print-color-adjust:exact;print-color-adjust:exact}
.lb *{box-sizing:border-box;margin:0;padding:0}
.lb-main{flex:1;min-width:0;display:flex;flex-direction:column;text-align:start}
.lb-name,.lb-variant{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.lb-name{font-size:3.2mm;font-weight:700}
.lb-variant{font-size:2.4mm;font-weight:600}
.lb-bars{flex:1;min-height:0;margin-top:.8mm;display:flex;justify-content:center}
.lb-bars svg{display:block}
.lb-code{text-align:center;direction:ltr;font-size:2.2mm;font-weight:600;letter-spacing:.6mm;line-height:1;margin-top:.5mm}
.lb-side{flex:none;width:15mm;display:flex;flex-direction:column;align-items:center;justify-content:center;
  background:#000;color:#fff;border-radius:1.25mm;padding:0 .8mm;text-align:center}
.lb-brand{font-size:1.9mm;font-weight:600;line-height:1.15;overflow:hidden;overflow-wrap:anywhere;
  display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical}
.lb-side.has-price .lb-brand{border-bottom:.25mm solid #fff;margin-bottom:.6mm;padding-bottom:.35mm;width:100%}
.lb-price{font-weight:800;line-height:1.05;direction:ltr}
.lb-cur{font-size:2.2mm;font-weight:600}
`;

// "Shirt - Colors: Blue | Size: lg" -> name "Shirt", variant "Blue / lg"
const splitName = (full = "") => {
  const match = full.match(/^(.*?) - ([^:|]+:.*)$/);
  if (!match) return { name: full, variant: "" };
  const variant = match[2]
    .split("|")
    .map((part) => part.slice(part.indexOf(":") + 1).trim())
    .filter(Boolean)
    .join(" / ");
  return { name: match[1], variant };
};

export const labelHtml = (product, config, { currency, isRTL }) => {
  const { name, variant } = splitName(product.productName);
  const brand = config.showBrand ? product.brandName : "";
  const length = String(product.price ?? "").length;
  const priceSize = length <= 3 ? 6 : length <= 5 ? 4.6 : 3.4;

  const side =
    brand || config.showPrice
      ? `<div class="lb-side${config.showPrice ? " has-price" : ""}">
    ${brand ? `<div class="lb-brand" dir="auto">${esc(brand)}</div>` : ""}
    ${config.showPrice ? `<div class="lb-price" style="font-size:${priceSize}mm">${esc(product.price)}</div><div class="lb-cur">${esc(currency)}</div>` : ""}
  </div>`
      : "";

  return `
<div class="lb" dir="${isRTL ? "rtl" : "ltr"}">
  <div class="lb-main">
    ${config.showProductName ? `<div class="lb-name" dir="auto">${esc(name)}</div>` : ""}
    ${config.showProductName && variant ? `<div class="lb-variant" dir="auto">${esc(variant)}</div>` : ""}
    <div class="lb-bars">${barcodeSvg(product.code)}</div>
    <div class="lb-code">${esc(product.code)}</div>
  </div>
  ${side}
</div>`;
};

export const printLabels = (products, config, options) => {
  const pages = products
    .flatMap((p) => Array(p.quantity).fill(labelHtml(p, config, options)))
    .join("");

  const iframe = document.createElement("iframe");
  iframe.style.cssText = "position:fixed;width:0;height:0;border:0";
  iframe.onload = () => {
    const win = iframe.contentWindow;
    win.onafterprint = () => iframe.remove();
    win.focus();
    win.print();
  };
  iframe.srcdoc = `<!doctype html><html><head><meta charset="utf-8"><style>
    @page{size:60mm 20mm;margin:0}
    html,body{margin:0;padding:0}
    ${LABEL_CSS}
    .lb{break-after:page}
    .lb:last-child{break-after:auto}
  </style></head><body>${pages}</body></html>`;
  document.body.appendChild(iframe);
};