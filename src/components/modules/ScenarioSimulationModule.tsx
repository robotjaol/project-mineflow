import React, { useState } from 'react';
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
import { Plus, RotateCcw, Trash2 } from 'lucide-react';
import { useMine } from '../../context/MineContext';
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
  } = useMine();

  const [createOpen, setCreateOpen] = useState(false);
  const [formName, setFormName] = useState('');
  const [formDesc, setFormDesc] = useState('');
  const [deltaTrucks, setDeltaTrucks] = useState(2);
  const [distMult, setDistMult] = useState(0.95);
  const [speedMult, setSpeedMult] = useState(1.05);
  const [payloadMult, setPayloadMult] = useState(1.02);
  const [dumpPenalty, setDumpPenalty] = useState(0);

  const selectedEval =
    scenarioEvaluations.find((e) => e.scenarioId === activeScenarioId) ?? scenarioEvaluations[0];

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

  return (
    <div className="space-y-5">
      <PageHeader
        meta="What-If Comparison Engine · Multi-Scenario Evaluation"
        title="Scenario Simulation"
        subtitle="Create, run, and compare operational scenarios against the active baseline across throughput, cycle time, fuel intensity, and cost per tonne."
        actions={
          <>
            <Button variant="secondary" onClick={resetScenarios}>
              <RotateCcw className="w-3.5 h-3.5 text-[#647181]" />
              <span>Reset presets</span>
            </Button>
            <Button variant="primary" onClick={() => setCreateOpen(true)}>
              <Plus className="w-3.5 h-3.5" />
              <span>New scenario</span>
            </Button>
          </>
        }
      />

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
                <CartesianGrid stroke="#EEF2F6" vertical={false} />
                <XAxis dataKey="name" angle={-18} textAnchor="end" interval={0} height={54} tick={{ fill: '#647181', fontSize: 10.5 }} axisLine={{ stroke: '#E4E9EF' }} tickLine={false} />
                <YAxis tick={{ fill: '#647181', fontSize: 11 }} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={{ borderRadius: '8px', border: '1px solid #E4E9EF', fontSize: '12px' }} />
                <Bar dataKey="tph" name="Tonnes/hr" radius={[3, 3, 0, 0]} maxBarSize={36}>
                  {scenarioEvaluations.map((entry) => (
                    <Cell
                      key={entry.scenarioId}
                      fill={
                        entry.scenarioId === activeScenarioId
                          ? '#2563EB'
                          : entry.scenarioId === 'scn-baseline'
                            ? '#17212B'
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
              <div className="text-[11px] font-mono text-[#8B96A3]">Selected scenario</div>
              <h2 className="text-[17px] font-semibold text-[#17212B] mt-0.5">{selectedEval.name}</h2>
              <p className="text-[12.5px] text-[#647181] mt-1 leading-relaxed">
                {scenarios.find((s) => s.id === selectedEval.scenarioId)?.description}
              </p>

              <div className="grid grid-cols-2 gap-4 mt-5 pt-4 border-t border-[#EEF2F6]">
                <div>
                  <div className="text-[11px] text-[#8B96A3]">Production rate</div>
                  <div className="font-mono text-[19px] font-semibold tabular-nums mt-0.5">
                    {selectedEval.productionTph.toLocaleString()} <span className="text-[12px] text-[#8B96A3]">t/h</span>
                  </div>
                  <div className={`text-[11.5px] font-mono ${selectedEval.deltaProductionPct >= 0 ? 'text-[#15803D]' : 'text-[#B91C1C]'}`}>
                    {selectedEval.deltaProductionPct >= 0 ? '+' : ''}{selectedEval.deltaProductionPct.toFixed(1)}% vs base
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-[#8B96A3]">Cost per tonne</div>
                  <div className="font-mono text-[19px] font-semibold tabular-nums mt-0.5">
                    ${selectedEval.costPerTonneUsd.toFixed(2)}
                  </div>
                  <div className={`text-[11.5px] font-mono ${selectedEval.deltaCostPerTonnePct <= 0 ? 'text-[#15803D]' : 'text-[#B91C1C]'}`}>
                    {selectedEval.deltaCostPerTonnePct > 0 ? '+' : ''}{selectedEval.deltaCostPerTonnePct.toFixed(1)}% vs base
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-[#8B96A3]">Avg cycle / wait</div>
                  <div className="font-mono text-[14px] font-medium tabular-nums mt-0.5">
                    {selectedEval.avgCycleTimeMin.toFixed(2)} / {selectedEval.avgWaitTimeMin.toFixed(2)} m
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-[#8B96A3]">Fuel intensity</div>
                  <div className="font-mono text-[14px] font-medium tabular-nums mt-0.5">
                    {selectedEval.fuelPerTonne.toFixed(3)} L/t
                  </div>
                </div>
              </div>
            </div>
          </Card>
        )}
      </div>

      {/* Scenario Comparison Matrix */}
      <Card padding="p-0" className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[740px]">
            <thead className="bg-[#F8FAFC] border-b border-[#E4E9EF] text-[11.5px] font-medium text-[#647181]">
              <tr>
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
            <tbody className="divide-y divide-[#EEF2F6] text-[12.5px]">
              {scenarioEvaluations.map((ev) => {
                const scn = scenarios.find((s) => s.id === ev.scenarioId);
                const selected = ev.scenarioId === activeScenarioId;
                return (
                  <tr
                    key={ev.scenarioId}
                    onClick={() => setActiveScenarioId(ev.scenarioId)}
                    className={`h-10 cursor-pointer transition-colors ${selected ? 'bg-[#2563EB]/[0.06]' : 'hover:bg-[#F5F7FA]'}`}
                  >
                    <td className="px-4 font-medium text-[#17212B]">
                      {ev.name}
                      {scn && !scn.isPreset && (
                        <span className="ml-2 text-[11px] text-[#2563EB] font-normal">Custom</span>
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
                          className="p-1 text-[#8B96A3] hover:text-[#B91C1C] cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      ) : (
                        <span className="text-[11px] text-[#8B96A3]">Preset</span>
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
            <label htmlFor="scn-name" className="block font-medium text-[#17212B] mb-1">Scenario name</label>
            <input
              id="scn-name"
              required
              type="text"
              value={formName}
              onChange={(e) => setFormName(e.target.value)}
              placeholder="e.g. Dry-season speed & +2 trucks"
              className="w-full h-9 px-3 rounded-[7px] border border-[#E4E9EF] focus:outline-none focus:border-[#2563EB]"
            />
          </div>
          <div>
            <label htmlFor="scn-desc" className="block font-medium text-[#17212B] mb-1">Description</label>
            <input
              id="scn-desc"
              type="text"
              value={formDesc}
              onChange={(e) => setFormDesc(e.target.value)}
              placeholder="Optional engineering notes"
              className="w-full h-9 px-3 rounded-[7px] border border-[#E4E9EF] focus:outline-none focus:border-[#2563EB]"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="scn-trucks" className="block font-medium text-[#17212B] mb-1">Delta haul trucks</label>
              <input id="scn-trucks" type="number" min={-6} max={10} value={deltaTrucks} onChange={(e) => setDeltaTrucks(Number(e.target.value))} className="w-full h-9 px-3 font-mono rounded-[7px] border border-[#E4E9EF]" />
            </div>
            <div>
              <label htmlFor="scn-dist" className="block font-medium text-[#17212B] mb-1">Distance multiplier</label>
              <input id="scn-dist" type="number" step={0.05} min={0.6} max={1.6} value={distMult} onChange={(e) => setDistMult(Number(e.target.value))} className="w-full h-9 px-3 font-mono rounded-[7px] border border-[#E4E9EF]" />
            </div>
            <div>
              <label htmlFor="scn-speed" className="block font-medium text-[#17212B] mb-1">Speed multiplier</label>
              <input id="scn-speed" type="number" step={0.05} min={0.6} max={1.4} value={speedMult} onChange={(e) => setSpeedMult(Number(e.target.value))} className="w-full h-9 px-3 font-mono rounded-[7px] border border-[#E4E9EF]" />
            </div>
            <div>
              <label htmlFor="scn-payload" className="block font-medium text-[#17212B] mb-1">Payload multiplier</label>
              <input id="scn-payload" type="number" step={0.02} min={0.8} max={1.15} value={payloadMult} onChange={(e) => setPayloadMult(Number(e.target.value))} className="w-full h-9 px-3 font-mono rounded-[7px] border border-[#E4E9EF]" />
            </div>
          </div>
          <div>
            <label htmlFor="scn-wait" className="block font-medium text-[#17212B] mb-1">Dump queue penalty (min)</label>
            <input id="scn-wait" type="number" step={0.2} min={0} max={5} value={dumpPenalty} onChange={(e) => setDumpPenalty(Number(e.target.value))} className="w-full h-9 px-3 font-mono rounded-[7px] border border-[#E4E9EF]" />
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
