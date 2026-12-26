import { useMemo, useState } from 'react';
import { Download, FileText, Printer } from 'lucide-react';
import { useMine } from '../../context/MineContext';
import { downloadTextFile } from '../../simulation/engine';
import {
  AHS_PROFILES,
  DIESEL_CO2E_KG_PER_L,
  WEATHER_EFFECTS,
  computeTruckTkphAnalysis,
} from '../../simulation/operations';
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
    ahsMode,
    weatherMode,
    segmentHazards,
    oreCutoffGrade,
    scheduledPms,
    heldUnitIds,
    detourUnits,
    fleet,
    routes,
    haulageParams,
    ambientTempC,
    tkphGovernorEnabled,
    pushToast,
  } = useMine();

  const [handoverNotes, setHandoverNotes] = useState(
    'Monitor wet ramp braking distances near Ramp North. Verify scheduled workshop bays before next shift change.',
  );

  const generatedStamp = '2026-12-24 01:05';
  const ahsProfile = ahsMode ? AHS_PROFILES.autonomous : AHS_PROFILES.manned;
  const weatherLabel = WEATHER_EFFECTS[weatherMode].label;
  const detouredCount = Object.keys(detourUnits).length;
  const activeHazardCount = Object.keys(segmentHazards).length;
  const shiftCo2eTonnes = Number(((snapshot.fuelConsumptionLiters * DIESEL_CO2E_KG_PER_L) / 1000).toFixed(1));
  const tkphSummary = useMemo(
    () =>
      computeTruckTkphAnalysis({
        fleet,
        routes,
        ambientTempC,
        rollingResistancePct: haulageParams.roadRollingResistancePct,
        ahsMode,
        weatherMode,
        tkphGovernorEnabled,
      }),
    [fleet, routes, ambientTempC, haulageParams.roadRollingResistancePct, ahsMode, weatherMode, tkphGovernorEnabled],
  );

  const handlePrint = () => {
    window.print();
  };

  const handleExportTxt = () => {
    const lines = [
      `MINEFLOW INTELLIGENCE - SHIFT HANDOVER BRIEFING (${config.pitCode})`,
      `Site: ${selectedSite}`,
      `Generated: ${generatedStamp}`,
      `Environment: ${environmentMode} | Weather: ${weatherLabel}`,
      `Haulage Mode: ${ahsProfile.label} (fatigue factor ${ahsProfile.fatigueFactor.toFixed(2)}, safety risk idx ${ahsProfile.safetyRiskIndex})`,
      `Allocation Mode: ${appliedOptimized ? 'Optimized' : 'Baseline'}`,
      `Ore Cutoff Grade: ${oreCutoffGrade.toFixed(2)} g/t`,
      `Active Hazards: ${activeHazardCount} | Held Units: ${heldUnitIds.length} | Bay Detours: ${detouredCount} | Scheduled PMs: ${scheduledPms.length}`,
      '',
      'KEY SHIFT METRICS',
      `- Material Moved: ${(snapshot.totalMaterialMoved / 1000).toFixed(1)} kt (${snapshot.productionAchievementPct.toFixed(1)}% of plan)`,
      `- Hourly Rate: ${snapshot.tonnesPerHour.toLocaleString()} t/h (target ${snapshot.targetTonnesPerHour.toLocaleString()} t/h)`,
      `- Operational Availability: ${snapshot.operationalAvailabilityPct.toFixed(1)}%`,
      `- Avg Cycle / Queue Wait: ${snapshot.avgCycleTimeMin.toFixed(2)} min / ${snapshot.avgQueueWaitMin.toFixed(2)} min`,
      `- Unit Cost / Fuel: $${snapshot.costPerTonneUsd.toFixed(2)}/t | ${snapshot.fuelPerTonne.toFixed(3)} L/t`,
      `- Scope 1 Emissions: ${shiftCo2eTonnes.toFixed(1)} tCO2e/shift (IPCC 2.68 kg CO2e/L)`,
      `- Tire Thermal (TKPH): Peak ${tkphSummary.peakTkphPct.toFixed(1)}% | ${tkphSummary.overLimitCount} over-limit (${ambientTempC}C, Guard ${tkphGovernorEnabled ? 'ON' : 'OFF'})`,
      '',
      'HANDOVER NOTES',
      handoverNotes.trim() || 'No additional handover notes recorded.',
      '',
      'Disclaimer: Independent engineering simulation using synthetic datasets.',
    ];
    downloadTextFile(
      `mineflow-shift-handover-${config.pitCode.toLowerCase()}.txt`,
      lines.join('\n'),
      'text/plain;charset=utf-8;',
    );
    pushToast('success', 'Handover exported', 'Plain-text shift handover briefing downloaded.');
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
      weatherMode,
      ahsMode,
      ahsProfile: {
        label: ahsProfile.label,
        fatigueFactor: ahsProfile.fatigueFactor,
        safetyRiskIndex: ahsProfile.safetyRiskIndex,
      },
      oreCutoffGrade,
      activeHazards: activeHazardCount,
      heldUnitIds,
      detouredUnits: detourUnits,
      scheduledPms,
      handoverNotes,
      scope1Co2eTonnesPerShift: shiftCo2eTonnes,
      tkphThermal: {
        ambientTempC,
        governorEnabled: tkphGovernorEnabled,
        peakPct: tkphSummary.peakTkphPct,
        overLimitCount: tkphSummary.overLimitCount,
      },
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
          <Button variant="secondary" onClick={handleExportTxt}>
            <FileText className="w-3.5 h-3.5 text-[#6E6E73]" />
            <span>Download TXT</span>
          </Button>
          <Button variant="secondary" onClick={handleExportJson}>
            <Download className="w-3.5 h-3.5 text-[#6E6E73]" />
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
          className="border border-[#E5E5EA] rounded-[10px] p-6 bg-white text-[#1D1D1F] space-y-5 print:border-0 print:p-0"
        >
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2 pb-4 border-b border-[#E5E5EA]">
            <div>
              <div className="text-[11px] font-mono text-[#6E6E73]">
                MINEFLOW INTELLIGENCE · {config.pitCode}
              </div>
              <h3 className="text-[20px] font-semibold tracking-[-0.02em] mt-0.5">
                {selectedSite} - Day Shift Summary
              </h3>
              <p className="text-[12px] text-[#6E6E73] mt-0.5">
                Mode: {environmentMode} · Allocation: {appliedOptimized ? 'Optimized' : 'Baseline'} · Generated {generatedStamp}
              </p>
            </div>
            <div className="text-left sm:text-right font-mono text-[11px] text-[#86868B]">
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
              <div key={label} className="bg-[#FAFAFC] border border-[#F2F2F7] rounded-[8px] p-3">
                <div className="text-[11px] text-[#6E6E73]">{label}</div>
                <div className="font-mono text-[16px] font-semibold tabular-nums mt-1">{val}</div>
                <div className="text-[10.5px] font-mono text-[#86868B] mt-0.5">{sub}</div>
              </div>
            ))}
          </div>

          {/* Shift Handover Executive Summary */}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 bg-[#FAFAFC] border border-[#E5E5EA] rounded-[8px] p-3 text-[11.5px]">
            <div>
              <div className="text-[#86868B]">Haulage mode</div>
              <div className="font-semibold text-[#1D1D1F] mt-0.5">{ahsProfile.label}</div>
              <div className="font-mono text-[10.5px] text-[#6E6E73]">Fatigue {ahsProfile.fatigueFactor.toFixed(2)} · Safety {ahsProfile.safetyRiskIndex}</div>
            </div>
            <div>
              <div className="text-[#86868B]">Weather &amp; hazards</div>
              <div className="font-semibold text-[#1D1D1F] mt-0.5">{weatherLabel}</div>
              <div className="font-mono text-[10.5px] text-[#6E6E73]">{activeHazardCount} active road hazard{activeHazardCount === 1 ? '' : 's'}</div>
            </div>
            <div>
              <div className="text-[#86868B]">Ore cutoff grade</div>
              <div className="font-mono font-semibold text-[#1D1D1F] mt-0.5">{oreCutoffGrade.toFixed(2)} g/t</div>
              <div className="font-mono text-[10.5px] text-[#6E6E73]">Block model target</div>
            </div>
            <div>
              <div className="text-[#86868B]">Scheduled PM queue</div>
              <div className="font-mono font-semibold text-[#1D1D1F] mt-0.5">{scheduledPms.length} booked</div>
              <div className="font-mono text-[10.5px] text-[#6E6E73]">Workshop bays 1 to 3</div>
            </div>
            <div>
              <div className="text-[#86868B]">Held / bay detours</div>
              <div className="font-mono font-semibold text-[#1D1D1F] mt-0.5">{heldUnitIds.length} held · {detouredCount} detour</div>
              <div className="font-mono text-[10.5px] text-[#6E6E73]">Avail {snapshot.operationalAvailabilityPct.toFixed(1)}%</div>
            </div>
            <div>
              <div className="text-[#86868B]">Allocation profile</div>
              <div className="font-semibold text-[#1D1D1F] mt-0.5">{appliedOptimized ? 'Optimized' : 'Baseline'}</div>
              <div className="font-mono text-[10.5px] text-[#6E6E73]">Env: {environmentMode}</div>
            </div>
            <div>
              <div className="text-[#86868B]">Scope 1 CO2e</div>
              <div className="font-mono font-semibold text-[#1D1D1F] mt-0.5">{shiftCo2eTonnes.toFixed(1)} tCO2e</div>
              <div className="font-mono text-[10.5px] text-[#6E6E73]">IPCC 2.68 kg/L diesel</div>
            </div>
            <div>
              <div className="text-[#86868B]">Tire TKPH thermal</div>
              <div className={`font-mono font-semibold mt-0.5 ${tkphSummary.overLimitCount > 0 ? 'text-[#B91C1C]' : 'text-[#15803D]'}`}>
                Peak {tkphSummary.peakTkphPct.toFixed(0)}% ({tkphSummary.overLimitCount} over)
              </div>
              <div className="font-mono text-[10.5px] text-[#6E6E73]">{ambientTempC}C · Guard {tkphGovernorEnabled ? 'ON' : 'OFF'}</div>
            </div>
          </div>

          {/* Fleet Allocation Table */}
          <div>
            <h4 className="text-[13px] font-semibold mb-2">Excavator-to-Truck Allocation</h4>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-[12px]">
                <thead className="border-b border-[#E5E5EA] text-[#6E6E73]">
                  <tr>
                    <th className="py-2 pr-3 font-medium">Shovel</th>
                    <th className="py-2 pr-3 font-medium">Destination</th>
                    <th className="py-2 pr-3 text-right font-medium">Base Trucks</th>
                    <th className="py-2 pr-3 text-right font-medium">Opt Trucks</th>
                    <th className="py-2 pr-3 text-right font-medium">Match Factor</th>
                    <th className="py-2 text-right font-medium">Est. t/h</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F2F2F7]">
                  {optimization.allocations.map((a) => (
                    <tr key={a.excavatorId}>
                      <td className="py-2 pr-3 font-mono font-semibold">{a.excavatorId}</td>
                      <td className="py-2 pr-3 text-[#6E6E73]">{a.dumpName}</td>
                      <td className="py-2 pr-3 text-right font-mono tabular-nums">{a.baselineTrucks}</td>
                      <td className="py-2 pr-3 text-right font-mono tabular-nums font-semibold text-[#0071E3]">{a.optimizedTrucks}</td>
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
              <p className="text-[12px] text-[#6E6E73]">No unacknowledged alerts at report generation time.</p>
            ) : (
              <ul className="space-y-1.5 text-[12px]">
                {activeAlerts.slice(0, 5).map((a) => (
                  <li key={a.id} className="flex items-start justify-between gap-3 border-b border-[#F2F2F7] pb-1.5">
                    <span>
                      <strong className="font-medium">{a.title}:</strong>{' '}
                      <span className="text-[#6E6E73]">{a.detail}</span>
                    </span>
                    <span className="font-mono text-[11px] text-[#86868B] shrink-0">{a.timestamp}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* Shift Handover Notes */}
          <div>
            <label htmlFor="handover-notes" className="block text-[13px] font-semibold mb-1.5">
              Incoming Shift Handover Notes
            </label>
            <textarea
              id="handover-notes"
              rows={3}
              value={handoverNotes}
              onChange={(e) => setHandoverNotes(e.target.value)}
              placeholder="Record ramp conditions, priority shovels, or workshop instructions..."
              className="w-full px-3 py-2 text-[12px] rounded-[7px] border border-[#E5E5EA] bg-[#FAFAFC] text-[#1D1D1F] focus:outline-none focus:border-[#0071E3] print:border-0 print:bg-white print:p-0"
            />
          </div>

          <div className="pt-3 border-t border-[#E5E5EA] text-[10.5px] text-[#86868B] leading-relaxed">
            Disclaimer: MineFlow Intelligence is an independent engineering simulation using synthetic datasets for planning demonstration purposes. It is not an official Petrosea product and does not represent live operational figures.
          </div>
        </article>
      </div>
    </Modal>
  );
}
