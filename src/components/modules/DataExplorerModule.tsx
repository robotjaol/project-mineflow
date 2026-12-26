import React, { useMemo, useRef, useState } from 'react';
import type { TableColumn } from '../ui/DataTable';
import { CheckCircle2, Sparkles, Upload } from 'lucide-react';
import { useMine } from '../../context/MineContext';
import { downloadTextFile, parseCsvText, serializeToCsv } from '../../simulation/engine';
import { runTelemetryCleanPipeline, type TelemetryCleanResult } from '../../simulation/fieldOps';
import { classifyOreBlock, generateOreBlockModel } from '../../simulation/operations';
import { DataTable } from '../ui/DataTable';
import { Button, DisclosureSection, PageHeader, SegmentedControl } from '../ui/Primitives';

type DatasetKey = 'fleet' | 'cycles' | 'production' | 'scenarios' | 'blockmodel' | 'imported';

export function DataExplorerModule() {
  const { fleet, cycleRecords, shiftProduction, scenarioEvaluations, config, oreCutoffGrade, pushToast } = useMine();
  const [dataset, setDataset] = useState<DatasetKey>('fleet');
  const [importedName, setImportedName] = useState<string>('');
  const [importedHeaders, setImportedHeaders] = useState<string[]>([]);
  const [importedRows, setImportedRows] = useState<Record<string, string>[]>([]);
  const [cleanReport, setCleanReport] = useState<{ dataset: DatasetKey; result: TelemetryCleanResult } | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const handleImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const text = typeof reader.result === 'string' ? reader.result : '';
      const parsed = parseCsvText(text);
      if (parsed.headers.length === 0) {
        pushToast('error', 'Import failed', 'Selected file contained no valid CSV headers.');
        return;
      }
      setImportedName(file.name);
      setImportedHeaders(parsed.headers);
      setImportedRows(parsed.rows);
      setCleanReport(null);
      setDataset('imported');
      pushToast('success', 'CSV imported', `Loaded ${parsed.rows.length} rows from ${file.name}.`);
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const { rows, columns, filename } = useMemo(() => {
    if (dataset === 'fleet') {
      const data = fleet.map((u) => ({
        id: u.id,
        type: u.type,
        model: u.model,
        status: u.status,
        location: u.location,
        payloadTonnes: u.payloadTonnes,
        utilizationPct: u.utilizationPct,
        cycleTimeMin: u.cycleTimeMin,
        fuelRateLph: u.fuelRateLph,
        healthScore: u.healthScore,
      }));
      const cols: TableColumn<(typeof data)[0]>[] = Object.keys(data[0] ?? {}).map((k) => ({
        accessorKey: k as keyof (typeof data)[0] & string,
        header: k,
        meta: { align: typeof (data[0] as Record<string, unknown>)[k] === 'number' ? 'right' : 'left' },
      }));
      return { rows: data as Record<string, any>[], columns: cols as TableColumn<Record<string, any>>[], filename: 'mineflow-fleet.csv' };
    }

    if (dataset === 'cycles') {
      const cols: TableColumn<Record<string, any>>[] = [
        { accessorKey: 'id', header: 'Cycle ID' },
        { accessorKey: 'truckId', header: 'Truck' },
        { accessorKey: 'excavatorId', header: 'Excavator' },
        { accessorKey: 'routeId', header: 'Route' },
        { accessorKey: 'shift', header: 'Shift' },
        { accessorKey: 'spottingMin', header: 'Spotting (m)', meta: { align: 'right' } },
        { accessorKey: 'loadingMin', header: 'Loading (m)', meta: { align: 'right' } },
        { accessorKey: 'loadedTravelMin', header: 'Loaded (m)', meta: { align: 'right' } },
        { accessorKey: 'dumpingMin', header: 'Dumping (m)', meta: { align: 'right' } },
        { accessorKey: 'emptyReturnMin', header: 'Empty (m)', meta: { align: 'right' } },
        { accessorKey: 'totalMin', header: 'Total (m)', meta: { align: 'right' } },
      ];
      return { rows: cycleRecords as Record<string, any>[], columns: cols, filename: 'mineflow-cycles.csv' };
    }

    if (dataset === 'production') {
      const cols: TableColumn<Record<string, any>>[] = [
        { accessorKey: 'hour', header: 'Hour' },
        { accessorKey: 'shift', header: 'Shift' },
        { accessorKey: 'actualTonnes', header: 'Actual (t)', meta: { align: 'right' } },
        { accessorKey: 'plannedTonnes', header: 'Planned (t)', meta: { align: 'right' } },
        { accessorKey: 'overburden', header: 'Overburden (t)', meta: { align: 'right' } },
        { accessorKey: 'highGradeOre', header: 'High-Grade (t)', meta: { align: 'right' } },
        { accessorKey: 'lowGradeOre', header: 'Low-Grade (t)', meta: { align: 'right' } },
        { accessorKey: 'fuelLiters', header: 'Fuel (L)', meta: { align: 'right' } },
      ];
      return { rows: shiftProduction as Record<string, any>[], columns: cols, filename: 'mineflow-production.csv' };
    }

    if (dataset === 'scenarios') {
      const cols: TableColumn<Record<string, any>>[] = [
        { accessorKey: 'name', header: 'Scenario' },
        { accessorKey: 'productionTph', header: 'Output (t/h)', meta: { align: 'right' } },
        { accessorKey: 'avgCycleTimeMin', header: 'Cycle (min)', meta: { align: 'right' } },
        { accessorKey: 'utilizationPct', header: 'Util (%)', meta: { align: 'right' } },
        { accessorKey: 'fuelPerTonne', header: 'Fuel (L/t)', meta: { align: 'right' } },
        { accessorKey: 'costPerTonneUsd', header: 'Cost ($/t)', meta: { align: 'right' } },
        { accessorKey: 'netMarginPerTonneUsd', header: 'Margin ($/t)', meta: { align: 'right' } },
      ];
      return { rows: scenarioEvaluations as Record<string, any>[], columns: cols, filename: 'mineflow-scenarios.csv' };
    }

    if (dataset === 'blockmodel') {
      const blocks = generateOreBlockModel(config.benchCount).map((b) => {
        const cls = classifyOreBlock(b.gradeGt, oreCutoffGrade);
        return {
          id: b.id,
          benchLevel: b.benchLevel,
          rockType: b.rockType,
          gradeGt: b.gradeGt,
          classification: cls.label,
          tonnes: b.tonnes,
          x: b.x,
          z: b.z,
        };
      });
      const cols: TableColumn<Record<string, any>>[] = [
        { accessorKey: 'id', header: 'Block ID' },
        { accessorKey: 'benchLevel', header: 'Bench' },
        { accessorKey: 'rockType', header: 'Rock Type' },
        { accessorKey: 'gradeGt', header: 'Grade (g/t)', meta: { align: 'right' } },
        { accessorKey: 'classification', header: 'Classification' },
        { accessorKey: 'tonnes', header: 'Tonnes', meta: { align: 'right' } },
        { accessorKey: 'x', header: 'East (m)', meta: { align: 'right' } },
        { accessorKey: 'z', header: 'North (m)', meta: { align: 'right' } },
      ];
      return { rows: blocks as Record<string, any>[], columns: cols, filename: 'mineflow-ore-blocks.csv' };
    }

    const cols: TableColumn<Record<string, any>>[] = importedHeaders.map((h) => ({
      accessorKey: h,
      header: h,
    }));
    return { rows: importedRows, columns: cols, filename: importedName || 'imported-data.csv' };
  }, [dataset, fleet, cycleRecords, shiftProduction, scenarioEvaluations, config.benchCount, oreCutoffGrade, importedHeaders, importedRows, importedName]);

  const activeClean = cleanReport && cleanReport.dataset === dataset ? cleanReport.result : null;
  const displayRows = activeClean ? activeClean.cleanedRows : rows;

  const handleRunClean = () => {
    const result = runTelemetryCleanPipeline(rows);
    setCleanReport({ dataset, result });
    pushToast(
      'success',
      'Telemetry pipeline complete',
      `Quality ${result.qualityScoreBefore}% -> ${result.qualityScoreAfter}% (${result.totalFixes} fixes, ${result.rowsRemoved} rows removed).`,
    );
  };

  const tabOptions: { value: DatasetKey; label: string }[] = [
    { value: 'fleet', label: 'Fleet' },
    { value: 'cycles', label: 'Cycles' },
    { value: 'production', label: 'Production' },
    { value: 'scenarios', label: 'Scenarios' },
    { value: 'blockmodel', label: 'Ore Blocks' },
    ...(importedRows.length > 0 ? [{ value: 'imported' as const, label: 'Imported CSV' }] : []),
  ];

  return (
    <div className="space-y-5">
      <PageHeader
        meta="Data Browser · 9-Step Local Cleaning Pipeline"
        title="Data Explorer"
        subtitle="Browse, audit, clean telemetry locally in your browser without leaving the device, or import and export CSV datasets."
        actions={
          <>
            <input ref={fileRef} type="file" accept=".csv,text/csv" onChange={handleImport} className="hidden" />
            <Button variant="secondary" onClick={() => fileRef.current?.click()}>
              <Upload className="w-3.5 h-3.5 text-[#6E6E73]" />
              <span>Import CSV</span>
            </Button>
            <Button variant="primary" onClick={handleRunClean}>
              <Sparkles className="w-3.5 h-3.5" />
              <span>Clean dataset</span>
            </Button>
          </>
        }
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <SegmentedControl
          options={tabOptions}
          value={dataset}
          onChange={(next) => {
            setDataset(next);
          }}
        />
        <span className="text-[12px] font-mono tabular-nums text-[#86868B]">
          {dataset === 'imported' ? importedName : `${displayRows.length} rows`}
          {activeClean ? ` · cleaned (${activeClean.qualityScoreAfter}%)` : ''}
        </span>
      </div>

      {activeClean && (
        <DisclosureSection
          icon={<CheckCircle2 className="w-4 h-4 text-[#15803D]" />}
          title="9-Step Telemetry Cleaning Report"
          description="Executed locally with zero uploads. Re-run anytime or revert to original records."
          summary={`Quality ${activeClean.qualityScoreBefore}% → ${activeClean.qualityScoreAfter}% · ${activeClean.totalFixes} fixes`}
          defaultOpen
        >
          <div className="space-y-3">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
              {activeClean.steps.map((st) => (
                <div
                  key={st.step}
                  className="flex items-start justify-between gap-2 px-3 py-2 rounded-[8px] bg-[#FAFAFC] border border-[#E5E5EA]"
                >
                  <div className="min-w-0">
                    <div className="text-[12px] font-medium text-[#1D1D1F] truncate">
                      {st.step}. {st.name}
                    </div>
                    <div className="text-[11px] text-[#6E6E73] leading-snug mt-0.5">{st.detail}</div>
                  </div>
                  <span className={`font-mono text-[11.5px] tabular-nums shrink-0 ${st.fixedCount > 0 ? 'text-[#0071E3] font-semibold' : 'text-[#86868B]'}`}>
                    {st.fixedCount}
                  </span>
                </div>
              ))}
            </div>
            <div className="flex justify-end gap-2 pt-1">
              <Button size="xs" variant="secondary" onClick={() => setCleanReport(null)}>
                Revert raw data
              </Button>
            </div>
          </div>
        </DisclosureSection>
      )}

      <DataTable
        key={`${dataset}-${activeClean ? 'clean' : 'raw'}`}
        data={displayRows}
        columns={columns}
        dense
        pageSize={15}
        searchPlaceholder={`Search ${dataset} records...`}
        onExportCsv={() => {
          const outName = activeClean ? filename.replace('.csv', '-cleaned.csv') : filename;
          downloadTextFile(outName, serializeToCsv(displayRows));
          pushToast('success', 'Dataset exported', `Downloaded ${displayRows.length} rows as ${outName}.`);
        }}
      />
    </div>
  );
}
