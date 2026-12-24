import { useMemo, useState } from 'react';
import type { TableColumn } from '../ui/DataTable';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ChevronDown, ChevronRight, MapPin } from 'lucide-react';
import { useMine } from '../../context/MineContext';
import { STATUS_LABELS, downloadTextFile, serializeToCsv } from '../../simulation/engine';
import type { EquipmentStatus, EquipmentType, EquipmentUnit } from '../../types/mine';
import { DataTable } from '../ui/DataTable';
import { Button, Drawer, KpiCard, PageHeader, SegmentedControl, StatusText } from '../ui/Primitives';

export function FleetModule() {
  const {
    fleet,
    selectedEquipmentId,
    setSelectedEquipmentId,
    setActiveModule,
    reassignTruck,
    pushToast,
  } = useMine();

  const [typeFilter, setTypeFilter] = useState<'all' | EquipmentType>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'operating' | 'queued' | 'maintenance'>('all');
  const [drawerOpen, setDrawerOpen] = useState(false);

  const excavators = useMemo(() => fleet.filter((u) => u.type === 'excavator'), [fleet]);

  const filteredFleet = useMemo(() => {
    return fleet.filter((u) => {
      if (typeFilter !== 'all' && u.type !== typeFilter) return false;
      if (statusFilter === 'operating' && (u.status === 'maintenance' || u.status === 'down' || u.status === 'queued')) return false;
      if (statusFilter === 'queued' && u.status !== 'queued') return false;
      if (statusFilter === 'maintenance' && u.status !== 'maintenance' && u.status !== 'down') return false;
      return true;
    });
  }, [fleet, typeFilter, statusFilter]);

  const activeUnit = useMemo(
    () => (selectedEquipmentId ? fleet.find((u) => u.id === selectedEquipmentId) ?? null : null),
    [fleet, selectedEquipmentId],
  );

  const statusTone = (status: EquipmentStatus) => {
    if (status === 'maintenance' || status === 'down') return 'critical' as const;
    if (status === 'queued' || status === 'idle') return 'warning' as const;
    if (status === 'loading' || status === 'dumping') return 'info' as const;
    return 'ok' as const;
  };

  const columns = useMemo<TableColumn<EquipmentUnit>[]>(
    () => [
      {
        id: 'expander',
        header: () => null,
        enableSorting: false,
        enableHiding: false,
        cell: ({ row }) => (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              row.toggleExpanded();
            }}
            aria-label={`Toggle details for ${row.original.id}`}
            className="p-0.5 text-[#8B96A3] hover:text-[#17212B] cursor-pointer"
          >
            {row.getIsExpanded() ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
          </button>
        ),
      },
      {
        accessorKey: 'id',
        header: 'Unit ID',
        cell: ({ row }) => <span className="font-mono font-semibold text-[#17212B]">{row.original.id}</span>,
      },
      {
        accessorKey: 'model',
        header: 'Equipment model',
        cell: ({ row }) => (
          <div>
            <div className="text-[#17212B] font-medium leading-tight">{row.original.model}</div>
            <div className="text-[11px] text-[#8B96A3] capitalize">{row.original.type}</div>
          </div>
        ),
      },
      {
        accessorKey: 'status',
        header: 'Status',
        cell: ({ row }) => (
          <StatusText label={STATUS_LABELS[row.original.status]} tone={statusTone(row.original.status)} />
        ),
      },
      {
        accessorKey: 'location',
        header: 'Location',
        cell: ({ row }) => <span className="text-[#647181]">{row.original.location}</span>,
      },
      {
        accessorKey: 'assignedExcavatorId',
        header: 'Shovel',
        cell: ({ row }) => (
          <span className="font-mono text-[#17212B]">
            {row.original.assignedExcavatorId ?? '-'}
          </span>
        ),
      },
      {
        accessorKey: 'payloadTonnes',
        header: 'Payload (t)',
        meta: { align: 'right' },
        cell: ({ row }) => (row.original.payloadTonnes > 0 ? `${row.original.payloadTonnes} t` : '-'),
      },
      {
        accessorKey: 'utilizationPct',
        header: 'Utilization',
        meta: { align: 'right' },
        cell: ({ row }) => `${row.original.utilizationPct.toFixed(1)}%`,
      },
      {
        accessorKey: 'cycleTimeMin',
        header: 'Cycle (min)',
        meta: { align: 'right' },
        cell: ({ row }) => (row.original.cycleTimeMin > 0 ? row.original.cycleTimeMin.toFixed(2) : '-'),
      },
      {
        accessorKey: 'healthScore',
        header: 'Health',
        meta: { align: 'right' },
        cell: ({ row }) => {
          const h = row.original.healthScore;
          return (
            <span className={h < 60 ? 'text-[#B91C1C] font-medium' : h < 75 ? 'text-[#B45309]' : 'text-[#15803D]'}>
              {h}
            </span>
          );
        },
      },
    ],
    [],
  );

  const handleExport = () => {
    const csv = serializeToCsv(
      filteredFleet.map((u) => ({
        id: u.id,
        name: u.name,
        model: u.model,
        type: u.type,
        status: u.status,
        location: u.location,
        benchLevel: u.benchLevel,
        assignedExcavator: u.assignedExcavatorId ?? '',
        payloadTonnes: u.payloadTonnes,
        speedKmh: u.speedKmh,
        utilizationPct: u.utilizationPct,
        availabilityPct: u.availabilityPct,
        cycleTimeMin: u.cycleTimeMin,
        fuelRateLph: u.fuelRateLph,
        healthScore: u.healthScore,
        maintenanceStatus: u.maintenanceStatus,
      })),
    );
    downloadTextFile('mineflow-fleet-status.csv', csv);
    pushToast('success', 'CSV exported', `${filteredFleet.length} equipment rows downloaded.`);
  };

  return (
    <div className="space-y-5">
      <PageHeader
        meta="Fleet Dispatch · Live Operational Table"
        title="Fleet Management"
        subtitle="Filter, inspect, and reassign active haul trucks, excavators, dozers, graders, and support equipment."
        actions={
          <Button variant="secondary" onClick={() => setActiveModule('twin')}>
            <MapPin className="w-3.5 h-3.5 text-[#647181]" />
            <span>Locate on 3D Twin</span>
          </Button>
        }
      />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <KpiCard label="Total fleet units" value={fleet.length} context="Excavators, trucks & support" />
        <KpiCard
          label="Operating now"
          value={fleet.filter((u) => u.status !== 'maintenance' && u.status !== 'down').length}
          context="Available & dispatched"
        />
        <KpiCard
          label="Queued at faces"
          value={fleet.filter((u) => u.status === 'queued').length}
          deltaTone="warning"
          context="Waiting for spot/load"
        />
        <KpiCard
          label="Mean health score"
          value={(fleet.reduce((s, u) => s + u.healthScore, 0) / Math.max(1, fleet.length)).toFixed(0)}
          unit="/ 100"
          context="Composite telemetry index"
        />
      </div>

      <DataTable
        data={filteredFleet}
        columns={columns}
        getRowId={(r) => r.id}
        selectedRowId={selectedEquipmentId}
        searchPlaceholder="Search ID, model, location..."
        onExportCsv={handleExport}
        onRowClick={(unit) => {
          setSelectedEquipmentId(unit.id);
          setDrawerOpen(true);
        }}
        toolbarExtra={
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Filter by equipment type"
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value as 'all' | EquipmentType)}
              className="h-8 px-2.5 text-[12px] bg-[#F5F7FA] border border-[#E4E9EF] rounded-[7px] text-[#17212B] cursor-pointer"
            >
              <option value="all">All types</option>
              <option value="truck">Haul trucks</option>
              <option value="excavator">Excavators</option>
              <option value="dozer">Dozers</option>
              <option value="grader">Graders</option>
              <option value="support">Support</option>
            </select>
            <SegmentedControl
              size="xs"
              value={statusFilter}
              onChange={setStatusFilter}
              options={[
                { value: 'all', label: 'All' },
                { value: 'operating', label: 'Operating' },
                { value: 'queued', label: 'Queued' },
                { value: 'maintenance', label: 'Maint.' },
              ]}
            />
          </div>
        }
        renderSubComponent={(u) => (
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-4 text-[12px]">
            <div>
              <div className="text-[11px] text-[#8B96A3]">Operator</div>
              <div className="text-[#17212B] font-medium mt-0.5">{u.operator}</div>
            </div>
            <div>
              <div className="text-[11px] text-[#8B96A3]">Engine hours</div>
              <div className="font-mono tabular-nums text-[#17212B] mt-0.5">{u.engineHours.toLocaleString()} h</div>
            </div>
            <div>
              <div className="text-[11px] text-[#8B96A3]">Fuel rate</div>
              <div className="font-mono tabular-nums text-[#17212B] mt-0.5">{u.fuelRateLph.toFixed(1)} L/h</div>
            </div>
            <div>
              <div className="text-[11px] text-[#8B96A3]">Vibration</div>
              <div className="font-mono tabular-nums text-[#17212B] mt-0.5">{u.vibrationMmS} mm/s</div>
            </div>
            <div>
              <div className="text-[11px] text-[#8B96A3]">Coolant temp</div>
              <div className="font-mono tabular-nums text-[#17212B] mt-0.5">{u.coolantTempC} °C</div>
            </div>
            <div>
              <div className="text-[11px] text-[#8B96A3]">Next service</div>
              <div className="font-mono tabular-nums text-[#17212B] mt-0.5">in {u.nextServiceHours} h</div>
            </div>
          </div>
        )}
      />

      {/* Equipment Detail Drawer */}
      <Drawer
        open={drawerOpen && Boolean(activeUnit)}
        onClose={() => setDrawerOpen(false)}
        title={activeUnit ? `${activeUnit.id} · ${activeUnit.name}` : 'Equipment detail'}
        subtitle={activeUnit ? `${activeUnit.model} · ${activeUnit.benchLevel}` : ''}
      >
        {activeUnit && (
          <div className="space-y-5 text-[12.5px]">
            <div className="flex items-center justify-between">
              <StatusText label={STATUS_LABELS[activeUnit.status]} tone={statusTone(activeUnit.status)} />
              <Button
                size="xs"
                variant="secondary"
                onClick={() => {
                  setDrawerOpen(false);
                  setActiveModule('twin');
                }}
              >
                Track in 3D Twin
              </Button>
            </div>

            <div className="grid grid-cols-2 gap-3 pb-4 border-b border-[#E4E9EF]">
              <div>
                <div className="text-[11px] text-[#8B96A3]">Utilization</div>
                <div className="font-mono text-[16px] font-semibold tabular-nums mt-0.5">
                  {activeUnit.utilizationPct.toFixed(1)}%
                </div>
              </div>
              <div>
                <div className="text-[11px] text-[#8B96A3]">Availability</div>
                <div className="font-mono text-[16px] font-semibold tabular-nums mt-0.5">
                  {activeUnit.availabilityPct.toFixed(1)}%
                </div>
              </div>
              <div>
                <div className="text-[11px] text-[#8B96A3]">Shift tonnes</div>
                <div className="font-mono text-[16px] font-semibold tabular-nums mt-0.5">
                  {activeUnit.shiftTonnes.toLocaleString()} t
                </div>
              </div>
              <div>
                <div className="text-[11px] text-[#8B96A3]">Health index</div>
                <div className="font-mono text-[16px] font-semibold tabular-nums mt-0.5">
                  {activeUnit.healthScore} / 100
                </div>
              </div>
            </div>

            {/* Shovel reassignment control for trucks */}
            {activeUnit.type === 'truck' && (
              <div className="space-y-2 pb-4 border-b border-[#E4E9EF]">
                <label htmlFor="assign-shovel" className="text-[12px] font-semibold text-[#17212B] block">
                  Assigned loading excavator
                </label>
                <div className="flex items-center gap-2">
                  <select
                    id="assign-shovel"
                    value={activeUnit.assignedExcavatorId ?? ''}
                    onChange={(e) => reassignTruck(activeUnit.id, e.target.value)}
                    className="flex-1 h-8 px-2.5 rounded-[7px] border border-[#E4E9EF] bg-[#F5F7FA] text-[12.5px]"
                  >
                    {excavators.map((ex) => (
                      <option key={ex.id} value={ex.id}>
                        {ex.id} - {ex.location}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            )}

            {/* Historical utilization chart */}
            <div>
              <h3 className="text-[12.5px] font-semibold text-[#17212B] mb-2">Hourly utilization trend</h3>
              <div className="h-[150px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={activeUnit.utilizationHistory} margin={{ top: 6, right: 6, left: -24, bottom: 0 }}>
                    <CartesianGrid stroke="#EEF2F6" vertical={false} />
                    <XAxis dataKey="hour" tick={{ fill: '#8B96A3', fontSize: 10 }} axisLine={false} tickLine={false} />
                    <YAxis domain={[0, 100]} tick={{ fill: '#8B96A3', fontSize: 10 }} axisLine={false} tickLine={false} />
                    <Tooltip contentStyle={{ fontSize: '12px', borderRadius: '8px', border: '1px solid #E4E9EF' }} />
                    <Area type="monotone" dataKey="value" name="Utilization %" stroke="#2563EB" fill="#2563EB" fillOpacity={0.1} strokeWidth={1.75} />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Maintenance history */}
            <div>
              <h3 className="text-[12.5px] font-semibold text-[#17212B] mb-2">Maintenance history</h3>
              <div className="divide-y divide-[#EEF2F6] border border-[#E4E9EF] rounded-[8px]">
                {activeUnit.maintenanceHistory.map((m) => (
                  <div key={m.id} className="px-3 py-2.5">
                    <div className="flex items-center justify-between text-[11.5px]">
                      <span className="font-semibold text-[#17212B]">{m.component}</span>
                      <span className="font-mono text-[#8B96A3]">{m.date}</span>
                    </div>
                    <div className="text-[11px] text-[#647181] mt-0.5">
                      {m.type} · {m.downtimeHours}h down · {m.technician}
                    </div>
                    <p className="text-[11px] text-[#8B96A3] mt-0.5">{m.notes}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </Drawer>
    </div>
  );
}
