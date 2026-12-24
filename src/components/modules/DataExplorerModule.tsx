import React, { useMemo, useRef, useState } from 'react';
import type { TableColumn } from '../ui/DataTable';
import { Upload } from 'lucide-react';
import { useMine } from '../../context/MineContext';
import { downloadTextFile, parseCsvText, serializeToCsv } from '../../simulation/engine';
import { DataTable } from '../ui/DataTable';
import { Button, PageHeader, SegmentedControl } from '../ui/Primitives';

type DatasetKey = 'fleet' | 'cycles' | 'production' | 'scenarios' | 'imported';

export function DataExplorerModule() {
  const { fleet, cycleRecords, shiftProduction, scenarioEvaluations, pushToast } = useMine();
  const [dataset, setDataset] = useState<DatasetKey>('fleet');
  const [importedName, setImportedName] = useState<string>('');
  const [importedHeaders, setImportedHeaders] = useState<string[]>([]);
  const [importedRows, setImportedRows] = useState<Record<string, string>[]>([]);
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

    const cols: TableColumn<Record<string, any>>[] = importedHeaders.map((h) => ({
      accessorKey: h,
      header: h,
    }));
    return { rows: importedRows, columns: cols, filename: importedName || 'imported-data.csv' };
  }, [dataset, fleet, cycleRecords, shiftProduction, scenarioEvaluations, importedHeaders, importedRows, importedName]);

  const tabOptions: { value: DatasetKey; label: string }[] = [
    { value: 'fleet', label: 'Fleet' },
    { value: 'cycles', label: 'Cycles' },
    { value: 'production', label: 'Production' },
    { value: 'scenarios', label: 'Scenarios' },
    ...(importedRows.length > 0 ? [{ value: 'imported' as const, label: 'Imported CSV' }] : []),
  ];

  return (
    <div className="space-y-5">
      <PageHeader
        meta="Synthetic Data Browser · Local CSV Import & Export"
        title="Data Explorer"
        subtitle="Browse, sort, search, export generated simulation datasets to CSV, or inspect local CSV files directly in the browser."
        actions={
          <>
            <input ref={fileRef} type="file" accept=".csv,text/csv" onChange={handleImport} className="hidden" />
            <Button variant="secondary" onClick={() => fileRef.current?.click()}>
              <Upload className="w-3.5 h-3.5 text-[#647181]" />
              <span>Import local CSV</span>
            </Button>
          </>
        }
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <SegmentedControl options={tabOptions} value={dataset} onChange={setDataset} />
        <span className="text-[12px] font-mono tabular-nums text-[#8B96A3]">
          {dataset === 'imported' ? importedName : `${rows.length} rows available`}
        </span>
      </div>

      <DataTable
        key={dataset}
        data={rows}
        columns={columns}
        dense
        pageSize={15}
        searchPlaceholder={`Search ${dataset} records...`}
        onExportCsv={() => {
          downloadTextFile(filename, serializeToCsv(rows));
          pushToast('success', 'Dataset exported', `Downloaded ${rows.length} rows as ${filename}.`);
        }}
      />
    </div>
  );
}
