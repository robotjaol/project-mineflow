import React, { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Check, Download, Plus, RotateCcw, Share2, Trash2 } from 'lucide-react';
import { useMine } from '../../context/MineContext';
import { downloadTextFile, serializeToCsv } from '../../simulation/engine';
import { AHS_PROFILES, encodeScenarioShareParam, findScenarioWinners } from '../../simulation/operations';
import type { ScenarioEvaluation } from '../../types/mine';
import { Button, Card, Modal, PageHeader, SectionHeader, StatusText } from '../ui/Primitives';

export function ScenarioSimulationModule() {
  const {
    scenarios,
    scenarioEvaluations,
    activeScenarioId,
    setActiveScenarioId,
    addScenario,
    deleteScenario,
    resetScenarios,
    ahsMode,
    setAhsMode,
    oreCutoffGrade,
    pushToast,
  } = useMine();

  const [createOpen, setCreateOpen] = useState(false);
  const [compareIds, setCompareIds] = useState<string[]>(() =>
    scenarioEvaluations.slice(0, 4).map((e) => e.scenarioId),
  );
  const [formName, setFormName] = useState('');
  const [formDesc, setFormDesc] = useState('');
  const [deltaTrucks, setDeltaTrucks] = useState(2);
  const [distMult, setDistMult] = useState(0.95);
  const [speedMult, setSpeedMult] = useState(1.05);
  const [payloadMult, setPayloadMult] = useState(1.02);
  const [dumpPenalty, setDumpPenalty] = useState(0);

  const selectedEval =
    scenarioEvaluations.find((e) => e.scenarioId === activeScenarioId) ?? scenarioEvaluations[0];

  const comparedEvaluations = useMemo(() => {
    const valid = compareIds
      .map((id) => scenarioEvaluations.find((e) => e.scenarioId === id))
      .filter((item): item is ScenarioEvaluation => Boolean(item));
    return valid.length > 0 ? valid : scenarioEvaluations.slice(0, 3);
  }, [compareIds, scenarioEvaluations]);

  const winners = useMemo(() => findScenarioWinners(comparedEvaluations), [comparedEvaluations]);

  const toggleCompare = (scenarioId: string) => {
    setCompareIds((prev) => {
      if (prev.includes(scenarioId)) {
        return prev.length > 1 ? prev.filter((id) => id !== scenarioId) : prev;
      }
      if (prev.length >= 4) {
        return [...prev.slice(1), scenarioId];
      }
      return [...prev, scenarioId];
    });
  };

  const matrixRows: {
    key: string;
    label: string;
    winnerId?: string;
    render: (ev: ScenarioEvaluation) => string;
  }[] = [
    {
      key: 'tph',
      label: 'Production (t/h)',
      winnerId: winners.bestTphId,
      render: (ev) => ev.productionTph.toLocaleString(),
    },
    {
      key: 'delta',
      label: 'Delta vs Base',
      winnerId: winners.bestTphId,
      render: (ev) => `${ev.deltaProductionPct >= 0 ? '+' : ''}${ev.deltaProductionPct.toFixed(1)}%`,
    },
    {
      key: 'shiftTonnes',
      label: 'Shift Tonnes (kt)',
      winnerId: winners.bestTphId,
      render: (ev) => (ev.shiftTonnes / 1000).toFixed(1),
    },
    {
      key: 'cycle',
      label: 'Cycle Time (min)',
      winnerId: winners.lowestCycleId,
      render: (ev) => ev.avgCycleTimeMin.toFixed(2),
    },
    {
      key: 'wait',
      label: 'Queue Wait (min)',
      winnerId: winners.lowestWaitId,
      render: (ev) => ev.avgWaitTimeMin.toFixed(2),
    },
    {
      key: 'util',
      label: 'Utilization (%)',
      winnerId: winners.highestUtilId,
      render: (ev) => `${ev.utilizationPct.toFixed(1)}%`,
    },
    {
      key: 'fuel',
      label: 'Fuel (L/t)',
      winnerId: winners.lowestFuelId,
      render: (ev) => ev.fuelPerTonne.toFixed(3),
    },
    {
      key: 'cost',
      label: 'Cost ($/t)',
      winnerId: winners.lowestCostId,
      render: (ev) => `$${ev.costPerTonneUsd.toFixed(2)}`,
    },
    {
      key: 'margin',
      label: 'Net Margin ($/t)',
      winnerId: winners.highestMarginId,
      render: (ev) => `$${ev.netMarginPerTonneUsd.toFixed(2)}`,
    },
    {
      key: 'opex',
      label: 'Shift OpEx ($k)',
      winnerId: winners.lowestCostId,
      render: (ev) => `$${(ev.shiftOperatingCostUsd / 1000).toFixed(1)}k`,
    },
  ];

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formName.trim()) return;
    addScenario({
      name: formName.trim(),
      description: formDesc.trim() || 'Custom operational parameter sensitivity test.',
      deltaTrucks,
      deltaExcavators: 0,
      distanceMultiplier: distMult,
      speedMultiplier: speedMult,
      payloadMultiplier: payloadMult,
      roadResistanceDeltaPct: 0,
      dumpQueuePenaltyMin: dumpPenalty,
      fuelCostMultiplier: 1.0,
    });
    setFormName('');
    setFormDesc('');
    setCreateOpen(false);
  };

  const handleCopyShareLink = async () => {
    const encoded = encodeScenarioShareParam(compareIds, ahsMode, oreCutoffGrade);
    const url = `${window.location.origin}${window.location.pathname}?scn=${encoded}`;
    try {
      await navigator.clipboard.writeText(url);
      pushToast('success', 'Share link copied', 'Scenario comparison link copied to clipboard.');
    } catch {
      pushToast('info', 'Share link ready', `Query param generated: ?scn=${encoded.slice(0, 28)}...`);
    }
  };

  const handleExportJson = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      ahsMode,
      oreCutoffGrade,
      comparedScenarioIds: compareIds,
      evaluations: comparedEvaluations,
    };
    downloadTextFile(
      'mineflow-scenarios-comparison.json',
      JSON.stringify(payload, null, 2),
      'application/json;charset=utf-8;',
    );
    pushToast('success', 'JSON exported', `Saved ${comparedEvaluations.length} scenarios as JSON.`);
  };

  const handleExportCsv = () => {
    const rows = comparedEvaluations.map((ev) => ({
      name: ev.name,
      productionTph: ev.productionTph,
      deltaProductionPct: ev.deltaProductionPct,
      shiftTonnes: ev.shiftTonnes,
      avgCycleTimeMin: ev.avgCycleTimeMin,
      avgWaitTimeMin: ev.avgWaitTimeMin,
      utilizationPct: ev.utilizationPct,
      fuelPerTonne: ev.fuelPerTonne,
      costPerTonneUsd: ev.costPerTonneUsd,
      netMarginPerTonneUsd: ev.netMarginPerTonneUsd,
    }));
    downloadTextFile('mineflow-scenarios-comparison.csv', serializeToCsv(rows));
    pushToast('success', 'CSV exported', `Saved ${rows.length} scenario rows as CSV.`);
  };

  return (
    <div className="space-y-5">
      <PageHeader
        meta={`What-If Comparison Engine · ${ahsMode ? 'AHS Mode' : 'Manned Mode'}`}
        title="Scenario Simulation"
        subtitle="Create, run, share, and compare operational scenarios against the active baseline across throughput, cycle time, fuel intensity, and cost per tonne."
        actions={
          <>
            <Button variant="secondary" onClick={handleCopyShareLink}>
              <Share2 className="w-3.5 h-3.5 text-[#6E6E73]" />
              <span>Share link</span>
            </Button>
            <Button variant="secondary" onClick={handleExportJson}>
              <Download className="w-3.5 h-3.5 text-[#6E6E73]" />
              <span>JSON</span>
            </Button>
            <Button variant="secondary" onClick={handleExportCsv}>
              <Download className="w-3.5 h-3.5 text-[#6E6E73]" />
              <span>CSV</span>
            </Button>
            <Button variant="secondary" onClick={resetScenarios}>
              <RotateCcw className="w-3.5 h-3.5 text-[#6E6E73]" />
              <span>Reset presets</span>
            </Button>
            <Button variant="primary" onClick={() => setCreateOpen(true)}>
              <Plus className="w-3.5 h-3.5" />
              <span>New scenario</span>
            </Button>
          </>
        }
      />

      {/* AHS vs Manned Fleet Profile Comparison */}
      <Card padding="px-5 py-3.5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="min-w-[200px]">
            <div className="text-[12.5px] font-semibold text-[#1D1D1F]">
              Autonomous Haulage System (AHS) Impact Profile
            </div>
            <div className="text-[11.5px] text-[#6E6E73]">
              Active mode: <span className="font-medium text-[#1D1D1F]">{ahsMode ? AHS_PROFILES.autonomous.label : AHS_PROFILES.manned.label}</span>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-5 text-[11.5px] font-mono tabular-nums">
            <div>
              <div className="text-[#86868B] font-sans text-[10.5px]">Speed mult</div>
              <div className="font-semibold text-[#1D1D1F]">
                {AHS_PROFILES.manned.speedMultiplier.toFixed(2)}x -&gt; <span className="text-[#0071E3]">{AHS_PROFILES.autonomous.speedMultiplier.toFixed(2)}x</span>
              </div>
            </div>
            <div>
              <div className="text-[#86868B] font-sans text-[10.5px]">Fatigue factor</div>
              <div className="font-semibold text-[#1D1D1F]">
                {AHS_PROFILES.manned.fatigueFactor.toFixed(2)} -&gt; <span className="text-[#15803D]">{AHS_PROFILES.autonomous.fatigueFactor.toFixed(2)}</span>
              </div>
            </div>
            <div>
              <div className="text-[#86868B] font-sans text-[10.5px]">Fuel mult</div>
              <div className="font-semibold text-[#1D1D1F]">
                {AHS_PROFILES.manned.fuelEfficiencyMultiplier.toFixed(2)}x -&gt; <span className="text-[#15803D]">{AHS_PROFILES.autonomous.fuelEfficiencyMultiplier.toFixed(3)}x</span>
              </div>
            </div>
            <div>
              <div className="text-[#86868B] font-sans text-[10.5px]">Safety risk idx</div>
              <div className="font-semibold text-[#1D1D1F]">
                {AHS_PROFILES.manned.safetyRiskIndex} -&gt; <span className="text-[#15803D]">{AHS_PROFILES.autonomous.safetyRiskIndex}</span>
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setAhsMode(!ahsMode)}
            className={`h-8 px-3 rounded-[7px] text-[12px] font-medium border cursor-pointer transition-colors ${
              ahsMode
                ? 'bg-[#0071E3] border-[#0071E3] text-white'
                : 'bg-white border-[#E5E5EA] text-[#1D1D1F] hover:bg-[#F5F5F7]'
            }`}
          >
            {ahsMode ? 'Switch to Manned' : 'Simulate AHS'}
          </button>
        </div>
      </Card>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        <Card className="xl:col-span-7">
          <SectionHeader title="Production output comparison (t/h)" description="Evaluated against baseline parameters." />
          <div className="h-[270px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={scenarioEvaluations.map((e) => ({
                  name: e.name.length > 18 ? e.name.slice(0, 17) + '…' : e.name,
                  id: e.scenarioId,
                  tph: e.productionTph,
                }))}
                margin={{ top: 8, right: 12, left: -10, bottom: 26 }}
              >
                <CartesianGrid stroke="#F2F2F7" vertical={false} />
                <XAxis dataKey="name" angle={-18} textAnchor="end" interval={0} height={54} tick={{ fill: '#6E6E73', fontSize: 10.5 }} axisLine={{ stroke: '#E5E5EA' }} tickLine={false} />
                <YAxis tick={{ fill: '#6E6E73', fontSize: 11 }} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={{ borderRadius: '8px', border: '1px solid #E5E5EA', fontSize: '12px' }} />
                <Bar dataKey="tph" name="Tonnes/hr" radius={[3, 3, 0, 0]} maxBarSize={36}>
                  {scenarioEvaluations.map((entry) => (
                    <Cell
                      key={entry.scenarioId}
                      fill={
                        entry.scenarioId === activeScenarioId
                          ? '#0071E3'
                          : entry.scenarioId === 'scn-baseline'
                            ? '#1D1D1F'
                            : '#94A3B8'
                      }
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        {selectedEval && (
          <Card className="xl:col-span-5 flex flex-col justify-between">
            <div>
              <div className="text-[11px] font-mono text-[#86868B]">Selected scenario</div>
              <h2 className="text-[17px] font-semibold text-[#1D1D1F] mt-0.5">{selectedEval.name}</h2>
              <p className="text-[12.5px] text-[#6E6E73] mt-1 leading-relaxed">
                {scenarios.find((s) => s.id === selectedEval.scenarioId)?.description}
              </p>

              <div className="grid grid-cols-2 gap-4 mt-5 pt-4 border-t border-[#F2F2F7]">
                <div>
                  <div className="text-[11px] text-[#86868B]">Production rate</div>
                  <div className="font-mono text-[19px] font-semibold tabular-nums mt-0.5">
                    {selectedEval.productionTph.toLocaleString()} <span className="text-[12px] text-[#86868B]">t/h</span>
                  </div>
                  <div className={`text-[11.5px] font-mono ${selectedEval.deltaProductionPct >= 0 ? 'text-[#15803D]' : 'text-[#B91C1C]'}`}>
                    {selectedEval.deltaProductionPct >= 0 ? '+' : ''}{selectedEval.deltaProductionPct.toFixed(1)}% vs base
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-[#86868B]">Cost per tonne</div>
                  <div className="font-mono text-[19px] font-semibold tabular-nums mt-0.5">
                    ${selectedEval.costPerTonneUsd.toFixed(2)}
                  </div>
                  <div className={`text-[11.5px] font-mono ${selectedEval.deltaCostPerTonnePct <= 0 ? 'text-[#15803D]' : 'text-[#B91C1C]'}`}>
                    {selectedEval.deltaCostPerTonnePct > 0 ? '+' : ''}{selectedEval.deltaCostPerTonnePct.toFixed(1)}% vs base
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-[#86868B]">Avg cycle / wait</div>
                  <div className="font-mono text-[14px] font-medium tabular-nums mt-0.5">
                    {selectedEval.avgCycleTimeMin.toFixed(2)} / {selectedEval.avgWaitTimeMin.toFixed(2)} m
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-[#86868B]">Fuel intensity</div>
                  <div className="font-mono text-[14px] font-medium tabular-nums mt-0.5">
                    {selectedEval.fuelPerTonne.toFixed(3)} L/t
                  </div>
                </div>
              </div>
            </div>
          </Card>
        )}
      </div>

      {/* Side-by-Side Multi-Scenario KPI Comparison Matrix */}
      <Card padding="p-0" className="overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#E5E5EA] flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-[14.5px] font-semibold text-[#1D1D1F]">
              Side-by-Side KPI Comparison Matrix
            </h2>
            <p className="text-[12px] text-[#6E6E73] mt-0.5">
              Comparing {comparedEvaluations.length} selected scenarios (select up to 4 below). Best metric per row highlighted in green.
            </p>
          </div>
          <span className="text-[11px] font-mono text-[#6E6E73]">
            {comparedEvaluations.length} / 4 slots active
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[640px]">
            <thead className="bg-[#FAFAFC] border-b border-[#E5E5EA] text-[12px]">
              <tr>
                <th className="px-5 py-2.5 font-medium text-[#6E6E73] w-[190px]">KPI Metric</th>
                {comparedEvaluations.map((ev) => (
                  <th
                    key={ev.scenarioId}
                    className={`px-4 py-2.5 text-right font-semibold ${
                      ev.scenarioId === activeScenarioId ? 'text-[#0071E3] bg-[#0071E3]/[0.05]' : 'text-[#1D1D1F]'
                    }`}
                  >
                    <div className="truncate max-w-[180px] ml-auto">{ev.name}</div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F2F2F7] text-[12.5px]">
              {matrixRows.map((row) => (
                <tr key={row.key} className="hover:bg-[#FAFAFC]">
                  <td className="px-5 py-2 font-medium text-[#475569]">{row.label}</td>
                  {comparedEvaluations.map((ev) => {
                    const isWinner = row.winnerId === ev.scenarioId && comparedEvaluations.length > 1;
                    return (
                      <td
                        key={ev.scenarioId}
                        className={`px-4 py-2 text-right font-mono tabular-nums ${
                          ev.scenarioId === activeScenarioId ? 'bg-[#0071E3]/[0.03]' : ''
                        } ${isWinner ? 'text-[#15803D] font-semibold' : 'text-[#1D1D1F]'}`}
                      >
                        {isWinner && (
                          <span className="inline-flex items-center mr-1 text-[#16A34A]" title="Best in comparison">
                            <Check className="w-3 h-3" />
                          </span>
                        )}
                        {row.render(ev)}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Scenario List Table */}
      <Card padding="p-0" className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[780px]">
            <thead className="bg-[#FAFAFC] border-b border-[#E5E5EA] text-[11.5px] font-medium text-[#6E6E73]">
              <tr>
                <th className="px-4 h-9 w-16 text-center">Compare</th>
                <th className="px-4 h-9">Scenario</th>
                <th className="px-4 h-9 text-right">Output (t/h)</th>
                <th className="px-4 h-9 text-right">Delta %</th>
                <th className="px-4 h-9 text-right">Cycle (min)</th>
                <th className="px-4 h-9 text-right">Util (%)</th>
                <th className="px-4 h-9 text-right">Fuel (L/t)</th>
                <th className="px-4 h-9 text-right">Cost ($/t)</th>
                <th className="px-4 h-9 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F2F2F7] text-[12.5px]">
              {scenarioEvaluations.map((ev) => {
                const scn = scenarios.find((s) => s.id === ev.scenarioId);
                const selected = ev.scenarioId === activeScenarioId;
                const isCompared = compareIds.includes(ev.scenarioId);
                return (
                  <tr
                    key={ev.scenarioId}
                    onClick={() => setActiveScenarioId(ev.scenarioId)}
                    className={`h-10 cursor-pointer transition-colors ${selected ? 'bg-[#0071E3]/[0.06]' : 'hover:bg-[#F5F5F7]'}`}
                  >
                    <td
                      className="px-4 text-center"
                      onClick={(e) => {
                        e.stopPropagation();
                        toggleCompare(ev.scenarioId);
                      }}
                    >
                      <input
                        type="checkbox"
                        checked={isCompared}
                        onChange={() => {}}
                        aria-label={`Compare ${ev.name}`}
                        className="w-3.5 h-3.5 accent-[#0071E3] cursor-pointer"
                      />
                    </td>
                    <td className="px-4 font-medium text-[#1D1D1F]">
                      {ev.name}
                      {scn && !scn.isPreset && (
                        <span className="ml-2 text-[11px] text-[#0071E3] font-normal">Custom</span>
                      )}
                    </td>
                    <td className="px-4 text-right font-mono tabular-nums">{ev.productionTph.toLocaleString()}</td>
                    <td className="px-4 text-right font-mono tabular-nums">
                      <StatusText
                        label={`${ev.deltaProductionPct >= 0 ? '+' : ''}${ev.deltaProductionPct.toFixed(1)}%`}
                        tone={ev.deltaProductionPct > 0 ? 'ok' : ev.deltaProductionPct < 0 ? 'critical' : 'neutral'}
                      />
                    </td>
                    <td className="px-4 text-right font-mono tabular-nums">{ev.avgCycleTimeMin.toFixed(2)}</td>
                    <td className="px-4 text-right font-mono tabular-nums">{ev.utilizationPct.toFixed(1)}%</td>
                    <td className="px-4 text-right font-mono tabular-nums">{ev.fuelPerTonne.toFixed(3)}</td>
                    <td className="px-4 text-right font-mono tabular-nums font-semibold">${ev.costPerTonneUsd.toFixed(2)}</td>
                    <td className="px-4 text-right">
                      {scn && !scn.isPreset ? (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            deleteScenario(scn.id);
                          }}
                          aria-label={`Delete ${ev.name}`}
                          className="p-1 text-[#86868B] hover:text-[#B91C1C] cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      ) : (
                        <span className="text-[11px] text-[#86868B]">Preset</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>

      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Create custom scenario"
        subtitle="Define parameter multipliers to evaluate against baseline shift economics."
      >
        <form onSubmit={handleCreate} className="space-y-4 text-[12.5px]">
          <div>
            <label htmlFor="scn-name" className="block font-medium text-[#1D1D1F] mb-1">Scenario name</label>
            <input
              id="scn-name"
              required
              type="text"
              value={formName}
              onChange={(e) => setFormName(e.target.value)}
              placeholder="e.g. Dry-season speed & +2 trucks"
              className="w-full h-9 px-3 rounded-[7px] border border-[#E5E5EA] focus:outline-none focus:border-[#0071E3]"
            />
          </div>
          <div>
            <label htmlFor="scn-desc" className="block font-medium text-[#1D1D1F] mb-1">Description</label>
            <input
              id="scn-desc"
              type="text"
              value={formDesc}
              onChange={(e) => setFormDesc(e.target.value)}
              placeholder="Optional engineering notes"
              className="w-full h-9 px-3 rounded-[7px] border border-[#E5E5EA] focus:outline-none focus:border-[#0071E3]"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="scn-trucks" className="block font-medium text-[#1D1D1F] mb-1">Delta haul trucks</label>
              <input id="scn-trucks" type="number" min={-6} max={10} value={deltaTrucks} onChange={(e) => setDeltaTrucks(Number(e.target.value))} className="w-full h-9 px-3 font-mono rounded-[7px] border border-[#E5E5EA]" />
            </div>
            <div>
              <label htmlFor="scn-dist" className="block font-medium text-[#1D1D1F] mb-1">Distance multiplier</label>
              <input id="scn-dist" type="number" step={0.05} min={0.6} max={1.6} value={distMult} onChange={(e) => setDistMult(Number(e.target.value))} className="w-full h-9 px-3 font-mono rounded-[7px] border border-[#E5E5EA]" />
            </div>
            <div>
              <label htmlFor="scn-speed" className="block font-medium text-[#1D1D1F] mb-1">Speed multiplier</label>
              <input id="scn-speed" type="number" step={0.05} min={0.6} max={1.4} value={speedMult} onChange={(e) => setSpeedMult(Number(e.target.value))} className="w-full h-9 px-3 font-mono rounded-[7px] border border-[#E5E5EA]" />
            </div>
            <div>
              <label htmlFor="scn-payload" className="block font-medium text-[#1D1D1F] mb-1">Payload multiplier</label>
              <input id="scn-payload" type="number" step={0.02} min={0.8} max={1.15} value={payloadMult} onChange={(e) => setPayloadMult(Number(e.target.value))} className="w-full h-9 px-3 font-mono rounded-[7px] border border-[#E5E5EA]" />
            </div>
          </div>
          <div>
            <label htmlFor="scn-wait" className="block font-medium text-[#1D1D1F] mb-1">Dump queue penalty (min)</label>
            <input id="scn-wait" type="number" step={0.2} min={0} max={5} value={dumpPenalty} onChange={(e) => setDumpPenalty(Number(e.target.value))} className="w-full h-9 px-3 font-mono rounded-[7px] border border-[#E5E5EA]" />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setCreateOpen(false)}>Cancel</Button>
            <Button type="submit" variant="primary">Run scenario</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
