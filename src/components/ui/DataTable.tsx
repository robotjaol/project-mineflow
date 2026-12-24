import React, { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  Columns3,
  Download,
  Search,
} from 'lucide-react';
import { Button, EmptyState } from './Primitives';

export interface TableColumn<T extends Record<string, any>> {
  id?: string;
  accessorKey?: keyof T & string;
  header: string | (() => React.ReactNode);
  meta?: { align?: 'left' | 'right' };
  enableSorting?: boolean;
  enableHiding?: boolean;
  cell?: (ctx: {
    row: {
      original: T;
      id: string;
      getIsExpanded: () => boolean;
      toggleExpanded: () => void;
    };
  }) => React.ReactNode;
}

export interface DataTableProps<T extends Record<string, any>> {
  data: T[];
  columns: TableColumn<T>[];
  searchPlaceholder?: string;
  toolbarExtra?: React.ReactNode;
  renderSubComponent?: (row: T) => React.ReactNode;
  onRowClick?: (row: T) => void;
  selectedRowId?: string | null;
  getRowId?: (row: T) => string;
  pageSize?: number;
  dense?: boolean;
  onExportCsv?: () => void;
  emptyTitle?: string;
  emptyDescription?: string;
  initialSorting?: { id: string; desc: boolean }[];
}

export function DataTable<T extends Record<string, any>>({
  data,
  columns,
  searchPlaceholder = 'Search records...',
  toolbarExtra,
  renderSubComponent,
  onRowClick,
  selectedRowId,
  getRowId,
  pageSize = 12,
  dense = false,
  onExportCsv,
  emptyTitle = 'No matching records',
  emptyDescription = 'Adjust your search query or active filters to view dataset entries.',
  initialSorting = [],
}: DataTableProps<T>) {
  const [sortCol, setSortCol] = useState<string | null>(initialSorting[0]?.id ?? null);
  const [sortDesc, setSortDesc] = useState<boolean>(initialSorting[0]?.desc ?? false);
  const [globalFilter, setGlobalFilter] = useState<string>('');
  const [hiddenCols, setHiddenCols] = useState<Record<string, boolean>>({});
  const [expandedRows, setExpandedRows] = useState<Record<string, boolean>>({});
  const [colMenuOpen, setColMenuOpen] = useState<boolean>(false);
  const [compactMode, setCompactMode] = useState<boolean>(dense);
  const [pageIndex, setPageIndex] = useState<number>(0);

  const resolvedColumns = useMemo(
    () =>
      columns.map((col, idx) => ({
        ...col,
        colId: col.id ?? col.accessorKey ?? `col-${idx}`,
      })),
    [columns],
  );

  const visibleColumns = useMemo(
    () => resolvedColumns.filter((c) => !hiddenCols[c.colId]),
    [resolvedColumns, hiddenCols],
  );

  const hideableCols = useMemo(
    () => resolvedColumns.filter((c) => c.enableHiding !== false && typeof c.header === 'string'),
    [resolvedColumns],
  );

  const filteredData = useMemo(() => {
    const q = globalFilter.trim().toLowerCase();
    if (!q) return data;
    return data.filter((row) =>
      Object.values(row).some((val) => {
        if (val === null || val === undefined || typeof val === 'object') return false;
        return String(val).toLowerCase().includes(q);
      }),
    );
  }, [data, globalFilter]);

  const sortedData = useMemo(() => {
    if (!sortCol) return filteredData;
    const col = resolvedColumns.find((c) => c.colId === sortCol || c.accessorKey === sortCol);
    const key = col?.accessorKey ?? sortCol;
    const copy = [...filteredData];
    copy.sort((a, b) => {
      const va = a[key];
      const vb = b[key];
      if (va === vb) return 0;
      if (va === null || va === undefined) return 1;
      if (vb === null || vb === undefined) return -1;
      let cmp = 0;
      if (typeof va === 'number' && typeof vb === 'number') {
        cmp = va - vb;
      } else {
        cmp = String(va).localeCompare(String(vb), undefined, { numeric: true });
      }
      return sortDesc ? -cmp : cmp;
    });
    return copy;
  }, [filteredData, sortCol, sortDesc, resolvedColumns]);

  const pageCount = Math.max(1, Math.ceil(sortedData.length / pageSize));
  const safePageIndex = Math.min(pageIndex, pageCount - 1);
  const pageRows = useMemo(
    () => sortedData.slice(safePageIndex * pageSize, (safePageIndex + 1) * pageSize),
    [sortedData, safePageIndex, pageSize],
  );

  const toggleSort = (colId: string) => {
    if (sortCol !== colId) {
      setSortCol(colId);
      setSortDesc(false);
    } else if (!sortDesc) {
      setSortDesc(true);
    } else {
      setSortCol(null);
      setSortDesc(false);
    }
    setPageIndex(0);
  };

  const toggleExpanded = (rowId: string) => {
    setExpandedRows((prev) => ({ ...prev, [rowId]: !prev[rowId] }));
  };

  return (
    <div className="bg-white border border-[#E4E9EF] rounded-[10px] overflow-hidden">
      {/* Toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 px-4 py-3 border-b border-[#E4E9EF]">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <div className="relative w-full sm:w-[240px]">
            <Search className="w-3.5 h-3.5 text-[#8B96A3] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={globalFilter}
              onChange={(e) => {
                setGlobalFilter(e.target.value);
                setPageIndex(0);
              }}
              placeholder={searchPlaceholder}
              aria-label={searchPlaceholder}
              className="w-full h-8 pl-8 pr-3 text-[12.5px] bg-[#F5F7FA] border border-[#E4E9EF] rounded-[7px] text-[#17212B] placeholder:text-[#8B96A3] focus:outline-none focus:border-[#2563EB] focus:bg-white transition-colors"
            />
          </div>
          {toolbarExtra}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <span className="text-[11.5px] font-mono tabular-nums text-[#8B96A3] mr-1 hidden md:inline">
            {sortedData.length} rows
          </span>
          <Button
            size="xs"
            variant="ghost"
            onClick={() => setCompactMode((v) => !v)}
            title="Toggle row density"
          >
            {compactMode ? 'Compact' : 'Standard'}
          </Button>
          {hideableCols.length > 0 && (
            <div className="relative">
              <Button
                size="xs"
                variant="secondary"
                onClick={() => setColMenuOpen((o) => !o)}
                ariaLabel="Configure columns"
              >
                <Columns3 className="w-3.5 h-3.5 text-[#647181]" />
                <span>Columns</span>
              </Button>
              {colMenuOpen && (
                <>
                  <div className="fixed inset-0 z-20" onClick={() => setColMenuOpen(false)} />
                  <div className="absolute right-0 mt-1.5 z-30 w-48 bg-white border border-[#E4E9EF] rounded-[9px] shadow-lg py-1.5">
                    {hideableCols.map((col) => (
                      <label
                        key={col.colId}
                        className="flex items-center gap-2 px-3 py-1.5 text-[12px] text-[#17212B] hover:bg-[#F5F7FA] cursor-pointer"
                      >
                        <input
                          type="checkbox"
                          checked={!hiddenCols[col.colId]}
                          onChange={() =>
                            setHiddenCols((prev) => ({ ...prev, [col.colId]: !prev[col.colId] }))
                          }
                          className="rounded border-[#CBD5E1] text-[#2563EB] focus:ring-[#2563EB]"
                        />
                        <span className="truncate">{String(col.header)}</span>
                      </label>
                    ))}
                  </div>
                </>
              )}
            </div>
          )}
          {onExportCsv && (
            <Button size="xs" variant="secondary" onClick={onExportCsv}>
              <Download className="w-3.5 h-3.5 text-[#647181]" />
              <span>Export CSV</span>
            </Button>
          )}
        </div>
      </div>

      {/* Table viewport */}
      {sortedData.length === 0 ? (
        <div className="p-6">
          <EmptyState
            title={emptyTitle}
            description={emptyDescription}
            action={
              globalFilter ? (
                <Button size="xs" onClick={() => setGlobalFilter('')}>
                  Clear search
                </Button>
              ) : undefined
            }
          />
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left min-w-[680px]">
            <thead className="bg-[#F8FAFC] border-b border-[#E4E9EF] sticky top-0 z-10">
              <tr>
                {visibleColumns.map((col) => {
                  const canSort = col.enableSorting !== false && Boolean(col.accessorKey);
                  const isSorted = sortCol === col.colId || sortCol === col.accessorKey;
                  const align = col.meta?.align;
                  return (
                    <th
                      key={col.colId}
                      className={`px-3.5 h-9 text-[11.5px] font-medium text-[#647181] whitespace-nowrap select-none ${
                        align === 'right' ? 'text-right' : 'text-left'
                      }`}
                    >
                      {canSort ? (
                        <button
                          type="button"
                          onClick={() => toggleSort(col.accessorKey ?? col.colId)}
                          className={`inline-flex items-center gap-1 hover:text-[#17212B] transition-colors cursor-pointer ${
                            align === 'right' ? 'flex-row-reverse' : ''
                          }`}
                        >
                          <span>{typeof col.header === 'function' ? col.header() : col.header}</span>
                          {isSorted ? (
                            sortDesc ? (
                              <ArrowDown className="w-3 h-3 text-[#2563EB]" />
                            ) : (
                              <ArrowUp className="w-3 h-3 text-[#2563EB]" />
                            )
                          ) : (
                            <ArrowUpDown className="w-3 h-3 text-[#C2CCD8]" />
                          )}
                        </button>
                      ) : typeof col.header === 'function' ? (
                        col.header()
                      ) : (
                        col.header
                      )}
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EEF2F6]">
              {pageRows.map((item, idx) => {
                const rowId = getRowId ? getRowId(item) : String((item as Record<string, unknown>).id ?? `${safePageIndex}-${idx}`);
                const isSelected = Boolean(selectedRowId && selectedRowId === rowId);
                const isExpanded = Boolean(expandedRows[rowId]);
                const rowCtx = {
                  original: item,
                  id: rowId,
                  getIsExpanded: () => isExpanded,
                  toggleExpanded: () => toggleExpanded(rowId),
                };
                return (
                  <React.Fragment key={rowId}>
                    <tr
                      onClick={onRowClick ? () => onRowClick(item) : undefined}
                      className={`transition-colors ${compactMode ? 'h-8' : 'h-10'} ${
                        isSelected ? 'bg-[#2563EB]/[0.06]' : 'hover:bg-[#F5F7FA]'
                      } ${onRowClick ? 'cursor-pointer' : ''}`}
                    >
                      {visibleColumns.map((col) => {
                        const align = col.meta?.align;
                        const content = col.cell
                          ? col.cell({ row: rowCtx })
                          : col.accessorKey
                            ? String(item[col.accessorKey] ?? '')
                            : '';
                        return (
                          <td
                            key={col.colId}
                            className={`px-3.5 text-[12.5px] text-[#17212B] whitespace-nowrap ${
                              align === 'right' ? 'text-right font-mono tabular-nums' : ''
                            }`}
                          >
                            {content}
                          </td>
                        );
                      })}
                    </tr>
                    {isExpanded && renderSubComponent && (
                      <tr className="bg-[#F8FAFC]">
                        <td
                          colSpan={visibleColumns.length}
                          className="px-4 py-3 border-t border-[#EEF2F6]"
                        >
                          {renderSubComponent(item)}
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Pagination */}
      {pageCount > 1 && (
        <div className="flex items-center justify-between px-4 py-2.5 border-t border-[#E4E9EF] bg-[#FAFBFD] text-[12px] text-[#647181]">
          <span className="font-mono tabular-nums">
            Page {safePageIndex + 1} of {pageCount} · {sortedData.length} records
          </span>
          <div className="flex items-center gap-1.5">
            <Button
              size="xs"
              variant="secondary"
              disabled={safePageIndex <= 0}
              onClick={() => setPageIndex((p) => Math.max(0, p - 1))}
              ariaLabel="Previous page"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
              <span>Prev</span>
            </Button>
            <Button
              size="xs"
              variant="secondary"
              disabled={safePageIndex >= pageCount - 1}
              onClick={() => setPageIndex((p) => Math.min(pageCount - 1, p + 1))}
              ariaLabel="Next page"
            >
              <span>Next</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
