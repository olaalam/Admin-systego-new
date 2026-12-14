import React, { useState, useMemo } from "react";
import {
  Search,
  Plus,
  Edit,
  Trash2,
  ChevronLeft,
  ChevronRight,
  Download,
  Upload,
  FileDown,
  X,
} from "lucide-react";
import { useNavigate, useLocation } from "react-router-dom";
import SmartSearch from "@/components/SmartSearch";
import { useTranslation } from "react-i18next";
import { hasPermission, isSuperAdminUser } from "@/lib/checkPermission";
import { AppModules } from "@/config/modules";
import SearchableSelect from "./SearchableSelect";

export default function DataTable({
  data = [],
  columns = [],
  title = "Data Table",
  onAdd = null,
  onEdit = null,
  onDelete = null,
  onBulkDelete = null,
  addPath = null,
  editPath = null,
  itemsPerPage = 10,
  searchable = true,
  filterable = true,
  filters = [], // [{ key, label, options: [{ label, value }] }]
  addButtonText = "Add New",
  className = "",
  showActions = true,
  onSearchApi = null,
  onExport = null,
  onImport = null,
  importAccept = ".xlsx,.xls,.csv",
  downloadTemplate = null,
  onRowClick = null,
  moduleName = null,
  headerExtra = null,
  onExportPdf = null,
  extraActions = null,
  onTrash = null,
  trashCount = null,
  paginationConfig = null,
}) {
  const [currentPage, setCurrentPage] = useState(1);
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedFilters, setSelectedFilters] = useState({});
  const [selectedCustomFilters, setSelectedCustomFilters] = useState({});
  const [itemsPerPageState, setItemsPerPageState] = useState(itemsPerPage);
  const [selectedRows, setSelectedRows] = useState(new Set());
  const navigate = useNavigate();
  const location = useLocation();
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  const safeData = Array.isArray(data) ? data : [];

  // Helper to resolve dot-notation key paths (e.g. "categoryId._id")
  const getNestedValue = (obj, keyPath) => {
    if (!obj || !keyPath) return undefined;
    return keyPath.split(".").reduce((acc, k) => (acc != null ? acc[k] : undefined), obj);
  };

  // Permission Checks
  // 🔐 لو الصفحة مش محددة moduleName، يبقى مفيش صلاحية ضمنية:
  // السوبر أدمن بس هو اللي يشوف الأزرار، وأي مستخدم تاني (View only) متظهرلوش.
  const canAdd = moduleName ? hasPermission(moduleName, "add") : isSuperAdminUser();
  const canEdit = moduleName ? hasPermission(moduleName, "edit") : isSuperAdminUser();
  const canDelete = moduleName ? hasPermission(moduleName, "delete") : isSuperAdminUser();
  const canView = moduleName ? hasPermission(moduleName, "view") : isSuperAdminUser();

  // ✅ FIX: لو في onSearchApi، متفلترش local
  const filteredData = useMemo(() => {
    let filtered = [...safeData];

    // ✅ امنع الـ local search لو في API search
    if (searchTerm && !onSearchApi) {
      filtered = filtered.filter((item) =>
        Object.values(item).some((value) => {
          if (typeof value === "object" && value !== null) {
            return value.name?.toLowerCase().includes(searchTerm.toLowerCase());
          }
          return value
            ?.toString()
            .toLowerCase()
            .includes(searchTerm.toLowerCase());
        })
      );
    }

    // Apply column filters
    Object.entries(selectedFilters).forEach(([key, value]) => {
      if (value) {
        filtered = filtered.filter((item) => {
          const fieldValue = item[key];
          if (typeof fieldValue === "object" && fieldValue !== null) {
            return fieldValue.name === value;
          }
          return fieldValue === value;
        });
      }
    });

    // Apply external custom filters
    Object.entries(selectedCustomFilters).forEach(([key, value]) => {
      if (value !== "" && value !== null && value !== undefined) {
        filtered = filtered.filter((item) => {
          const fieldValue = getNestedValue(item, key);
          // Support array fields (e.g. categoryId is an array)
          if (Array.isArray(fieldValue)) {
            return fieldValue.some(
              (v) => String(v?._id || v) === String(value) || String(v?.name || v) === String(value)
            );
          }
          if (typeof fieldValue === "object" && fieldValue !== null) {
            return String(fieldValue._id || fieldValue.name) === String(value);
          }
          return String(fieldValue) === String(value);
        });
      }
    });

    return filtered;
  }, [safeData, searchTerm, selectedFilters, selectedCustomFilters, onSearchApi]);

  const isServerPagination = Boolean(paginationConfig);
  const activePage = isServerPagination
    ? Number(paginationConfig.page || 1)
    : currentPage;
  const activeLimit = isServerPagination
    ? Number(paginationConfig.limit || itemsPerPageState)
    : itemsPerPageState;
  const activeTotal = isServerPagination
    ? Number(paginationConfig.total ?? safeData.length)
    : filteredData.length;
  const totalPages = isServerPagination
    ? Number(
        paginationConfig.pages ||
          Math.ceil(activeTotal / (activeLimit || 20)) ||
          1,
      )
    : Math.ceil(filteredData.length / itemsPerPageState);

  const startIndex = (activePage - 1) * activeLimit;
  const endIndex = startIndex + activeLimit;
  const currentData = isServerPagination
    ? filteredData
    : filteredData.slice(startIndex, endIndex);

  const handlePageChange = (newPage) => {
    if (isServerPagination) {
      paginationConfig.onPageChange?.(newPage);
    } else {
      setCurrentPage(newPage);
    }
  };

  // Selection helpers
  const toggleRow = (id) => {
    setSelectedRows((prev) => {
      const newSet = new Set(prev);
      if (newSet.has(id)) {
        newSet.delete(id);
      } else {
        newSet.add(id);
      }
      return newSet;
    });
  };

  const toggleSelectAllCurrentPage = () => {
    if (selectedRows.size === currentData.length && currentData.length > 0) {
      setSelectedRows(new Set());
    } else {
      const pageIds = currentData
        .map((item) => item.id || item._id)
        .filter(Boolean);
      setSelectedRows(new Set(pageIds));
    }
  };

  const clearAllSelection = () => {
    setSelectedRows(new Set());
  };

  const allSelectedInCurrentPage =
    currentData.length > 0 &&
    currentData.every((item) => selectedRows.has(item.id || item._id));

  const getFilterOptions = (columnKey) => {
    const values = safeData
      .map((item) => {
        const value = item[columnKey];
        if (typeof value === "object" && value !== null) {
          return value.name;
        }
        return value;
      })
      .filter(Boolean);
    return [...new Set(values)];
  };

  const highlightedId = useMemo(() => {
    const params = new URLSearchParams(location.search);
    return params.get("highlight") || "";
  }, [location.search]);

  const handleFilterChange = (columnKey, value) => {
    setSelectedFilters((prev) => ({
      ...prev,
      [columnKey]: value,
    }));
    setCurrentPage(1);
  };

  const resetFilters = () => {
    setSelectedFilters({});
    setSelectedCustomFilters({});
    setSearchTerm("");
    setCurrentPage(1);
    clearAllSelection();
    // ✅ امسح الـ search من الـ API
    if (onSearchApi) {
      onSearchApi("");
    }
  };

  React.useEffect(() => {
    if (!highlightedId) return;

    const timer = window.setTimeout(() => {
      const element = document.getElementById(`row-${highlightedId}`);
      if (element) {
        element.scrollIntoView({ behavior: "smooth", block: "center" });
        element.classList.add(
          "bg-red-50",
          "border",
          "border-red-200",
          "shadow-sm",
          "ring-2",
          "ring-red-300"
        );
      }
    }, 250);

    return () => window.clearTimeout(timer);
  }, [highlightedId]);

  return (
    <div className={className}>
      {/* Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center mb-4 sm:mb-6 gap-3 sm:gap-4">
        <div className="flex flex-wrap items-center gap-2 sm:gap-4 w-full sm:w-auto justify-between sm:justify-start">
          <h2 className="text-xl sm:text-2xl font-semibold text-gray-800">{title}</h2>
          {headerExtra}
        </div>

        <div className="flex flex-wrap gap-2 sm:gap-3 items-center w-full sm:w-auto">
          <div className="flex flex-wrap gap-1.5 sm:gap-2 w-full sm:w-auto">
            {downloadTemplate && canView && (
              <button
                onClick={() => {
                  if (typeof downloadTemplate === "function") {
                    downloadTemplate();
                  } else {
                    window.location.href = downloadTemplate;
                  }
                }}
                className="flex items-center gap-1.5 px-3 py-2 text-sm border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors"
                title="Download Template"
              >
                <FileDown size={16} />
                <span className="hidden sm:inline">{t("Template")}</span>
              </button>
            )}

            {onImport && canAdd && (
              <label className="flex items-center gap-1.5 px-3 py-2 text-sm border border-gray-300 rounded-lg hover:bg-gray-50 cursor-pointer transition-colors">
                <Upload size={16} />
                <span className="hidden sm:inline">{t("Import")}</span>
                <input
                  type="file"
                  accept={importAccept}
                  className="hidden"
                  onChange={(e) => {
                    if (e.target.files?.[0]) {
                      onImport(e.target.files[0]);
                      e.target.value = "";
                    }
                  }}
                />
              </label>
            )}
            {/* زر تصدير PDF */}
            {onExportPdf && canView && (
              <button
                onClick={() => onExportPdf(filteredData)}
                className="flex items-center gap-1.5 px-3 py-2 text-sm border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors text-red-600"
                title="Export to PDF"
              >
                <FileDown size={16} />
                <span className="hidden sm:inline">{t("PDF")}</span>
              </button>
            )}

            {onExport && canView && (
              <button
                onClick={() => onExport(filteredData)}
                className="flex items-center gap-1.5 px-3 py-2 text-sm border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors"
                title="Export to Excel"
              >
                <Download size={16} />
                <span className="hidden sm:inline">{t("Export")}</span>
              </button>
            )}

            {onTrash && canDelete && (
              <button
                type="button"
                onClick={onTrash}
                className="flex items-center gap-1.5 px-3 py-2 text-sm border border-red-200 bg-red-50 text-red-600 rounded-lg hover:bg-red-100 hover:border-red-300 transition-colors font-medium shadow-xs"
                title={t("Trash", "سلة المحذوفات")}
              >
                <Trash2 size={16} />
                <span className="hidden sm:inline">{t("Trash", "سلة المحذوفات")}</span>
                {typeof trashCount === "number" && trashCount > 0 && (
                  <span className="px-1.5 py-0.5 bg-red-600 text-white text-[11px] font-bold rounded-full leading-none">
                    {trashCount}
                  </span>
                )}
              </button>
            )}
          </div>

          {onAdd && canAdd && (
            <button
              onClick={() => {
                if (addPath) navigate(addPath);
                else onAdd();
              }}
              className="bg-primary hover:bg-red-700 text-white px-4 py-2 rounded-lg flex items-center gap-2 transition-colors"
            >
              <Plus size={20} />
              {addButtonText}
            </button>
          )}
        </div>
      </div>

      {/* Search and Filters */}
      <div className="bg-white rounded-lg shadow-sm p-3 sm:p-4 mb-4">
        <div className="flex flex-wrap gap-2.5 sm:gap-3 items-center">
          {searchable && (
            <div className="w-full sm:flex-1 sm:min-w-64">
              <SmartSearch
                value={searchTerm}
                onChange={(val) => {
                  setSearchTerm(val);
                  setCurrentPage(1);

                  // ✅ لو مسح السيرش، يرجع كل البرودكت
                  if (onSearchApi && (!val || val.trim() === "")) {
                    onSearchApi("");
                  }
                }}
                onSearch={onSearchApi ? (val) => {
                  if (val && val.trim() !== "") {
                    onSearchApi(val);
                  }
                } : undefined}
              />
            </div>
          )}

          {filterable &&
            columns
              .filter((col) => col.filterable)
              .map((column) => {
                const options = getFilterOptions(column.key);
                return (
                  <select
                    key={column.key}
                    value={selectedFilters[column.key] || ""}
                    onChange={(e) =>
                      handleFilterChange(column.key, e.target.value)
                    }
                    disabled={options.length === 0}
                    className="px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-red-500 focus:border-transparent disabled:bg-gray-100 disabled:cursor-not-allowed text-sm"
                  >
                    <option value="">
                      {t("dataTable.all")} {column.header}
                    </option>
                    {options.map((option) => (
                      <option key={option} value={option}>
                        {option}
                      </option>
                    ))}
                  </select>
                );
              })}

          <select
            value={itemsPerPageState}
            onChange={(e) => {
              setItemsPerPageState(Number(e.target.value));
              setCurrentPage(1);
            }}
            className="px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-red-500 focus:border-transparent text-sm"
          >
            <option value={10}>10 {t("dataTable.perPage")}</option>
            <option value={20}>20 {t("dataTable.perPage")}</option>
            <option value={50}>50 {t("dataTable.perPage")}</option>
            <option value={100}>100 {t("dataTable.perPage")}</option>
          </select>

          {/* External custom filters (passed via filters prop) */}

          {filterable && filters.map((filterConfig) => (
            <SearchableSelect
              key={filterConfig.key}
              label={`${t("dataTable.all")} ${filterConfig.label}`}
              placeholder={t("Search...")}
              options={filterConfig.options}
              value={selectedCustomFilters[filterConfig.key] || ""}
              onChange={(val) => {
                setSelectedCustomFilters((prev) => ({
                  ...prev,
                  [filterConfig.key]: val,
                }));
                setCurrentPage(1);
              }}
            />
          ))}

          {(searchTerm || Object.values(selectedFilters).some((v) => v) || Object.values(selectedCustomFilters).some((v) => v)) && (
            <button
              onClick={resetFilters}
              className="px-4 py-2 text-sm text-red-600 hover:text-red-800 font-medium"
            >
              {t("dataTable.reset")}
            </button>
          )}

          {selectedRows.size > 0 && (
            <div className="flex items-center gap-4 ml-auto sm:ml-0">
              <span className="text-sm text-gray-600 whitespace-nowrap">
                {selectedRows.size} {t("selected")}
              </span>

              {onBulkDelete && canDelete && (
                <button
                  onClick={() => {
                    onBulkDelete(Array.from(selectedRows));
                    clearAllSelection();
                  }}
                  className="text-red-600 hover:text-red-800 text-sm font-medium"
                >
                  {t("DeleteSelected")}
                </button>
              )}

              <button
                onClick={clearAllSelection}
                className="flex items-center gap-1 text-gray-600 hover:text-gray-900 text-sm"
              >
                <X size={16} />
                {t("Clear")}
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Table */}
      <div className="bg-white rounded-lg shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="bg-gray-50 border-b border-gray-200">
              <tr>
                <th className="w-12 px-4 py-3">
                  <input
                    type="checkbox"
                    checked={allSelectedInCurrentPage}
                    onChange={toggleSelectAllCurrentPage}
                    className="h-4 w-4 rounded border-gray-300 text-red-600 focus:ring-red-500"
                  />
                </th>

                {columns.map((column) => (
                  <th
                    key={column.key}
                    className={`px-6 py-3  
                                          ${lang === "ar" ? " text-right" : " text-left"}
 text-xs font-medium text-gray-500 uppercase tracking-wider`}
                  >
                    {column.header}
                  </th>
                ))}

                {showActions && (onEdit || onDelete || extraActions) && (
                  <th className={`px-6 py-3  ${lang === "ar" ? " text-right" : " text-left"} text-xs  font-medium text-gray-500 uppercase tracking-wider`}>
                    {(onEdit && canEdit) || (onDelete && canDelete) || extraActions ? t("dataTable.actions") : ""}
                  </th>
                )}
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-gray-200">
              {currentData.length > 0 ? (
                currentData.map((item, index) => {
                  const itemId = item.id || item._id;
                  const isSelected = selectedRows.has(itemId);

                  return (
                    <tr
                      id={`row-${itemId || index}`}
                      key={itemId || index}
                      onClick={() => onRowClick && onRowClick(item)}
                      className={`hover:bg-gray-50 transition-colors ${isSelected ? "bg-red-50" : ""} ${
                        highlightedId && String(itemId) === String(highlightedId)
                          ? "bg-red-50 border border-red-200 shadow-sm ring-2 ring-red-300"
                          : ""
                      } ${onRowClick ? "cursor-pointer" : ""}`}
                    >
                      <td className="px-4 py-4" onClick={(e) => e.stopPropagation()}>
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => toggleRow(itemId)}
                          className="h-4 w-4 rounded border-gray-300 text-red-600 focus:ring-red-500"
                        />
                      </td>

                      {columns.map((column) => (
                        <td
                          key={column.key}
                          className="px-6 py-4 whitespace-nowrap text-sm text-gray-900"
                        >
                          {column.render
                            ? column.render(item[column.key], item)
                            : (() => {
                              const value = item[column.key];
                              // ✅ تأكد من عدم عرض objects مباشرة
                              if (value === null || value === undefined)
                                return "—";
                              if (typeof value === "object") {
                                return (
                                  value.name ||
                                  JSON.stringify(value).slice(0, 50) + "..."
                                );
                              }
                              return String(value);
                            })()}
                        </td>
                      ))}

                      {showActions && (onEdit || onDelete || extraActions) && (
                        <td className="px-6 py-4 whitespace-nowrap text-sm" onClick={(e) => e.stopPropagation()}>
                          <div className="flex items-center gap-2">
                            {extraActions && extraActions(item)}
                            {onEdit && canEdit && (
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  if (editPath) {
                                    const path =
                                      typeof editPath === "function"
                                        ? editPath(item)
                                        : editPath;
                                    navigate(path);
                                  } else if (onEdit) {
                                    onEdit(item);
                                  }
                                }}
                                className="text-gray-600 hover:text-gray-800 p-2 hover:bg-gray-50 rounded transition-colors"
                                title="Edit"
                              >
                                <Edit size={16} />
                              </button>
                            )}
                            {onDelete && canDelete && (
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onDelete(item);
                                }}
                                className="text-red-600 hover:text-red-800 p-2 hover:bg-red-50 rounded transition-colors"
                                title="Delete"
                              >
                                <Trash2 size={16} />
                              </button>
                            )}
                          </div>
                        </td>
                      )}
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan={columns.length + 2} className="px-6 py-16 text-center">
                    <div className="flex flex-col items-center justify-center space-y-3">
                      <svg className="w-16 h-16 text-gray-300" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                        <path strokeLinecap="round" strokeLinejoin="round" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                      </svg>
                      <p className="text-gray-500 font-medium text-lg">
                        {t("dataTable.noData")}
                      </p>

                      {/* ✅ التعديل هنا: شلنا شروط البحث عشان الزرار يظهر دايماً لو مفيش داتا */}
                      {onAdd && canAdd && (
                        <button
                          onClick={() => {
                            if (addPath) navigate(addPath);
                            else onAdd();
                          }}
                          className="mt-2 text-red-600 hover:text-red-700 font-medium text-sm hover:underline"
                        >
                          {t("dataTable.addFirstItem")}
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        {(totalPages > 1 || (isServerPagination && activeTotal > 0)) && (
          <div className="px-6 py-4 border-t border-gray-200 bg-gray-50">
            <div className="flex items-center justify-between flex-wrap gap-3">
              <div className="text-sm text-gray-600">
                {t("dataTable.showing")}{" "}
                <span className="font-medium">
                  {activeTotal === 0 ? 0 : startIndex + 1}
                </span>{" "}
                {t("dataTable.to")}{" "}
                <span className="font-medium">
                  {Math.min(endIndex, activeTotal)}
                </span>{" "}
                {t("dataTable.of")}{" "}
                <span className="font-medium">{activeTotal}</span>{" "}
                {t("dataTable.results")}
              </div>
              {totalPages > 1 && (
                <div className="flex items-center gap-2">
                  <button
                    onClick={() =>
                      handlePageChange(Math.max(activePage - 1, 1))
                    }
                    disabled={activePage === 1}
                    className="p-2 rounded-lg border border-gray-300 bg-white text-gray-600 hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                  >
                    <ChevronLeft size={16} />
                  </button>
                  <div className="flex items-center gap-1">
                    {Array.from(
                      { length: Math.min(5, totalPages) },
                      (_, i) => {
                        let pageNum;
                        if (totalPages <= 5) {
                          pageNum = i + 1;
                        } else if (activePage <= 3) {
                          pageNum = i + 1;
                        } else if (activePage >= totalPages - 2) {
                          pageNum = totalPages - 4 + i;
                        } else {
                          pageNum = activePage - 2 + i;
                        }
                        return (
                          <button
                            key={pageNum}
                            onClick={() => handlePageChange(pageNum)}
                            className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-colors ${
                              activePage === pageNum
                                ? "bg-primary text-white"
                                : "bg-white text-gray-600 hover:bg-gray-100 border border-gray-300"
                            }`}
                          >
                            {pageNum}
                          </button>
                        );
                      },
                    )}
                  </div>
                  <button
                    onClick={() =>
                      handlePageChange(Math.min(activePage + 1, totalPages))
                    }
                    disabled={activePage === totalPages}
                    className="p-2 rounded-lg border border-gray-300 bg-white text-gray-600 hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                  >
                    <ChevronRight size={16} />
                  </button>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
