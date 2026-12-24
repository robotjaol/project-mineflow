import { Download, Printer } from 'lucide-react';
import { useMine } from '../../context/MineContext';
import { downloadTextFile } from '../../simulation/engine';
import { Button, Modal } from './Primitives';

export function ShiftReportModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const {
    selectedSite,
    config,
    snapshot,
    optimization,
    appliedOptimized,
    alerts,
    environmentMode,
    pushToast,
  } = useMine();

  const generatedStamp = '2026-12-24 01:05';

  const handlePrint = () => {
    window.print();
  };

  const handleExportJson = () => {
    const payload = {
      platform: 'MineFlow Intelligence',
      disclaimer:
        'Independent engineering simulation using synthetic data. Not an official Petrosea product.',
      generatedAt: generatedStamp,
      site: selectedSite,
      pitCode: config.pitCode,
      environmentMode,
      allocationMode: appliedOptimized ? 'Optimized' : 'Baseline',
      snapshot,
      optimizationDelta: {
        productionPct: optimization.deltaProductionPct,
        cycleTimePct: optimization.deltaCycleTimePct,
        waitTimePct: optimization.deltaWaitTimePct,
        fuelPerTonnePct: optimization.deltaFuelPerTonnePct,
        costPerTonnePct: optimization.deltaCostPerTonnePct,
      },
      allocations: optimization.allocations,
      activeAlerts: alerts.filter((a) => !a.acknowledged),
    };
    downloadTextFile(
      `mineflow-shift-report-${config.pitCode.toLowerCase()}.json`,
      JSON.stringify(payload, null, 2),
      'application/json;charset=utf-8;',
    );
    pushToast('success', 'Report exported', 'Structured JSON shift summary downloaded.');
  };

  const activeAlerts = alerts.filter((a) => !a.acknowledged);

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Shift Operations Report"
      subtitle="Print-ready engineering summary synthesized from the live simulation state."
      widthClass="max-w-[760px]"
    >
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-end gap-2 print:hidden">
          <Button variant="secondary" onClick={handleExportJson}>
            <Download className="w-3.5 h-3.5 text-[#647181]" />
            <span>Download JSON</span>
          </Button>
          <Button variant="primary" onClick={handlePrint}>
            <Printer className="w-3.5 h-3.5" />
            <span>Print / Save PDF</span>
          </Button>
        </div>

        {/* Printable Document Body */}
        <article
          id="mineflow-printable-report"
          className="border border-[#E4E9EF] rounded-[10px] p-6 bg-white text-[#17212B] space-y-5 print:border-0 print:p-0"
        >
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2 pb-4 border-b border-[#E4E9EF]">
            <div>
              <div className="text-[11px] font-mono text-[#647181]">
                MINEFLOW INTELLIGENCE · {config.pitCode}
              </div>
              <h3 className="text-[20px] font-semibold tracking-[-0.02em] mt-0.5">
                {selectedSite} - Day Shift Summary
              </h3>
              <p className="text-[12px] text-[#647181] mt-0.5">
                Mode: {environmentMode} · Allocation: {appliedOptimized ? 'Optimized' : 'Baseline'} · Generated {generatedStamp}
              </p>
            </div>
            <div className="text-left sm:text-right font-mono text-[11px] text-[#8B96A3]">
              <div>Synthetic Dataset</div>
              <div>Seed #{config.randomSeed}</div>
            </div>
          </div>

          {/* KPI Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {[
              ['Material moved', `${(snapshot.totalMaterialMoved / 1000).toFixed(1)} kt`, `${snapshot.productionAchievementPct.toFixed(1)}% of plan`],
              ['Hourly rate', `${snapshot.tonnesPerHour.toLocaleString()} t/h`, `Target ${snapshot.targetTonnesPerHour.toLocaleString()}`],
              ['Avg cycle / wait', `${snapshot.avgCycleTimeMin.toFixed(2)} m`, `Queue ${snapshot.avgQueueWaitMin.toFixed(2)} m`],
              ['Unit cost / fuel', `$${snapshot.costPerTonneUsd.toFixed(2)}/t`, `${snapshot.fuelPerTonne.toFixed(3)} L/t`],
            ].map(([label, val, sub]) => (
              <div key={label} className="bg-[#F8FAFC] border border-[#EEF2F6] rounded-[8px] p-3">
                <div className="text-[11px] text-[#647181]">{label}</div>
                <div className="font-mono text-[16px] font-semibold tabular-nums mt-1">{val}</div>
                <div className="text-[10.5px] font-mono text-[#8B96A3] mt-0.5">{sub}</div>
              </div>
            ))}
          </div>

          {/* Fleet Allocation Table */}
          <div>
            <h4 className="text-[13px] font-semibold mb-2">Excavator-to-Truck Allocation</h4>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-[12px]">
                <thead className="border-b border-[#E4E9EF] text-[#647181]">
                  <tr>
                    <th className="py-2 pr-3 font-medium">Shovel</th>
                    <th className="py-2 pr-3 font-medium">Destination</th>
                    <th className="py-2 pr-3 text-right font-medium">Base Trucks</th>
                    <th className="py-2 pr-3 text-right font-medium">Opt Trucks</th>
                    <th className="py-2 pr-3 text-right font-medium">Match Factor</th>
                    <th className="py-2 text-right font-medium">Est. t/h</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EEF2F6]">
                  {optimization.allocations.map((a) => (
                    <tr key={a.excavatorId}>
                      <td className="py-2 pr-3 font-mono font-semibold">{a.excavatorId}</td>
                      <td className="py-2 pr-3 text-[#647181]">{a.dumpName}</td>
                      <td className="py-2 pr-3 text-right font-mono tabular-nums">{a.baselineTrucks}</td>
                      <td className="py-2 pr-3 text-right font-mono tabular-nums font-semibold text-[#2563EB]">{a.optimizedTrucks}</td>
                      <td className="py-2 pr-3 text-right font-mono tabular-nums">{a.matchFactorOptimized.toFixed(2)}</td>
                      <td className="py-2 text-right font-mono tabular-nums">
                        {(appliedOptimized ? a.estimatedTphOptimized : a.estimatedTphBaseline).toLocaleString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Active Alerts Summary */}
          <div>
            <h4 className="text-[13px] font-semibold mb-2">
              Open Operational Alerts ({activeAlerts.length})
            </h4>
            {activeAlerts.length === 0 ? (
              <p className="text-[12px] text-[#647181]">No unacknowledged alerts at report generation time.</p>
            ) : (
              <ul className="space-y-1.5 text-[12px]">
                {activeAlerts.slice(0, 5).map((a) => (
                  <li key={a.id} className="flex items-start justify-between gap-3 border-b border-[#F0F3F6] pb-1.5">
                    <span>
                      <strong className="font-medium">{a.title}:</strong>{' '}
                      <span className="text-[#647181]">{a.detail}</span>
                    </span>
                    <span className="font-mono text-[11px] text-[#8B96A3] shrink-0">{a.timestamp}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="pt-3 border-t border-[#E4E9EF] text-[10.5px] text-[#8B96A3] leading-relaxed">
            Disclaimer: MineFlow Intelligence is an independent engineering simulation using synthetic datasets for planning demonstration purposes. It is not an official Petrosea product and does not represent live operational figures.
          </div>
        </article>
      </div>
    </Modal>
  );
}
