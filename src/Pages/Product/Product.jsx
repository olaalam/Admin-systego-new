// src/pages/products.jsx
import { useState, useMemo } from "react";
import * as XLSX from "xlsx";
import DataTable from "@/components/DataTable";
import Loader from "@/components/Loader";
import DeleteDialog from "@/components/DeleteForm";
import VariablePricesDialog from "@/components/VariablePricesDialog";
import TrashModal from "@/components/TrashModal";
import useGet from "@/hooks/useGet";
import useDelete from "@/hooks/useDelete";
import { toast } from "react-toastify";
import usePost from "@/hooks/usePost";
import { useTranslation } from "react-i18next";
import { AppModules } from "@/config/modules";
import api from "@/api/api";
const Product = () => {
  const { data, loading, error, refetch } = useGet("/api/admin/product");
  const { data: catData } = useGet("/api/admin/category");
  const { data: brandData } = useGet("/api/admin/brand");
  const { data: taxesData } = useGet("/api/admin/taxes/selection");
  const { data: fallbackTaxesData } = useGet("/api/admin/taxes");
  const { deleteData, loading: deleting } = useDelete("/api/admin/product/delete");
  const { t, i18n } = useTranslation();
  const isRTL = i18n.language === "ar";
  // ✅ FIX: غيّر من [] لـ null
  const [searchedProduct, setSearchedProduct] = useState(null);
  const [updatingId, setUpdatingId] = useState(null);
  const categoryOptions = (catData?.categories || []).map((c) => ({ label: c.name, value: c._id }));
  const brandOptions = (brandData?.brands || []).map((b) => ({ label: b.name, value: b._id }));

  const taxesList = useMemo(() => {
    const raw =
      taxesData?.taxes ||
      taxesData?.tax ||
      taxesData?.data ||
      (Array.isArray(taxesData) ? taxesData : null) ||
      fallbackTaxesData?.taxes ||
      [];
    return Array.isArray(raw) ? raw : [];
  }, [taxesData, fallbackTaxesData]);

  const taxOptions = useMemo(() => {
    return taxesList.map((tx) => ({
      label: `${tx.name || tx.ar_name} (${tx.type === "percentage" ? `${parseFloat(((Number(tx.amount) < 1 ? Number(tx.amount) * 100 : Number(tx.amount)) || tx.percentage || 0).toFixed(2))}%` : `${tx.amount} EGP`})`,
      value: tx._id || tx.id,
    }));
  }, [taxesList]);

  const taxesMap = useMemo(() => {
    const map = {};
    taxesList.forEach((tx) => {
      map[tx._id || tx.id] = tx.name || tx.ar_name;
    });
    return map;
  }, [taxesList]);

  const [deleteTarget, setDeleteTarget] = useState(null);
  const [bulkDeleteIds, setBulkDeleteIds] = useState(null);
  const [priceDialogProduct, setPriceDialogProduct] = useState(null);
  const [bulkDeleting, setBulkDeleting] = useState(false);
  const [isTrashOpen, setIsTrashOpen] = useState(false);
  const [importing, setImporting] = useState(false);
  const [importReview, setImportReview] = useState(null);
  const [importFile, setImportFile] = useState(null);
  const { postData: searchByCode, loading: searchingByCode } =
    usePost("/api/admin/product/code");

  // Helper function to fix image URLs
  const getImageUrl = (imageStr) => {
    if (!imageStr) return "";
    if (imageStr.startsWith("http://") || imageStr.startsWith("https://")) {
      return imageStr;
    }
    if (imageStr.startsWith("data:")) {
      return imageStr;
    }
    if (imageStr.match(/^[A-Za-z0-9+/=]+$/)) {
      return `data:image/jpeg;base64,${imageStr}`;
    }
    return imageStr;
  };

  const handleOnlineToggle = async (item) => {
    const newStatus = !item.Is_Online;
    setUpdatingId(item._id);
    try {
      // استخدام API الـ Put لتحديث الحالة
      await api.put(`/api/admin/product/${item._id}`, { Is_Online: newStatus });
      toast.success(t("Statusupdatedsuccessfully"));
      refetch(); // إعادة جلب البيانات لتحديث الجدول
    } catch (err) {
      toast.error(t("FailedToUpdateStatus"));
      console.error(err);
    } finally {
      setUpdatingId(null);
    }
  };

  // ✅ FIX: الآن هيشتغل صح
  const products = searchedProduct ?? data?.products ?? [];

  const handleDelete = async (item) => {
    try {
      await deleteData(`/api/admin/product/${item._id}`);
      refetch();
    } finally {
      setDeleteTarget(null);
    }
  };

  // ✅ FIX: بحث بالكود وبالاسم في نفس الوقت
  const handleSearchByCode = async (value) => {
    // ✅ امسح البحث السابق
    if (!value || value.trim() === "") {
      setSearchedProduct(null);
      return;
    }

    try {
      const res = await searchByCode({ code: value });
      const product = res?.data?.product;

      if (product) {
        setSearchedProduct([product]);
        toast.success(t("Productfound"));
        return;
      }
    } catch (err) {
      console.error("Code search failed, falling back to name search:", err);
    }

    // ✅ لو مالقاش بالكود، يدور بالاسم محلياً
    const allProducts = data?.products ?? [];
    const searchLower = value.toLowerCase().trim();
    const nameResults = allProducts.filter((p) => {
      const name = (p.name || "").toLowerCase();
      const nameAr = (p.name_ar || "").toLowerCase();
      const barcode = (p.barcode || "").toLowerCase();
      const sku = (p.sku || "").toLowerCase();
      return (
        name.includes(searchLower) ||
        nameAr.includes(searchLower) ||
        barcode.includes(searchLower) ||
        sku.includes(searchLower)
      );
    });

    if (nameResults.length > 0) {
      setSearchedProduct(nameResults);
    } else {
      setSearchedProduct([]);
      toast.error(t("Product not found"));
    }
  };

  // Bulk delete
  const handleBulkDelete = async (selectedIds) => {
    if (!selectedIds?.length) return;
    setBulkDeleteIds(selectedIds);
  };

  const confirmBulkDelete = async () => {
    if (!bulkDeleteIds?.length) return;

    setBulkDeleting(true);

    try {
      await deleteData("/api/admin/product", { ids: bulkDeleteIds });
      refetch();
      toast.success(t("ProductsDeleted", { count: bulkDeleteIds.length }));
    } catch (err) {
      console.error("Bulk delete error:", err);
      toast.error(t("FailedToDeleteProducts"));

    } finally {
      setBulkDeleting(false);
      setBulkDeleteIds(null);
    }
  };

  const handleExport = (dataToExport) => {
    if (!dataToExport?.length) {
      toast.error(t("No data found"));
      return;
    }

    const worksheetData = dataToExport.map((product) => {
      const prices = product.prices || [];

      // Collect all codes from prices array + product-level code
      const allCodes = [
        ...(product.code ? [product.code] : []),
        ...prices.map((p) => p.code).filter(Boolean),
      ];
      const uniqueCodes = [...new Set(allCodes)];

      // Collect all variations across all price entries
      const allVariations = prices.flatMap((p) =>
        (p.variations || []).map((v) =>
          `${v.name}: ${v.options?.map((o) => o.name).join(", ") || ""}`
        )
      );
      const uniqueVariations = [...new Set(allVariations)];

      return {
        Name: product.name,
        Code: uniqueCodes.join(" | "),
        Category: product.categoryId?.[0]?.name || "",
        Brand: product.brandId?.name || "",
        Price: product.price,
        "Whole Price": product.whole_price || "",
        Stock: product.totalQuantity,
        Unit: product.unit || "",
        "Min Sale Qty": product.minimum_quantity_sale || 1,
        "Has Expiry": product.exp_ability ? "Yes" : "No",
        "Expiry Date": product.date_of_expiery
          ? new Date(product.date_of_expiery).toLocaleDateString("en-GB")
          : "",
        "Variable Price": product.different_price ? "Yes" : "No",
        Variations: uniqueVariations.join(" | "),
      };
    });


    const ws = XLSX.utils.json_to_sheet(worksheetData);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Products");

    XLSX.writeFile(wb, `products_${new Date().toISOString().slice(0, 10)}.xlsx`);
  };

  const handleImport = async (file) => {
    if (!file) return;

    if (!/\.(xlsx|xls)$/i.test(file.name)) {
      toast.error(t("ProductImportExcelOnly"));
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      toast.error(t("ProductImportFileTooLarge"));
      return;
    }

    const formData = new FormData();
    formData.append("file", file);
    formData.append("mode", "validate");
    formData.append("skipExisting", "true");

    setImportFile(file);
    setImporting(true);
    try {
      const response = await api.post("/api/admin/product/import", formData);
      setImportReview(response.data?.data || response.data);
    } catch (err) {
      const responseData = err.response?.data;
      if (responseData?.data) {
        setImportReview(responseData.data);
      } else {
        toast.error(responseData?.message || t("Import failed"));
        console.error("Product import validation failed:", err);
      }
    } finally {
      setImporting(false);
    }
  };

  const handleCommitImport = async () => {
    if (!importFile || !importReview?.valid) return;

    const formData = new FormData();
    formData.append("file", importFile);
    formData.append("mode", "commit");
    formData.append("skipExisting", "true");

    setImporting(true);
    try {
      const response = await api.post("/api/admin/product/import", formData);
      const result = response.data?.data || response.data;
      if (!response.data?.success || result?.valid === false) {
        setImportReview(result);
        return;
      }

      toast.success(t("Import successful"));
      setImportReview(null);
      setImportFile(null);
      refetch();
    } catch (err) {
      const responseData = err.response?.data;
      if (responseData?.data) {
        setImportReview(responseData.data);
      } else {
        toast.error(responseData?.message || t("Import failed"));
        console.error("Product import commit failed:", err);
      }
    } finally {
      setImporting(false);
    }
  };

  const downloadTemplate = async () => {
    try {
      const response = await api.get("/api/admin/product/import/template", {
        responseType: "blob",
      });
      const url = window.URL.createObjectURL(response.data);
      const link = document.createElement("a");
      link.href = url;
      link.download = "systego-products-import-template.xlsx";
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => window.URL.revokeObjectURL(url), 1000);
    } catch (err) {
      toast.error(err.response?.data?.message || t("ProductTemplateDownloadFailed"));
      console.error("Product import template download failed:", err);
    }
  };

  const formatDate = (dateString) => {
    if (!dateString) return "—";
    const date = new Date(dateString);
    return date.toLocaleDateString("en-GB", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });
  };

  const isExpiringSoon = (dateString) => {
    if (!dateString) return false;
    const expiryDate = new Date(dateString);
    const today = new Date();
    const daysUntilExpiry = Math.floor((expiryDate - today) / (1000 * 60 * 60 * 24));
    return daysUntilExpiry <= 30 && daysUntilExpiry >= 0;
  };

  const renderProductInfo = (item) => {
    // ✅ تأكد من وجود البيانات قبل الـ render
    if (!item) return "—";

    return (
      <div className="flex items-start gap-3">
        <div className="relative flex-shrink-0">
          <img
            src={getImageUrl(item.image)}
            alt={item.name || "Product"}
            className="h-16 w-16 object-cover rounded-lg border-2 border-gray-200"
          />
          {item.totalQuantity < 10 && (
            <span className="absolute -top-1 -right-1 bg-red-500 text-white text-[9px] font-bold px-1.5 py-0.5 rounded-full">
              {t("Low")}
            </span>
          )}
        </div>
        <div className="flex-1 min-w-0">
          <h3 className="font-semibold text-gray-900 text-sm mb-1.5 truncate">
            {item.name || "Unnamed Product"}
          </h3>
          <div className="space-y-1">
            <div className="flex items-center gap-1.5 text-xs">
              <span className="text-gray-500">{t("Category")}:</span>
              <span className="font-medium text-gray-700">
                {Array.isArray(item.categoryId)
                  ? item.categoryId[0]?.name || "—"
                  : item.categoryId?.name || "—"}
              </span>
            </div>
            <div className="flex items-center gap-1.5 text-xs">
              <span className="text-gray-500">{t("Brand")}:</span>
              <span className="font-medium text-gray-700">
                {item.brandId?.name || "—"}
              </span>
            </div>
            {(item.taxesId || item.taxId) && (
              <div className="flex items-center gap-1.5 text-xs">
                <span className="text-gray-500">{t("Tax", "الضريبة")}:</span>
                <span className="font-medium text-amber-700 bg-amber-50 px-1.5 py-0.5 rounded border border-amber-200 text-[11px]">
                  {typeof (item.taxesId || item.taxId) === "object"
                    ? (item.taxesId || item.taxId).name || (item.taxesId || item.taxId).ar_name
                    : taxesMap[item.taxesId || item.taxId] || (item.taxesId || item.taxId)}
                </span>
              </div>
            )}
          </div>
          <div className="mt-2 flex items-baseline gap-1">
            <span className="text-base font-bold text-red-600">
              {typeof item.price === "object" ? item.price.price : item.price || 0} {t("EGP")}
            </span>
            <span className="text-xs text-gray-500">/ {item.unit || "unit"}</span>
          </div>
        </div>
      </div>
    );
  };

  const renderInventory = (item) => {
    // ✅ تأكد من وجود البيانات
    if (!item) return "—";

    return (
      <div className="space-y-2">
        <div className="flex items-center gap-2">
          <span className="text-xs text-gray-500 w-16">{t("Stock")}:</span>
          <span
            className={`text-sm font-semibold ${(item.totalQuantity || 0) < 10
              ? "text-red-600"
              : (item.totalQuantity || 0) < 50
                ? "text-orange-600"
                : "text-green-600"
              }`}
          >
            {item.totalQuantity || 0}
          </span>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-xs text-gray-500 w-16">{t("MinSale")}:</span>
          <span
            className={`text-sm font-medium text-gray-700 ${isRTL ? "pr-6" : "pl-3"
              }`}
          >
            {item.minimum_quantity_sale ?? 1}
          </span>
        </div>
        {item.whole_price > 0 && (
          <div className="flex items-center gap-2">
            <span className="text-xs text-gray-500 w-16">{t("Wholesale")}:</span>
            <span className="text-sm font-medium text-gray-700">
              {item.whole_price} {t("EGP")}
            </span>
          </div>
        )}
      </div>
    );
  };

  const renderBadge = (value) => (
    <span
      className={`inline-flex items-center px-2.5 py-1 text-xs font-medium rounded-full ${value
        ? "bg-green-50 text-green-700 ring-1 ring-green-600/20"
        : "bg-gray-50 text-gray-600 ring-1 ring-gray-300/50"
        }`}
    >
      <span
        className={`h-1.5 w-1.5 rounded-full mr-1.5 ${value ? "bg-green-500" : "bg-gray-400"
          }`}
      />
      {value ? t("Yes") : t("No")}
    </span>
  );

  const renderExpiration = (item) => {
    if (!item.exp_ability) {
      return renderBadge(false);
    }

    return (
      <div className="space-y-1.5">
        {renderBadge(true)}
        {item.date_of_expiery && (
          <div className="flex items-center gap-1.5 text-xs">
            <span className="text-gray-500">{t("Expires")}:</span>
            <span
              className={`font-medium ${isExpiringSoon(item.date_of_expiery) ? "text-red-600" : "text-gray-700"
                }`}
            >
              {formatDate(item.date_of_expiery)}
            </span>
          </div>
        )}
      </div>
    );
  };

  const renderFeatures = (item) => {
    // ✅ تأكد من وجود البيانات
    if (!item) return "—";

    return (
      <div className="space-y-2">
        <div className="flex items-center gap-2">
          <span className="text-xs text-gray-500 w-20">{t("IMEI")}:</span>
          {renderBadge(item.product_has_imei)}
        </div>
        <div className="flex items-center gap-2">
          <span className="text-xs text-gray-500 w-20">{t("VarPrice")}:</span>
          {item.different_price ? (
            <button
              onClick={() => setPriceDialogProduct(item)}
              className="inline-flex items-center px-2.5 py-1 text-xs font-medium rounded-full bg-green-50 text-green-700 ring-1 ring-green-600/20 hover:bg-green-100 transition-colors"
            >
              <span className="h-1.5 w-1.5 rounded-full mr-1.5 bg-green-500" />
              {t("Yes")}
              <svg
                className="ml-1 h-3 w-3"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
                />
              </svg>
            </button>
          ) : (
            renderBadge(false)
          )}
        </div>
      </div>
    );
  };

  const columns = [
    {
      key: "name",
      header: t("ProductDetails"),
      filterable: false,
      render: (_, item) => renderProductInfo(item),
    },
    {
      key: "taxesId",
      header: t("Tax", "الضريبة"),
      filterable: true,
      render: (_, item) => {
        const tx = item.taxesId || item.taxId;
        if (!tx) return <span className="text-gray-400 text-xs">—</span>;
        const label =
          typeof tx === "object" ? tx.name || tx.ar_name : taxesMap[tx] || tx;
        return (
          <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-semibold bg-amber-50 text-amber-700 border border-amber-200">
            {label}
          </span>
        );
      },
    },
    {
      key: "inventory",
      header: t("Inventory"),
      filterable: false,
      render: (_, item) => renderInventory(item),
    },
    {
      key: "features",
      header: t("Features"),
      filterable: false,
      render: (_, item) => renderFeatures(item),
    },
    {
      key: "Is_Online",
      header: t("Is Online"),
      filterable: false,
      render: (value, item) => (
        <div className="flex items-center gap-2">
          <label className="relative inline-flex items-center cursor-pointer scale-90">
            <input
              type="checkbox"
              checked={value}
              onChange={() => handleOnlineToggle(item)}
              disabled={updatingId === item._id}
              className="sr-only peer"
            />
            <div className="w-11 h-6 bg-gray-200 peer-focus:ring-2 peer-focus:ring-primary/20 rounded-full peer peer-checked:after:translate-x-full rtl:peer-checked:after:-translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:start-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-green-500 shadow-sm"></div>
          </label>
          {/* إظهار مؤشر تحميل صغير بجانب المفتاح عند التحديث */}
          {updatingId === item._id && (
            <div className="w-4 h-4 border-2 border-primary border-t-transparent rounded-full animate-spin" />
          )}
        </div>
      ),
    },
  ];

  if (loading) return <Loader />;
  {
    error && !error.includes("404") && (
      <div className="mb-4 p-4 bg-red-50 text-red-600 rounded-lg border border-red-100">
        {t("Errorloadingproducts")}: {error}
      </div>
    )
  }

  return (
    <div className="p-3 sm:p-6 bg-gray-50 min-h-screen">
      <DataTable
        data={products}
        columns={columns}
        title={t("ProductManagement")}
        addButtonText={t("AddProduct")}
        onAdd={() => alert("Add new product clicked!")}
        onEdit={(item) => { }}
        onDelete={(item) => setDeleteTarget(item)}
        onBulkDelete={handleBulkDelete}
        onExport={handleExport}
        onImport={handleImport}
        importAccept=".xlsx,.xls"
        onSearchApi={handleSearchByCode}
        loading={loading || importing}
        downloadTemplate={downloadTemplate}
        addPath="add"
        editPath={(item) => `edit/${item._id}`}
        itemsPerPage={10}
        searchable={true}
        filterable={true}
        moduleName={AppModules.PRODUCT}
        onTrash={() => setIsTrashOpen(true)}
        filters={[
          { key: "categoryId", label: t("Category"), options: categoryOptions },
          { key: "brandId", label: t("Brand"), options: brandOptions },
          { key: "taxesId", label: t("Tax", "الضريبة"), options: taxOptions },
          { key: "product_has_imei", label: t("IMEI"), options: [{ label: t("Yes"), value: "true" }, { label: t("No"), value: "false" }] },
          { key: "different_price", label: t("VarPrice"), options: [{ label: t("Yes"), value: "true" }, { label: t("No"), value: "false" }] },
        ]}
      />

      {deleteTarget && (
        <DeleteDialog
          title={t("DeleteProduct")}
          message={t("DeleteProductMessage", { name: deleteTarget.name })}
          onConfirm={() => handleDelete(deleteTarget)}
          onCancel={() => setDeleteTarget(null)}
          loading={deleting}
        />
      )}

      {bulkDeleteIds && (
        <DeleteDialog
          title={t("DeleteMultipleProducts")}
          message={t("DeleteMultipleProducts", { count: bulkDeleteIds.length })}
          onConfirm={confirmBulkDelete}
          onCancel={() => setBulkDeleteIds(null)}
          loading={bulkDeleting}
        />
      )}

      {priceDialogProduct && (
        <VariablePricesDialog
          product={priceDialogProduct}
          onCancel={() => setPriceDialogProduct(null)}
        />
      )}

      {importReview && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="product-import-title"
            className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-xl bg-white p-5 shadow-xl"
          >
            <div className="mb-4 flex items-start justify-between gap-4">
              <div>
                <h2 id="product-import-title" className="text-xl font-semibold text-gray-900">
                  {t("ProductImportReview")}
                </h2>
                <p className="mt-1 break-all text-sm text-gray-500">{importFile?.name}</p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setImportReview(null);
                  setImportFile(null);
                }}
                disabled={importing}
                className="rounded-md px-2 py-1 text-gray-500 hover:bg-gray-100 disabled:opacity-50"
                aria-label={t("Close")}
              >
                ×
              </button>
            </div>

            <p className={`mb-4 rounded-lg p-3 text-sm ${importReview.valid ? "bg-green-50 text-green-800" : "bg-red-50 text-red-800"}`}>
              {importReview.message || (importReview.valid ? t("ProductImportValidationPassed") : t("ProductImportValidationFailed"))}
            </p>

            <div className="mb-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
              {[
                [t("Products"), importReview.total_products ?? 0],
                [t("Variations"), importReview.total_variations ?? 0],
                [t("Skipped"), importReview.skipped_count ?? importReview.skipped?.length ?? 0],
                [t("Errors"), importReview.error_count ?? importReview.errors?.length ?? 0],
              ].map(([label, value]) => (
                <div key={label} className="rounded-lg border border-gray-200 p-3">
                  <div className="text-xs text-gray-500">{label}</div>
                  <div className="mt-1 text-lg font-semibold text-gray-900">{value}</div>
                </div>
              ))}
            </div>

            {!!importReview.errors?.length && (
              <div className="mb-4">
                <h3 className="mb-2 font-semibold text-red-700">{t("Errors")}</h3>
                <ul className="space-y-2">
                  {importReview.errors.map((item, index) => (
                    <li key={`${item.sheet}-${item.row}-${index}`} className="rounded-lg bg-red-50 p-3 text-sm text-red-800">
                      <span className="font-semibold">{item.sheet} · {t("Row")} {item.row}</span>
                      {item.field && <span> · {item.field}</span>}
                      {item.product && <span> · {item.product}</span>}
                      <p className="mt-1">{item.message}</p>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {!!importReview.skipped?.length && (
              <div className="mb-4">
                <h3 className="mb-2 font-semibold text-amber-700">{t("Skipped")}</h3>
                <ul className="space-y-2">
                  {importReview.skipped.map((item, index) => (
                    <li key={`${item.sheet}-${item.row}-${index}`} className="rounded-lg bg-amber-50 p-3 text-sm text-amber-800">
                      <span className="font-semibold">{item.sheet} · {t("Row")} {item.row}</span>
                      {item.product && <span> · {item.product}</span>}
                      <p className="mt-1">{item.reason}</p>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <div className="mt-5 flex flex-wrap justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setImportReview(null);
                  setImportFile(null);
                }}
                disabled={importing}
                className="rounded-lg border border-gray-300 px-4 py-2 text-sm hover:bg-gray-50 disabled:opacity-50"
              >
                {t("Close")}
              </button>
              {importReview.valid && importReview.mode !== "commit" && (
                <button
                  type="button"
                  onClick={handleCommitImport}
                  disabled={importing}
                  className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-white hover:opacity-90 disabled:opacity-50"
                >
                  {importing ? t("Importing") : t("ProductImportCommit")}
                </button>
              )}
            </div>
          </section>
        </div>
      )}

      {/* Trash Modal */}
      <TrashModal
        isOpen={isTrashOpen}
        onClose={() => setIsTrashOpen(false)}
        title={isRTL ? "سلة محذوفات المنتجات" : "Product Trash"}
        type="product"
        trashEndpoint="/api/admin/product/trash"
        restoreEndpoint={(id) => `/api/admin/product/${id}/restore`}
        forceDeleteEndpoint={(id) => `/api/admin/product/${id}/force`}
        onItemRestored={() => refetch()}
      />
    </div>
  );
};

export default Product;