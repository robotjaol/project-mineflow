export function ModuleSkeleton({ variant = 'analytics' }: { variant?: 'analytics' | 'twin' }) {
  if (variant === 'twin') {
    return (
      <div
        role="status"
        aria-label="Loading 3D Digital Twin"
        className="w-full h-full bg-[#161618] relative overflow-hidden p-4"
      >
        <div className="h-9 w-72 rounded-[8px] dt-skeleton" />
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
          <div className="flex flex-col items-center gap-3">
            <div className="w-12 h-12 rounded-[10px] border border-[#3A3A3C] bg-[#1C1C1E] flex items-center justify-center">
              <div className="w-5 h-5 rounded-full border-2 border-[#3B82F6] border-t-transparent animate-spin" />
            </div>
            <div className="text-[12px] font-mono text-[#86868B]">Loading 3D terrain scene</div>
          </div>
        </div>
        <div className="absolute bottom-4 left-1/2 -translate-x-1/2 h-10 w-[560px] max-w-[92vw] rounded-[10px] dt-skeleton" />
      </div>
    );
  }

  return (
    <div role="status" aria-label="Loading module view" className="space-y-5">
      {/* PageHeader skeleton */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 pb-1">
        <div className="space-y-2">
          <div className="h-3 w-44 rounded mf-skeleton" />
          <div className="h-7 w-72 max-w-[80vw] rounded-md mf-skeleton" />
          <div className="h-3.5 w-[420px] max-w-[90vw] rounded mf-skeleton" />
        </div>
        <div className="flex items-center gap-2">
          <div className="h-8 w-28 rounded-[7px] mf-skeleton" />
          <div className="h-8 w-36 rounded-[7px] mf-skeleton" />
        </div>
      </div>

      {/* KPI Card Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        {[0, 1, 2, 3, 4].map((i) => (
          <div
            key={i}
            className={`bg-white border border-[#E5E5EA] rounded-[10px] p-4 space-y-2.5 ${
              i === 4 ? 'col-span-2 sm:col-span-1' : ''
            }`}
          >
            <div className="h-3 w-24 rounded mf-skeleton" />
            <div className="h-7 w-20 rounded-md mf-skeleton" />
            <div className="h-2.5 w-28 rounded mf-skeleton" />
          </div>
        ))}
      </div>

      {/* Chart Split */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        <div className="xl:col-span-7 bg-white border border-[#E5E5EA] rounded-[10px] p-5 space-y-4">
          <div className="space-y-1.5">
            <div className="h-4 w-48 rounded mf-skeleton" />
            <div className="h-3 w-72 max-w-full rounded mf-skeleton" />
          </div>
          <div className="h-[240px] w-full rounded-[8px] mf-skeleton" />
        </div>
        <div className="xl:col-span-5 bg-white border border-[#E5E5EA] rounded-[10px] p-5 space-y-4">
          <div className="space-y-1.5">
            <div className="h-4 w-40 rounded mf-skeleton" />
            <div className="h-3 w-56 max-w-full rounded mf-skeleton" />
          </div>
          <div className="h-[240px] w-full rounded-[8px] mf-skeleton" />
        </div>
      </div>

      {/* Table Card */}
      <div className="bg-white border border-[#E5E5EA] rounded-[10px] p-5 space-y-3">
        <div className="h-4 w-52 rounded mf-skeleton" />
        <div className="space-y-2 pt-1">
          {[0, 1, 2, 3].map((r) => (
            <div key={r} className="h-8 w-full rounded mf-skeleton" />
          ))}
        </div>
      </div>
    </div>
  );
}
