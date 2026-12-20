import React, { useState } from "react";
import { Trash2, FileText, Loader as LoaderIcon, Plus } from "lucide-react";
import Loader from "@/components/Loader";
import useGet from "@/hooks/useGet";
import JsBarcode from "jsbarcode";
import { toast } from "react-toastify";
import SmartSearch from "@/components/SmartSearch";
import { useTranslation } from "react-i18next";

const CUSTOM_LABEL_SIZES = [
  {
    id: "60x20",
    name: "60×20mm • Xprinter XP-233B (20–60mm)",
    description: "Thermal label 60×20mm for Xprinter XP-233B (20–60mm width)",
    paperType: "Thermal",
    labelsPerSheet: 1,
    labelSize: "60mm × 20mm",
    recommended: true,
    useCase: "Xprinter XP-233B (USB - ESC/POS)",
  },
];

const escapeHtml = (s = "") =>
  String(s).replace(
    /[&<>"']/g,
    (c) =>
      ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;",
      })[c],
  );

// يولّد باركود حقيقي SVG يتمدد على عرض الحاوية
const buildBarcodeSvg = (code) => {
  if (code === undefined || code === null || String(code).trim() === "") {
    return "";
  }
  try {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    JsBarcode(svg, String(code), {
      format: "CODE128", // يقبل أي كود. لو كل أكوادك EAN-13 صحيحة ممكن تستخدم "EAN13"
      displayValue: false, // الرقم بنكتبه إحنا تحت الباركود
      margin: 0,
      height: 40,
      width: 2,
    });
    const w = parseFloat(svg.getAttribute("width"));
    const h = parseFloat(svg.getAttribute("height"));
    if (!svg.getAttribute("viewBox")) {
      svg.setAttribute("viewBox", `0 0 ${w} ${h}`);
    }
    svg.setAttribute("preserveAspectRatio", "none");
    svg.removeAttribute("width");
    svg.removeAttribute("height");
    return svg.outerHTML;
  } catch (err) {
    console.error("Barcode generation failed:", err);
    return "";
  }
};

const PrintBarcode = () => {
  // Data Fetching
  const { data: productsData, loading: productsLoading } =
    useGet("/api/admin/product");
  const { data: sizesData, loading: sizesLoading } = useGet(
    "/api/admin/label/sizes",
  );

  // State Management
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedProducts, setSelectedProducts] = useState([]);
  const [selectedPaperSize, setSelectedPaperSize] = useState("");
  const [isPrinting, setIsPrinting] = useState(false);
  const { t, i18n } = useTranslation();
  const isRTL = i18n.language === "ar";

  const [labelConfig, setLabelConfig] = useState({
    showProductName: true,
    showPrice: true,
    showPromotionalPrice: true,
    showBrand: true,
    productNameSize: 7,
    priceSize: 8,
    brandSize: 6,
  });

  const products = productsData?.products || [];
  const apiLabelSizes = sizesData?.labelSizes || [];
  const labelSizes = [
    ...apiLabelSizes,
    ...CUSTOM_LABEL_SIZES.filter(
      (customSize) =>
        !apiLabelSizes.some((apiSize) => apiSize.id === customSize.id),
    ),
  ];

  // =========================================================
  // Helper: بناء اسم الـ variation
  // =========================================================
  const buildVariationText = (priceVariation) => {
    if (!priceVariation?.variations?.length) return "";

    return priceVariation.variations
      .map((v) => {
        const optionNames = (v.options || []).map((o) => o.name).join(", ");
        return optionNames ? `${v.name}: ${optionNames}` : v.name;
      })
      .filter(Boolean)
      .join(" | ");
  };

  // --- 1. Filter Logic ---
  const filteredProducts = products.filter((product) => {
    const search = searchTerm.toLowerCase();

    const productName = isRTL ? product.ar_name || product.name : product.name;

    // البحث في اسم المنتج
    if (productName?.toLowerCase().includes(search)) return true;

    // البحث في كود المنتج الأساسي
    if (product.code?.toLowerCase().includes(search)) return true;

    // البحث في أكواد وأسماء الـ variations
    if (
      product.prices?.some((p) => {
        const codeMatch = p.code?.toLowerCase().includes(search);

        const variationMatch = p.variations?.some((v) =>
          v.options?.some((o) => o.name?.toLowerCase().includes(search)),
        );

        return codeMatch || variationMatch;
      })
    ) {
      return true;
    }

    return false;
  });

  // --- 2. Selection Actions ---
  const addProduct = (product, priceVariation = null) => {
    const priceId = priceVariation ? priceVariation._id : null;
    const uniqueKey = priceId || product._id;

    const exists = selectedProducts.find(
      (p) => (p.productPriceId ?? p.productId) === uniqueKey,
    );

    if (!exists) {
      // ✅ بناء الاسم مع الـ variation
      const variationText = priceVariation
        ? buildVariationText(priceVariation)
        : "";

      const productName = isRTL
        ? product.ar_name || product.name
        : product.name;

      const displayName = variationText
        ? `${productName} - ${variationText}`
        : productName;

      setSelectedProducts([
        ...selectedProducts,
        {
          productId: product._id,
          productPriceId: priceId,
          quantity: 1,
          productName: displayName,
          brandName: product.brandId?.name || "",
          code: priceVariation ? priceVariation.code : product.code || "",
          price: priceVariation ? priceVariation.price : product.price || 0,
        },
      ]);
    }
    setSearchTerm("");
  };

  const updateQuantity = (productId, priceId, val) => {
    const quantity = Math.max(1, parseInt(val) || 1);
    setSelectedProducts(
      selectedProducts.map((p) =>
        p.productId === productId && p.productPriceId === priceId
          ? { ...p, quantity }
          : p,
      ),
    );
  };

  const removeProduct = (productId, priceId) => {
    setSelectedProducts(
      selectedProducts.filter(
        (p) => !(p.productId === productId && p.productPriceId === priceId),
      ),
    );
  };

  const handleBarcodeScanned = (scannedCode) => {
    if (!scannedCode) return;
    for (const product of products) {
      // 1. فحص الكود الأساسي
      if (product.code === scannedCode) {
        addProduct(product);
        toast.success(`${t("Added")}: ${product.name}`);
        return;
      }

      // 2. فحص أكواد الـ variations
      const priceMatch = product.prices?.find((p) => p.code === scannedCode);
      if (priceMatch) {
        addProduct(product, priceMatch);

        const variationText = buildVariationText(priceMatch);
        const displayName = variationText
          ? `${product.name} - ${variationText}`
          : product.name;

        toast.success(`${t("Added")}: ${displayName}`);
        return;
      }
    }
  };

  // --- 3. Print Logic (محلي بدون الباك) ---
  const handleLocalPrint = () => {
    const sizeObj = labelSizes.find((s) => s.id === selectedPaperSize);

    if (selectedProducts.length === 0 || !sizeObj) {
      toast.warn(`${t("Please select products")} ${t("and a paper size")}`);
      return;
    }

    const dim = sizeObj.labelSize?.match(
      /(\d+\.?\d*)mm\s*[×x]\s*(\d+\.?\d*)mm/i,
    );
    if (!dim) {
      toast.error("Invalid label size");
      return;
    }
    const widthMm = parseFloat(dim[1]);
    const heightMm = parseFloat(dim[2]);

    setIsPrinting(true);

    try {
      const labelsHtml = selectedProducts
        .flatMap((p) => Array.from({ length: p.quantity }, () => p))
        .map(
          (p) => `
      <div class="label">
        ${
          labelConfig.showBrand && p.brandName
            ? `<div class="txt" style="font-size:${parseFloat(labelConfig.brandSize) || 6}pt">${escapeHtml(p.brandName)}</div>`
            : ""
        }
        ${
          labelConfig.showProductName
            ? `<div class="txt" style="font-size:${parseFloat(labelConfig.productNameSize) || 7}pt">${escapeHtml(p.productName)}</div>`
            : ""
        }
        <div class="bars">${buildBarcodeSvg(p.code)}</div>
        <div class="code">
          <span>${escapeHtml(p.code)}</span>
          ${
            labelConfig.showPrice
              ? `<span class="price" style="font-size:${parseFloat(labelConfig.priceSize) || 8}pt">${escapeHtml(p.price)} ${escapeHtml(t("EGP"))}</span>`
              : ""
          }
        </div>
      </div>`,
        )
        .join("");

      const html = `<!doctype html>
<html>
<head>
<meta charset="utf-8">
<style>
  @page { size: ${widthMm}mm ${heightMm}mm; margin: 0; }
  * { box-sizing: border-box; }
  html, body { margin: 0; padding: 0; }
  .label {
    width: ${widthMm}mm;
    height: ${heightMm}mm;
    padding: 1mm 1.5mm;
    overflow: hidden;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    page-break-after: always;
    break-after: page;
    font-family: Arial, sans-serif;
    text-align: center;
  }
  .label:last-child { page-break-after: auto; break-after: auto; }
  .txt {
    line-height: 1.1;
    max-width: 100%;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    font-weight: 600;
  }
  .bars { width: 100%; flex: 1 1 auto; min-height: 0; margin: 0.5mm 0; }
  .bars svg { width: 100%; height: 100%; display: block; }
  .code {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 2mm;
    font-size: 6.5pt;
    line-height: 1;
    white-space: nowrap;
    font-family: monospace;
  }
  .price { font-weight: 900; font-family: Arial, sans-serif; }
</style>
</head>
<body>${labelsHtml}</body>
</html>`;

      const iframe = document.createElement("iframe");
      iframe.style.cssText =
        "position:fixed;right:0;bottom:0;width:0;height:0;border:0;";
      document.body.appendChild(iframe);

      iframe.onload = () => {
        setTimeout(() => {
          iframe.contentWindow.focus();
          iframe.contentWindow.print();
          setIsPrinting(false);
          setTimeout(() => {
            if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
          }, 60000);
        }, 300);
      };

      iframe.srcdoc = html;
    } catch (error) {
      console.error("Error printing labels:", error);
      toast.error(t("Failedtogenerateprintfile"));
      setIsPrinting(false);
    }
  };

  // --- Barcode Preview Component ---
  const BarcodePreview = ({ product, size, labelConfig }) => {
    const dimensions = size?.labelSize?.match(
      /(\d+\.?\d*)mm\s*[×x]\s*(\d+\.?\d*)mm/i,
    );
    const widthMm = dimensions ? parseFloat(dimensions[1]) : null;
    const heightMm = dimensions ? parseFloat(dimensions[2]) : null;
    const isCompactHeight = heightMm !== null && heightMm <= 25;

    const getPreviewStyle = () => {
      if (!widthMm || !heightMm) {
        return { width: "200px", minHeight: "88px" };
      }

      const scale = isCompactHeight ? 4 : 3.5;
      return {
        width: `${Math.min(Math.max(widthMm * scale, 180), 280)}px`,
        minHeight: `${Math.min(Math.max(heightMm * scale, 76), 160)}px`,
      };
    };

    const getScaledFontSize = (configuredSize, maxCompactSize = 11) => {
      const parsed = parseFloat(configuredSize) || 12;
      return isCompactHeight ? Math.min(parsed, maxCompactSize) : parsed;
    };

    return (
      <div
        className={`border border-gray-300 rounded-md bg-white shadow-sm flex flex-col items-center justify-center text-center overflow-hidden ${
          isCompactHeight ? "px-2.5 py-1.5 gap-0.5" : "p-2.5 gap-1"
        }`}
        style={getPreviewStyle()}
      >
        {labelConfig.showBrand && product.brandName && (
          <div
            className="font-semibold text-gray-600 italic leading-tight line-clamp-1"
            style={{
              fontSize: `${getScaledFontSize(labelConfig.brandSize, 10)}px`,
            }}
          >
            {product.brandName}
          </div>
        )}

        {labelConfig.showProductName && (
          <div
            className="font-medium text-gray-900 leading-tight line-clamp-1"
            style={{
              fontSize: `${getScaledFontSize(labelConfig.productNameSize, 11)}px`,
            }}
          >
            {product.productName}
          </div>
        )}

        <div
          className={`w-full shrink-0 [&>svg]:w-full [&>svg]:h-full [&>svg]:block ${
            isCompactHeight ? "h-6 my-0.5" : "h-9 my-0.5"
          }`}
          dangerouslySetInnerHTML={{ __html: buildBarcodeSvg(product.code) }}
        />

        <div className="flex items-center justify-center gap-2 leading-none">
          <span className="text-[10px] font-mono text-gray-700">
            {product.code}
          </span>
          {labelConfig.showPrice && (
            <span
              className="font-black text-gray-900"
              style={{
                fontSize: `${getScaledFontSize(labelConfig.priceSize, 12)}px`,
              }}
            >
              {product.price} {t("EGP")}
            </span>
          )}
        </div>
      </div>
    );
  };

  if (productsLoading || sizesLoading) return <Loader />;

  const activeSizeObj = labelSizes.find((s) => s.id === selectedPaperSize);

  return (
    <div className="min-h-screen bg-gray-50 p-6" dir={isRTL ? "rtl" : "ltr"}>
      <div className="max-w-7xl mx-auto">
        <h1 className="text-3xl font-bold mb-6 text-gray-800">
          {t("PrintBarcodeSystem")}
        </h1>

        <div className="bg-white rounded-xl shadow-lg p-6 mb-6 border border-gray-100">
          {/* Smart Search Integration */}
          <div className="mb-6">
            <label className="block text-sm font-bold text-gray-700 mb-2">
              {t("SearchorScanProduct")}
            </label>
            <div className="relative">
              <SmartSearch
                value={searchTerm}
                onChange={(val) => {
                  setSearchTerm(val);
                  handleBarcodeScanned(val);
                }}
              />

              {/* Search Results Dropdown */}
              {searchTerm && filteredProducts.length > 0 && (
                <div className="absolute z-20 w-full mt-2 bg-white border border-gray-200 rounded-xl shadow-2xl max-h-72 overflow-y-auto">
                  {filteredProducts.map((product) => (
                    <div
                      key={product._id}
                      className="p-3 hover:bg-gray-50 border-b last:border-0 transition-colors"
                    >
                      <div className="flex justify-between items-center">
                        <span className="font-bold text-gray-800">
                          {isRTL
                            ? product.ar_name || product.name
                            : product.name}
                        </span>
                        <span className="text-xs text-gray-400 uppercase tracking-widest">
                          {product.category?.name}
                        </span>
                      </div>

                      <div className="mt-2 flex flex-wrap gap-2">
                        {product.prices && product.prices.length > 0 ? (
                          product.prices.map((pv) => {
                            const variationText = buildVariationText(pv);

                            return (
                              <button
                                key={pv._id}
                                onClick={() => addProduct(product, pv)}
                                className="text-xs bg-white border border-gray-200 hover:border-gray-500 px-2 py-1 rounded-md flex items-center gap-1 transition-all"
                              >
                                <Plus className="w-3 h-3 text-gray-600" />

                                <span className="font-bold text-gray-800">
                                  {isRTL
                                    ? product.ar_name || product.name
                                    : product.name}
                                  {variationText && (
                                    <span className="text-gray-500 font-normal">
                                      {" "}
                                      - {variationText}
                                    </span>
                                  )}
                                </span>

                                <span className="font-mono text-gray-500">
                                  ({pv.code})
                                </span>

                                {" - "}

                                <span className="text-gray-700 font-bold">
                                  {pv.price} {t("EGP")}
                                </span>
                              </button>
                            );
                          })
                        ) : (
                          <button
                            onClick={() => addProduct(product, null)}
                            className="text-xs bg-white border border-blue-200 hover:border-blue-500 px-2 py-1 rounded-md flex items-center gap-1 transition-all"
                          >
                            <Plus className="w-3 h-3 text-blue-600" />

                            <span className="font-bold text-blue-800">
                              {isRTL
                                ? product.ar_name || product.name
                                : product.name}
                            </span>

                            <span className="font-mono text-gray-500">
                              ({product.code || "No Code"})
                            </span>

                            {" - "}

                            <span className="text-blue-700 font-bold">
                              {product.price || 0} {t("EGP")}
                            </span>
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Selected Products Table */}
          {selectedProducts.length > 0 && (
            <div className="mb-8 overflow-hidden border border-gray-200 rounded-xl shadow-sm">
              <table className="w-full text-left">
                <thead className="bg-gray-50 border-b border-gray-200">
                  <tr>
                    <th className="px-6 py-4 text-sm font-bold text-gray-600">
                      {t("ProductDetails")}
                    </th>
                    <th className="px-6 py-4 text-sm font-bold text-gray-600">
                      {t("Code")}
                    </th>
                    <th className="px-6 py-4 text-sm font-bold text-gray-600">
                      {t("PrintQuantity")}
                    </th>
                    <th className="px-6 py-4 text-center text-sm font-bold text-gray-600">
                      {t("Remove")}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {selectedProducts.map((product) => (
                    <tr
                      key={`${product.productId}-${product.productPriceId ?? "main"}`}
                      className="hover:bg-gray-50/50"
                    >
                      <td className="px-6 py-4 font-medium text-gray-900">
                        {product.productName}
                      </td>
                      <td className="px-6 py-4 font-mono text-gray-600">
                        {product.code}
                      </td>
                      <td className="px-6 py-4">
                        <input
                          type="number"
                          min="1"
                          value={product.quantity}
                          onChange={(e) =>
                            updateQuantity(
                              product.productId,
                              product.productPriceId,
                              e.target.value,
                            )
                          }
                          className="w-20 border-2 border-gray-100 rounded-lg px-3 py-1.5 focus:border-gray-400 outline-none transition-all font-bold"
                        />
                      </td>
                      <td className="px-6 py-4 text-center">
                        <button
                          onClick={() =>
                            removeProduct(
                              product.productId,
                              product.productPriceId,
                            )
                          }
                          className="p-2 text-red-400 hover:text-red-600 hover:bg-red-50 rounded-full transition-all"
                        >
                          <Trash2 className="w-5 h-5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* Settings Section */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-8 bg-gray-50/50 p-6 rounded-2xl border border-gray-100">
            {["productName", "price", "brand"].map((item) => (
              <div key={item} className="space-y-2">
                <label className="flex items-center gap-2 cursor-pointer group">
                  <input
                    type="checkbox"
                    className="w-4 h-4 rounded text-gray-600 focus:ring-gray-500 cursor-pointer"
                    checked={
                      labelConfig[
                        `show${item.charAt(0).toUpperCase() + item.slice(1)}`
                      ]
                    }
                    onChange={(e) =>
                      setLabelConfig({
                        ...labelConfig,
                        [`show${item.charAt(0).toUpperCase() + item.slice(1)}`]:
                          e.target.checked,
                      })
                    }
                  />
                  <span className="text-xs font-bold text-gray-700 capitalize group-hover:text-gray-600 transition-colors">
                    {t(item.replace(/([A-Z])/g, " $1"))}
                  </span>
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    value={labelConfig[`${item}Size`]}
                    onChange={(e) =>
                      setLabelConfig({
                        ...labelConfig,
                        [`${item}Size`]: e.target.value,
                      })
                    }
                    className="w-full border border-gray-200 rounded-lg p-2 text-xs font-bold outline-none focus:border-gray-400 shadow-sm"
                  />
                  <span className="text-[10px] text-gray-400">pt</span>
                </div>
              </div>
            ))}
          </div>

          {/* Paper Selection and Preview */}
          <div className="mb-8">
            <h3 className="text-sm font-bold text-gray-700 mb-3 flex items-center gap-2">
              <FileText className="w-4 h-4 text-gray-500" />{" "}
              {t("PaperFormatSelection")}
            </h3>
            <select
              value={selectedPaperSize}
              onChange={(e) => setSelectedPaperSize(e.target.value)}
              className="w-full border-2 border-gray-200 rounded-xl px-4 py-3 bg-white hover:border-gray-300 transition-all outline-none font-medium mb-3 shadow-sm"
            >
              <option value="">Select Paper Size (e.g. 50mm x 30mm)</option>
              {labelSizes.map((size) => (
                <option key={size.id} value={size.id}>
                  {size.name}
                  {size.labelSize && !size.name.includes(size.labelSize)
                    ? ` — (${size.labelSize})`
                    : ""}
                </option>
              ))}
            </select>

            {activeSizeObj && (
              <div className="mb-6 px-4 py-2.5 rounded-xl bg-slate-50 border border-slate-200/80 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
                <span className="font-semibold text-slate-800">
                  {activeSizeObj.labelSize}
                  {activeSizeObj.paperType ? ` • ${activeSizeObj.paperType}` : ""}
                </span>
                <span>
                  {activeSizeObj.description || activeSizeObj.useCase || ""}
                </span>
              </div>
            )}

            {selectedPaperSize && selectedProducts.length > 0 && (
              <div className="p-8 bg-gray-100/50 rounded-2xl border-2 border-dashed border-gray-200">
                <p className="text-center text-[10px] text-gray-400 font-bold tracking-widest uppercase mb-4">
                  {t("LivePreview")}
                </p>
                <div className="flex flex-wrap gap-6 justify-center">
                  {selectedProducts.slice(0, 3).map((prod, i) => (
                    <BarcodePreview
                      key={i}
                      product={prod}
                      size={activeSizeObj}
                      labelConfig={labelConfig}
                    />
                  ))}
                </div>
              </div>
            )}
          </div>

          <button
            onClick={handleLocalPrint}
            disabled={
              isPrinting || selectedProducts.length === 0 || !selectedPaperSize
            }
            className="w-full bg-gradient-to-r from-gray-600 to-indigo-600 hover:from-gray-700 hover:to-indigo-700 text-white py-4 rounded-xl font-black text-lg shadow-xl hover:shadow-gray-200 transition-all disabled:from-gray-300 disabled:to-gray-400 disabled:shadow-none flex items-center justify-center gap-3"
          >
            {isPrinting ? (
              <LoaderIcon className="animate-spin" />
            ) : (
              <FileText className="w-6 h-6" />
            )}
            {isPrinting
              ? t("generating_print_file")
              : t("generate_and_print_labels")}
          </button>
        </div>
      </div>
    </div>
  );
};

export default PrintBarcode;