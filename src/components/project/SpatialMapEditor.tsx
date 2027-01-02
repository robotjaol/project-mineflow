import React, { useMemo, useRef, useState } from 'react';
import {
  Download,
  MapPin,
  Move,
  Plus,
  RotateCcw,
  Route,
  Trash2,
  Upload,
  Waypoints,
} from 'lucide-react';
import type {
  GeoPoint2D,
  HaulRouteLink,
  MineProject,
  SpatialNode,
  SpatialNodeKind,
} from '../../domain/types';
import {
  computePolygonAreaHa,
  convertDistance,
  convertShortLength,
  formatArea,
  formatDistance,
  formatShortLength,
} from '../../domain/units';

interface SpatialMapEditorProps {
  project: MineProject;
  onChange: (updater: (prev: MineProject) => MineProject) => void;
  compact?: boolean;
  readOnly?: boolean;
}

const NODE_KIND_META: Record<SpatialNodeKind, { label: string; color: string; short: string }> = {
  pit: { label: 'Pit Center', color: '#1D1D1F', short: 'PIT' },
  loading_point: { label: 'Loading Point', color: '#0071E3', short: 'LD' },
  dumping_area: { label: 'Dumping Area', color: '#D97706', short: 'DM' },
  waste_facility: { label: 'Waste Facility', color: '#B45309', short: 'WF' },
  stockpile: { label: 'Stockpile', color: '#15803D', short: 'SP' },
  processing_facility: { label: 'Processing Plant', color: '#6D28D9', short: 'CR' },
  workshop: { label: 'Workshop', color: '#475569', short: 'WS' },
  fuel_station: { label: 'Fuel Station', color: '#B91C1C', short: 'FL' },
  maintenance_zone: { label: 'Maintenance Zone', color: '#64748B', short: 'MZ' },
  drainage: { label: 'Drainage Sump', color: '#0284C7', short: 'DR' },
};

type EditorTool = 'select' | 'boundary' | 'node' | 'route';
type EditorTab = 'nodes' | 'routes' | 'boundary';

type DragTarget =
  | { kind: 'vertex'; index: number }
  | { kind: 'node'; id: string }
  | { kind: 'waypoint'; routeId: string; index: number };

const CANVAS_HALF = 220;

function computePolylineKm(points: GeoPoint2D[], factor = 1.08): number {
  if (points.length < 2) return 0.25;
  let totalM = 0;
  for (let i = 1; i < points.length; i++) {
    const dx = points[i].x - points[i - 1].x;
    const dy = points[i].y - points[i - 1].y;
    totalM += Math.sqrt(dx * dx + dy * dy);
  }
  return Number(Math.max(0.15, (totalM / 1000) * factor).toFixed(2));
}

function buildSmoothCurvePath(pts: { sx: number; sy: number }[]): string {
  if (pts.length === 0) return '';
  if (pts.length === 1) return `M ${pts[0].sx} ${pts[0].sy}`;
  if (pts.length === 2) return `M ${pts[0].sx} ${pts[0].sy} L ${pts[1].sx} ${pts[1].sy}`;
  // Catmull-Rom to cubic Bezier conversion for silky curved haul roads
  let d = `M ${pts[0].sx.toFixed(1)} ${pts[0].sy.toFixed(1)}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[Math.min(pts.length - 1, i + 2)];
    const cp1x = p1.sx + (p2.sx - p0.sx) / 6;
    const cp1y = p1.sy + (p2.sy - p0.sy) / 6;
    const cp2x = p2.sx - (p3.sx - p1.sx) / 6;
    const cp2y = p2.sy - (p3.sy - p1.sy) / 6;
    d += ` C ${cp1x.toFixed(1)} ${cp1y.toFixed(1)}, ${cp2x.toFixed(1)} ${cp2y.toFixed(1)}, ${p2.sx.toFixed(1)} ${p2.sy.toFixed(1)}`;
  }
  return d;
}

export function SpatialMapEditor({
  project,
  onChange,
  compact = false,
  readOnly = false,
}: SpatialMapEditorProps) {
  const [tool, setTool] = useState<EditorTool>(readOnly ? 'select' : 'select');
  const [activeTab, setActiveTab] = useState<EditorTab>('nodes');
  const [newNodeKind, setNewNodeKind] = useState<SpatialNodeKind>('loading_point');
  const [routeDraftFrom, setRouteDraftFrom] = useState<string | null>(null);
  const [selectedRouteId, setSelectedRouteId] = useState<string | null>(null);
  const [dragTarget, setDragTarget] = useState<DragTarget | null>(null);
  const [fitMode, setFitMode] = useState<'nodes' | 'boundary'>(
    project.spatialNodes.length >= 2 ? 'nodes' : 'boundary',
  );
  const [importError, setImportError] = useState<string | null>(null);
  const [manualVertex, setManualVertex] = useState({ x: '', y: '', elev: '0' });
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const movedDuringDragRef = useRef(false);

  const bounds = useMemo(() => {
    const useNodesOnly = fitMode === 'nodes' && project.spatialNodes.length >= 2;
    const xs = useNodesOnly
      ? [
          ...project.spatialNodes.map((n) => n.x),
          ...project.routes.flatMap((r) => (r.waypoints ?? []).map((w) => w.x)),
        ]
      : [
          ...project.siteBoundary.vertices.map((v) => v.x),
          ...project.spatialNodes.map((n) => n.x),
          ...project.routes.flatMap((r) => (r.waypoints ?? []).map((w) => w.x)),
        ];
    const ys = useNodesOnly
      ? [
          ...project.spatialNodes.map((n) => n.y),
          ...project.routes.flatMap((r) => (r.waypoints ?? []).map((w) => w.y)),
        ]
      : [
          ...project.siteBoundary.vertices.map((v) => v.y),
          ...project.spatialNodes.map((n) => n.y),
          ...project.routes.flatMap((r) => (r.waypoints ?? []).map((w) => w.y)),
        ];
    const raw = Math.max(
      useNodesOnly ? 160 : CANVAS_HALF,
      ...xs.map((x) => Math.abs(x)),
      ...ys.map((y) => Math.abs(y)),
    );
    return raw * 1.24 + 40;
  }, [fitMode, project.siteBoundary.vertices, project.spatialNodes, project.routes]);

  const svgSize = 460;
  const toSvg = (x: number, y: number) => ({
    sx: ((x + bounds) / (bounds * 2)) * svgSize,
    sy: ((bounds - y) / (bounds * 2)) * svgSize,
  });

  const clientToWorld = (clientX: number, clientY: number): GeoPoint2D => {
    const el = svgRef.current;
    if (!el) return { x: 0, y: 0, elevationM: project.siteBoundary.elevationDatumM };
    const rect = el.getBoundingClientRect();
    const nx = Math.max(0, Math.min(1, (clientX - rect.left) / Math.max(1, rect.width)));
    const ny = Math.max(0, Math.min(1, (clientY - rect.top) / Math.max(1, rect.height)));
    return {
      x: Math.round((nx * 2 - 1) * bounds),
      y: Math.round((1 - ny * 2) * bounds),
      elevationM: project.siteBoundary.elevationDatumM,
    };
  };

  const getRouteControlPoints = (rt: HaulRouteLink, from: SpatialNode, to: SpatialNode): GeoPoint2D[] => {
    const wps = rt.waypoints ?? [];
    if (wps.length === 0) return [{ x: from.x, y: from.y, elevationM: from.elevationM }, { x: to.x, y: to.y, elevationM: to.elevationM }];
    return [
      { x: from.x, y: from.y, elevationM: from.elevationM },
      ...wps,
      { x: to.x, y: to.y, elevationM: to.elevationM },
    ];
  };

  const recalcRouteStats = (rt: HaulRouteLink, nodes: SpatialNode[], nextWaypoints?: GeoPoint2D[]): HaulRouteLink => {
    const from = nodes.find((n) => n.id === rt.fromNodeId);
    const to = nodes.find((n) => n.id === rt.toNodeId);
    if (!from || !to) return nextWaypoints ? { ...rt, waypoints: nextWaypoints } : rt;
    const wps = nextWaypoints ?? rt.waypoints ?? [];
    const pts = [{ x: from.x, y: from.y }, ...wps, { x: to.x, y: to.y }];
    const distKm = computePolylineKm(pts, wps.length > 0 ? 1.04 : 1.25);
    const elevDiff = to.elevationM - from.elevationM;
    const gradePct = Number(
      Math.max(-12, Math.min(12, (elevDiff / Math.max(80, distKm * 1000)) * 100)).toFixed(1),
    );
    return {
      ...rt,
      waypoints: wps,
      distanceKm: distKm,
      avgGradePct: gradePct,
      isRamp: Math.abs(gradePct) >= 5,
    };
  };

  const addBoundaryVertex = (pt: GeoPoint2D) => {
    if (readOnly) return;
    onChange((prev) => {
      const vertices = [...prev.siteBoundary.vertices, pt];
      return {
        ...prev,
        siteBoundary: { ...prev.siteBoundary, vertices, areaHa: computePolygonAreaHa(vertices) },
      };
    });
  };

  const removeBoundaryVertex = (idx: number) => {
    if (readOnly) return;
    onChange((prev) => {
      const vertices = prev.siteBoundary.vertices.filter((_, i) => i !== idx);
      return {
        ...prev,
        siteBoundary: { ...prev.siteBoundary, vertices, areaHa: computePolygonAreaHa(vertices) },
      };
    });
  };

  const addNodeAt = (pt: GeoPoint2D, kind: SpatialNodeKind = newNodeKind) => {
    if (readOnly) return;
    onChange((prev) => {
      const meta = NODE_KIND_META[kind];
      const count = prev.spatialNodes.filter((n) => n.kind === kind).length + 1;
      const node: SpatialNode = {
        id: `${meta.short}-${String(count).padStart(2, '0')}-${Math.random().toString(36).slice(2, 5)}`,
        name: `${meta.label} ${count}`,
        kind,
        x: pt.x,
        y: pt.y,
        elevationM: pt.elevationM ?? prev.siteBoundary.elevationDatumM,
        radiusM: kind === 'pit' ? Math.max(40, Math.round(prev.pitGeometry.pitRadiusM * 0.4)) : 18,
        benchLevel: `EL ${Math.round(pt.elevationM ?? prev.siteBoundary.elevationDatumM)}m`,
        materialClass:
          kind === 'loading_point'
            ? 'high_grade_ore'
            : kind === 'dumping_area' || kind === 'waste_facility'
              ? 'overburden'
              : undefined,
      };
      return { ...prev, spatialNodes: [...prev.spatialNodes, node] };
    });
  };

  const updateNode = (id: string, patch: Partial<SpatialNode>) => {
    if (readOnly) return;
    onChange((prev) => {
      const spatialNodes = prev.spatialNodes.map((n) => (n.id === id ? { ...n, ...patch } : n));
      const routes = prev.routes.map((rt) =>
        rt.fromNodeId === id || rt.toNodeId === id ? recalcRouteStats(rt, spatialNodes) : rt,
      );
      return { ...prev, spatialNodes, routes };
    });
  };

  const deleteNode = (id: string) => {
    if (readOnly) return;
    onChange((prev) => ({
      ...prev,
      spatialNodes: prev.spatialNodes.filter((n) => n.id !== id),
      routes: prev.routes.filter((r) => r.fromNodeId !== id && r.toNodeId !== id),
    }));
  };

  const createRouteBetween = (fromId: string, toId: string) => {
    if (readOnly || fromId === toId) return;
    onChange((prev) => {
      const from = prev.spatialNodes.find((n) => n.id === fromId);
      const to = prev.spatialNodes.find((n) => n.id === toId);
      if (!from || !to) return prev;
      // Add a gentle perpendicular curve control point so new routes are visually distinct & immediately draggable
      const dx = to.x - from.x;
      const dy = to.y - from.y;
      const len = Math.max(1, Math.sqrt(dx * dx + dy * dy));
      const nx = -dy / len;
      const ny = dx / len;
      const bend = Math.min(36, len * 0.16);
      const midWp: GeoPoint2D = {
        x: Math.round((from.x + to.x) * 0.5 + nx * bend),
        y: Math.round((from.y + to.y) * 0.5 + ny * bend),
        elevationM: Math.round((from.elevationM + to.elevationM) * 0.5),
      };
      const id = `RT-${String(prev.routes.length + 1).padStart(2, '0')}`;
      const baseRoute: HaulRouteLink = {
        id,
        name: `${from.name} to ${to.name}`,
        fromNodeId: fromId,
        toNodeId: toId,
        distanceKm: 0.5,
        avgGradePct: 0,
        rollingResistancePct: prev.production.roadRollingResistancePct,
        speedLimitKmh: Math.max(20, prev.production.loadedSpeedKmh),
        surfaceCondition: 'Good',
        materialClass: from.materialClass ?? 'high_grade_ore',
        active: true,
        isRamp: false,
        waypoints: [midWp],
      };
      const route = recalcRouteStats(baseRoute, prev.spatialNodes, [midWp]);
      setSelectedRouteId(id);
      return { ...prev, routes: [...prev.routes, route] };
    });
  };

  const insertWaypointOnRoute = (routeId: string, insertIndex?: number, pt?: GeoPoint2D) => {
    if (readOnly) return;
    onChange((prev) => ({
      ...prev,
      routes: prev.routes.map((rt) => {
        if (rt.id !== routeId) return rt;
        const from = prev.spatialNodes.find((n) => n.id === rt.fromNodeId);
        const to = prev.spatialNodes.find((n) => n.id === rt.toNodeId);
        if (!from || !to) return rt;
        const wps = [...(rt.waypoints ?? [])];
        const allPts = getRouteControlPoints(rt, from, to);
        const segIdx = insertIndex ?? Math.max(0, allPts.length - 2);
        const a = allPts[segIdx] ?? from;
        const b = allPts[segIdx + 1] ?? to;
        const wp: GeoPoint2D = pt ?? {
          x: Math.round((a.x + b.x) / 2),
          y: Math.round((a.y + b.y) / 2),
          elevationM: Math.round(((a.elevationM ?? from.elevationM) + (b.elevationM ?? to.elevationM)) / 2),
        };
        wps.splice(Math.min(wps.length, segIdx), 0, wp);
        return recalcRouteStats(rt, prev.spatialNodes, wps);
      }),
    }));
  };

  const resetRouteCurve = (routeId: string) => {
    if (readOnly) return;
    onChange((prev) => ({
      ...prev,
      routes: prev.routes.map((rt) => (rt.id === routeId ? recalcRouteStats(rt, prev.spatialNodes, []) : rt)),
    }));
  };

  const removeRouteWaypoint = (routeId: string, index: number) => {
    if (readOnly) return;
    onChange((prev) => ({
      ...prev,
      routes: prev.routes.map((rt) => {
        if (rt.id !== routeId) return rt;
        const nextWps = (rt.waypoints ?? []).filter((_, i) => i !== index);
        return recalcRouteStats(rt, prev.spatialNodes, nextWps);
      }),
    }));
  };

  const updateRoute = (id: string, patch: Partial<HaulRouteLink>) => {
    if (readOnly) return;
    onChange((prev) => ({
      ...prev,
      routes: prev.routes.map((r) => (r.id === id ? { ...r, ...patch } : r)),
    }));
  };

  const deleteRoute = (id: string) => {
    if (readOnly) return;
    if (selectedRouteId === id) setSelectedRouteId(null);
    onChange((prev) => ({
      ...prev,
      routes: prev.routes.filter((r) => r.id !== id),
    }));
  };

  const handlePointerMove = (evt: React.PointerEvent<SVGSVGElement>) => {
    if (!dragTarget || readOnly) return;
    movedDuringDragRef.current = true;
    const pt = clientToWorld(evt.clientX, evt.clientY);

    if (dragTarget.kind === 'vertex') {
      onChange((prev) => {
        const vertices = prev.siteBoundary.vertices.map((v, i) =>
          i === dragTarget.index ? { ...v, x: pt.x, y: pt.y } : v,
        );
        return {
          ...prev,
          siteBoundary: { ...prev.siteBoundary, vertices, areaHa: computePolygonAreaHa(vertices) },
        };
      });
    } else if (dragTarget.kind === 'node') {
      onChange((prev) => {
        const spatialNodes = prev.spatialNodes.map((n) =>
          n.id === dragTarget.id ? { ...n, x: pt.x, y: pt.y } : n,
        );
        const routes = prev.routes.map((rt) =>
          rt.fromNodeId === dragTarget.id || rt.toNodeId === dragTarget.id
            ? recalcRouteStats(rt, spatialNodes)
            : rt,
        );
        return { ...prev, spatialNodes, routes };
      });
    } else if (dragTarget.kind === 'waypoint') {
      onChange((prev) => ({
        ...prev,
        routes: prev.routes.map((rt) => {
          if (rt.id !== dragTarget.routeId) return rt;
          const nextWps = (rt.waypoints ?? []).map((wp, i) =>
            i === dragTarget.index ? { ...wp, x: pt.x, y: pt.y } : wp,
          );
          return recalcRouteStats(rt, prev.spatialNodes, nextWps);
        }),
      }));
    }
  };

  const handlePointerUp = () => {
    if (dragTarget) {
      setDragTarget(null);
    }
  };

  const handleCanvasClick = (evt: React.MouseEvent<SVGSVGElement>) => {
    if (readOnly || movedDuringDragRef.current) {
      movedDuringDragRef.current = false;
      return;
    }
    if (tool === 'select') {
      setSelectedRouteId(null);
      return;
    }
    if (tool === 'route') return;
    const pt = clientToWorld(evt.clientX, evt.clientY);
    if (tool === 'boundary') addBoundaryVertex(pt);
    if (tool === 'node') addNodeAt(pt, newNodeKind);
  };

  const handleNodeClick = (evt: React.MouseEvent, node: SpatialNode) => {
    evt.stopPropagation();
    if (movedDuringDragRef.current) {
      movedDuringDragRef.current = false;
      return;
    }
    if (tool !== 'route' || readOnly) return;
    if (!routeDraftFrom) {
      setRouteDraftFrom(node.id);
    } else if (routeDraftFrom === node.id) {
      setRouteDraftFrom(null);
    } else {
      createRouteBetween(routeDraftFrom, node.id);
      setRouteDraftFrom(null);
      setActiveTab('routes');
    }
  };

  const handleImportGeo = (file: File) => {
    if (readOnly) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        let coords: GeoPoint2D[] = [];
        if (parsed?.type === 'FeatureCollection' && Array.isArray(parsed.features)) {
          const poly = parsed.features.find((f: { geometry?: { type?: string } }) => f.geometry?.type === 'Polygon');
          if (poly?.geometry?.coordinates?.[0]) {
            coords = poly.geometry.coordinates[0].map((c: number[]) => ({ x: Math.round(c[0]), y: Math.round(c[1]) }));
          }
        } else if (parsed?.type === 'Polygon' && Array.isArray(parsed.coordinates?.[0])) {
          coords = parsed.coordinates[0].map((c: number[]) => ({ x: Math.round(c[0]), y: Math.round(c[1]) }));
        } else if (Array.isArray(parsed?.vertices)) {
          coords = parsed.vertices
            .filter((v: { x?: number; y?: number }) => typeof v.x === 'number' && typeof v.y === 'number')
            .map((v: { x: number; y: number; elevationM?: number }) => ({
              x: Math.round(v.x),
              y: Math.round(v.y),
              elevationM: typeof v.elevationM === 'number' ? v.elevationM : 0,
            }));
        }
        if (coords.length < 3) {
          setImportError('Expected GeoJSON Polygon or JSON { vertices: [{x, y}] } with at least 3 points.');
          return;
        }
        setImportError(null);
        onChange((prev) => ({
          ...prev,
          siteBoundary: {
            ...prev.siteBoundary,
            vertices: coords,
            areaHa: computePolygonAreaHa(coords),
          },
        }));
      } catch {
        setImportError('Could not parse file. Use valid GeoJSON or JSON coordinate format.');
      }
    };
    reader.readAsText(file);
  };

  const handleExportGeoJson = () => {
    const ring =
      project.siteBoundary.vertices.length >= 3
        ? [...project.siteBoundary.vertices, project.siteBoundary.vertices[0]].map((v) => [v.x, v.y])
        : [];
    const fc = {
      type: 'FeatureCollection',
      features: [
        ...(ring.length
          ? [
              {
                type: 'Feature',
                properties: { kind: 'site_boundary', name: project.siteBoundary.name, areaHa: project.siteBoundary.areaHa },
                geometry: { type: 'Polygon', coordinates: [ring] },
              },
            ]
          : []),
        ...project.spatialNodes.map((n) => ({
          type: 'Feature',
          properties: { id: n.id, name: n.name, kind: n.kind, elevationM: n.elevationM },
          geometry: { type: 'Point', coordinates: [n.x, n.y] },
        })),
      ],
    };
    const blob = new Blob([JSON.stringify(fc, null, 2)], { type: 'application/geo+json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${(project.metadata.code || 'mineflow').toLowerCase()}-site.geojson`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const polyPoints = project.siteBoundary.vertices
    .map((v) => {
      const p = toSvg(v.x, v.y);
      return `${p.sx},${p.sy}`;
    })
    .join(' ');

  const shortUnit = project.units.shortLengthUnit;
  const distUnit = project.units.distanceUnit;

  return (
    <div className="space-y-4">
      {/* Compact Touch-Friendly Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex items-center p-0.5 rounded-[8px] border border-[#E5E5EA] bg-[#F5F5F7] max-w-full overflow-x-auto no-scrollbar">
          {([
            { id: 'select', label: 'Drag / Curve', icon: Move },
            { id: 'boundary', label: 'Boundary', icon: Waypoints },
            { id: 'node', label: 'Node', icon: MapPin },
            { id: 'route', label: 'Route', icon: Route },
          ] as const).map((t) => {
            const Icon = t.icon;
            const active = tool === t.id;
            return (
              <button
                key={t.id}
                type="button"
                disabled={readOnly && t.id !== 'select'}
                onClick={() => {
                  setTool(t.id);
                  setRouteDraftFrom(null);
                  if (t.id === 'boundary') setActiveTab('boundary');
                  else if (t.id === 'route') setActiveTab('routes');
                  else if (t.id === 'node') setActiveTab('nodes');
                }}
                className={`inline-flex items-center gap-1.5 h-8 sm:h-7 px-2.5 rounded-[6px] text-[12px] font-medium whitespace-nowrap cursor-pointer transition-colors disabled:opacity-40 ${
                  active ? 'bg-white text-[#1D1D1F] shadow-[0_1px_2px_rgba(15,23,42,0.06)]' : 'text-[#6E6E73] hover:text-[#1D1D1F]'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2">
          {tool === 'node' && !readOnly && (
            <select
              value={newNodeKind}
              onChange={(e) => setNewNodeKind(e.target.value as SpatialNodeKind)}
              className="h-8 px-2.5 rounded-[7px] border border-[#E5E5EA] bg-white text-[12px] text-[#1D1D1F] focus:outline-none focus:border-[#0071E3]"
            >
              {Object.entries(NODE_KIND_META).map(([k, meta]) => (
                <option key={k} value={k}>
                  {meta.label}
                </option>
              ))}
            </select>
          )}
          {!readOnly && (
            <>
              <input
                ref={fileInputRef}
                type="file"
                accept=".json,.geojson"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) handleImportGeo(f);
                  e.target.value = '';
                }}
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-[7px] border border-[#E5E5EA] bg-white text-[12px] font-medium text-[#1D1D1F] hover:bg-[#F5F5F7] cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Import GeoJSON</span>
                <span className="sm:hidden">Import</span>
              </button>
            </>
          )}
          <button
            type="button"
            onClick={handleExportGeoJson}
            className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-[7px] border border-[#E5E5EA] bg-white text-[12px] font-medium text-[#1D1D1F] hover:bg-[#F5F5F7] cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export</span>
          </button>
        </div>
      </div>

      {importError && (
        <div className="text-[12px] text-[#B91C1C] bg-[#FEF2F2] border border-[#FECACA] rounded-[8px] px-3 py-2">
          {importError}
        </div>
      )}

      <div className={`grid gap-4 ${compact ? 'grid-cols-1 lg:grid-cols-12' : 'grid-cols-1 xl:grid-cols-12'}`}>
        {/* Interactive Drag-and-Drop Spatial Canvas */}
        <div className={compact ? 'lg:col-span-6' : 'xl:col-span-6'}>
          <div className="rounded-[12px] border border-[#E5E5EA] bg-white overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2 border-b border-[#E5E5EA] text-[11.5px] text-[#6E6E73]">
              <span>
                {readOnly
                  ? 'Read-only spatial preview'
                  : tool === 'select'
                    ? 'Drag vertices, nodes, or click a route to curve waypoints'
                    : tool === 'boundary'
                      ? 'Tap grid to append boundary vertices'
                      : tool === 'node'
                        ? `Tap grid to place ${NODE_KIND_META[newNodeKind].label}`
                        : routeDraftFrom
                          ? 'Tap destination node to complete curved route'
                          : 'Tap origin node, then destination node'}
              </span>
              <div className="flex items-center gap-2">
                <div className="inline-flex rounded-[6px] border border-[#E5E5EA] bg-[#F5F5F7] p-0.5 text-[10.5px]">
                  <button
                    type="button"
                    onClick={() => setFitMode('nodes')}
                    className={`px-2 py-0.5 rounded-[4px] font-medium cursor-pointer ${
                      fitMode === 'nodes' ? 'bg-white text-[#1D1D1F] shadow-sm' : 'text-[#6E6E73]'
                    }`}
                  >
                    Nodes
                  </button>
                  <button
                    type="button"
                    onClick={() => setFitMode('boundary')}
                    className={`px-2 py-0.5 rounded-[4px] font-medium cursor-pointer ${
                      fitMode === 'boundary' ? 'bg-white text-[#1D1D1F] shadow-sm' : 'text-[#6E6E73]'
                    }`}
                  >
                    Site
                  </button>
                </div>
                <span className="font-mono tabular-nums text-[#1D1D1F]">
                  {formatArea(project.siteBoundary.areaHa, project.units)} · {project.siteBoundary.crs}
                </span>
              </div>
            </div>

            <div className="relative bg-[#FAFAFC] aspect-square w-full">
              <svg
                ref={svgRef}
                viewBox={`0 0 ${svgSize} ${svgSize}`}
                onClick={handleCanvasClick}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerUp}
                onPointerLeave={handlePointerUp}
                onPointerCancel={handlePointerUp}
                className={`w-full h-full select-none touch-none ${
                  dragTarget
                    ? 'cursor-grabbing'
                    : tool === 'select'
                      ? 'cursor-default'
                      : tool === 'route'
                        ? 'cursor-pointer'
                        : 'cursor-crosshair'
                }`}
              >
                {/* Coordinate grid */}
                {Array.from({ length: 11 }).map((_, i) => {
                  const pos = (i / 10) * svgSize;
                  const major = i === 5;
                  return (
                    <g key={i}>
                      <line
                        x1={pos}
                        y1={0}
                        x2={pos}
                        y2={svgSize}
                        stroke={major ? '#D2D2D7' : '#ECECF0'}
                        strokeWidth={major ? 1 : 0.75}
                      />
                      <line
                        x1={0}
                        y1={pos}
                        x2={svgSize}
                        y2={pos}
                        stroke={major ? '#D2D2D7' : '#ECECF0'}
                        strokeWidth={major ? 1 : 0.75}
                      />
                    </g>
                  );
                })}

                {/* Site boundary polygon */}
                {project.siteBoundary.vertices.length >= 2 && (
                  <polygon
                    points={polyPoints}
                    fill="#0071E3"
                    fillOpacity={0.07}
                    stroke="#0071E3"
                    strokeWidth={1.5}
                    strokeDasharray={project.siteBoundary.vertices.length < 3 ? '4 4' : undefined}
                  />
                )}

                {/* Smooth Curved Haul Routes + Draggable Waypoints */}
                {project.routes.map((rt) => {
                  const from = project.spatialNodes.find((n) => n.id === rt.fromNodeId);
                  const to = project.spatialNodes.find((n) => n.id === rt.toNodeId);
                  if (!from || !to) return null;
                  const ctrlPts = getRouteControlPoints(rt, from, to);
                  const svgPts = ctrlPts.map((pt) => toSvg(pt.x, pt.y));
                  const pathD = buildSmoothCurvePath(svgPts);
                  const isSelected = selectedRouteId === rt.id;
                  const midIdx = Math.floor(svgPts.length / 2);
                  const labelPt =
                    svgPts.length % 2 === 0 && svgPts.length >= 2
                      ? {
                          sx: (svgPts[midIdx - 1].sx + svgPts[midIdx].sx) / 2,
                          sy: (svgPts[midIdx - 1].sy + svgPts[midIdx].sy) / 2,
                        }
                      : (svgPts[midIdx] ?? svgPts[0]);
                  return (
                    <g key={rt.id}>
                      {/* Wider invisible hit target for easy touch selection */}
                      <path
                        d={pathD}
                        fill="none"
                        stroke="transparent"
                        strokeWidth={16}
                        className="cursor-pointer"
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedRouteId(rt.id);
                          setActiveTab('routes');
                        }}
                      />
                      <path
                        d={pathD}
                        fill="none"
                        stroke={isSelected ? '#0071E3' : rt.active ? '#1D1D1F' : '#AEAEB2'}
                        strokeWidth={isSelected ? 3 : rt.active ? 2 : 1.2}
                        strokeOpacity={isSelected ? 0.95 : 0.78}
                        strokeDasharray={rt.active ? undefined : '4 3'}
                        strokeLinecap="round"
                        className="pointer-events-none"
                      />
                      <text
                        x={labelPt.sx}
                        y={labelPt.sy - 8}
                        textAnchor="middle"
                        fontSize={9}
                        fill={isSelected ? '#0071E3' : '#48484A'}
                        style={{ paintOrder: 'stroke', stroke: '#FAFAFC', strokeWidth: 3 }}
                        className="font-mono pointer-events-none font-medium"
                      >
                        {formatDistance(rt.distanceKm, project.units, 2)}
                      </text>

                      {/* Draggable Waypoint Control Handles when route is selected */}
                      {isSelected &&
                        !readOnly &&
                        (rt.waypoints ?? []).map((wp, wi) => {
                          const p = toSvg(wp.x, wp.y);
                          return (
                            <g key={`${rt.id}-wp-${wi}`}>
                              <circle
                                cx={p.sx}
                                cy={p.sy}
                                r={9}
                                fill="#0071E3"
                                fillOpacity={0.14}
                                className="cursor-grab"
                                onPointerDown={(e) => {
                                  e.stopPropagation();
                                  movedDuringDragRef.current = false;
                                  setDragTarget({ kind: 'waypoint', routeId: rt.id, index: wi });
                                }}
                              />
                              <circle
                                cx={p.sx}
                                cy={p.sy}
                                r={4.5}
                                fill="#0071E3"
                                stroke="#FFFFFF"
                                strokeWidth={1.5}
                                className="pointer-events-none"
                              />
                            </g>
                          );
                        })}

                      {/* Midpoint "+" button to add a new curve handle */}
                      {isSelected &&
                        !readOnly &&
                        svgPts.slice(0, -1).map((a, si) => {
                          const b = svgPts[si + 1];
                          const mx = (a.sx + b.sx) / 2;
                          const my = (a.sy + b.sy) / 2;
                          return (
                            <g
                              key={`${rt.id}-add-${si}`}
                              className="cursor-pointer"
                              onClick={(e) => {
                                e.stopPropagation();
                                insertWaypointOnRoute(rt.id, si);
                              }}
                            >
                              <circle cx={mx} cy={my} r={6} fill="#FFFFFF" stroke="#0071E3" strokeWidth={1.2} />
                              <text x={mx} y={my + 3} textAnchor="middle" fontSize={9} fill="#0071E3" fontWeight={700}>
                                +
                              </text>
                            </g>
                          );
                        })}
                    </g>
                  );
                })}

                {/* Draggable Boundary vertices */}
                {project.siteBoundary.vertices.map((v, idx) => {
                  const p = toSvg(v.x, v.y);
                  return (
                    <g key={`v-${idx}`}>
                      <circle
                        cx={p.sx}
                        cy={p.sy}
                        r={10}
                        fill="transparent"
                        className={readOnly ? '' : 'cursor-grab'}
                        onPointerDown={(e) => {
                          if (readOnly) return;
                          e.stopPropagation();
                          movedDuringDragRef.current = false;
                          setDragTarget({ kind: 'vertex', index: idx });
                        }}
                      />
                      <circle cx={p.sx} cy={p.sy} r={4.5} fill="#FFFFFF" stroke="#0071E3" strokeWidth={1.7} className="pointer-events-none" />
                      <text
                        x={p.sx > svgSize - 38 ? p.sx - 8 : p.sx + 7}
                        y={p.sy < 18 ? p.sy + 14 : p.sy - 6}
                        textAnchor={p.sx > svgSize - 38 ? 'end' : 'start'}
                        fontSize={9}
                        fill="#0071E3"
                        style={{ paintOrder: 'stroke', stroke: '#FAFAFC', strokeWidth: 3 }}
                        className="font-mono pointer-events-none font-medium"
                      >
                        P{idx + 1}
                      </text>
                    </g>
                  );
                })}

                {/* Draggable Spatial nodes */}
                {(() => {
                  const nodePositions = project.spatialNodes.map((n) => ({ id: n.id, ...toSvg(n.x, n.y) }));
                  return project.spatialNodes.map((n) => {
                    const p = toSvg(n.x, n.y);
                    const meta = NODE_KIND_META[n.kind];
                    const selected = routeDraftFrom === n.id;
                    const closeRight = nodePositions.some(
                      (o) => o.id !== n.id && o.sx > p.sx && o.sx - p.sx < 95 && Math.abs(o.sy - p.sy) < 28,
                    );
                    const closeLeft = nodePositions.some(
                      (o) => o.id !== n.id && p.sx > o.sx && p.sx - o.sx < 95 && Math.abs(o.sy - p.sy) < 28,
                    );
                    const labelAnchor: 'start' | 'middle' | 'end' =
                      closeRight && !closeLeft ? 'end' : closeLeft && !closeRight ? 'start' : 'middle';
                    const labelX =
                      labelAnchor === 'end' ? p.sx - 12 : labelAnchor === 'start' ? p.sx + 12 : p.sx;
                    const labelY = labelAnchor === 'middle' ? p.sy + 21 : p.sy + 3;
                    return (
                      <g
                        key={n.id}
                        onClick={(e) => handleNodeClick(e, n)}
                        onPointerDown={(e) => {
                          if (readOnly || tool === 'route') return;
                          e.stopPropagation();
                          movedDuringDragRef.current = false;
                          setDragTarget({ kind: 'node', id: n.id });
                        }}
                        className={readOnly ? 'cursor-default' : tool === 'route' ? 'cursor-pointer' : 'cursor-grab'}
                      >
                        {selected && (
                          <circle cx={p.sx} cy={p.sy} r={14} fill="none" stroke="#0071E3" strokeWidth={2} />
                        )}
                        <circle cx={p.sx} cy={p.sy} r={9.5} fill={meta.color} stroke="#FFFFFF" strokeWidth={1.8} />
                        <text
                          x={p.sx}
                          y={p.sy + 2.8}
                          textAnchor="middle"
                          fontSize={7}
                          fontWeight={700}
                          fill="#FFFFFF"
                          className="font-mono pointer-events-none"
                        >
                          {meta.short}
                        </text>
                        <text
                          x={labelX}
                          y={labelY}
                          textAnchor={labelAnchor}
                          fontSize={9}
                          fontWeight={600}
                          fill="#1D1D1F"
                          style={{ paintOrder: 'stroke', stroke: '#FAFAFC', strokeWidth: 3.5 }}
                          className="pointer-events-none"
                        >
                          {n.name}
                        </text>
                      </g>
                    );
                  });
                })()}
              </svg>

              {project.siteBoundary.vertices.length === 0 && project.spatialNodes.length === 0 && (
                <div className="pointer-events-none absolute inset-0 flex items-center justify-center p-6">
                  <div className="text-center max-w-[260px]">
                    <div className="text-[13px] font-medium text-[#1D1D1F]">Blank Site Canvas</div>
                    <div className="text-[11.5px] text-[#6E6E73] mt-1">
                      Tap Boundary to draw your lease polygon, Node to place infrastructure, or import GeoJSON.
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Clean Tabbed Inspector Table */}
        <div className={compact ? 'lg:col-span-6' : 'xl:col-span-6'}>
          <div className="rounded-[12px] border border-[#E5E5EA] bg-white overflow-hidden">
            <div className="flex items-center justify-between px-3.5 py-2.5 border-b border-[#E5E5EA]">
              <div className="inline-flex items-center gap-3 text-[12px]">
                {([
                  { id: 'nodes', label: `Nodes (${project.spatialNodes.length})` },
                  { id: 'routes', label: `Routes (${project.routes.length})` },
                  { id: 'boundary', label: `Boundary (${project.siteBoundary.vertices.length})` },
                ] as const).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id)}
                    className={`pb-0.5 cursor-pointer font-medium transition-colors border-b-2 ${
                      activeTab === tab.id
                        ? 'text-[#1D1D1F] border-[#0071E3]'
                        : 'text-[#6E6E73] border-transparent hover:text-[#1D1D1F]'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
              {activeTab === 'nodes' && !readOnly && (
                <button
                  type="button"
                  onClick={() => addNodeAt({ x: (project.spatialNodes.length * 32) % 140 - 70, y: 0, elevationM: 0 }, newNodeKind)}
                  className="inline-flex items-center gap-1 text-[11.5px] font-medium text-[#0071E3] hover:underline cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Node</span>
                </button>
              )}
            </div>

            <div className="max-h-[410px] overflow-y-auto divide-y divide-[#F2F2F7]">
              {activeTab === 'nodes' && (
                <>
                  {project.spatialNodes.length === 0 ? (
                    <div className="px-4 py-10 text-center text-[12px] text-[#6E6E73]">
                      No spatial nodes yet. Switch to Node or tap Add Node above.
                    </div>
                  ) : (
                    project.spatialNodes.map((n) => (
                      <div key={n.id} className="px-3.5 py-2.5 flex flex-wrap sm:flex-nowrap items-center gap-2 text-[12px]">
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: NODE_KIND_META[n.kind].color }}
                        />
                        <input
                          disabled={readOnly}
                          value={n.name}
                          onChange={(e) => updateNode(n.id, { name: e.target.value })}
                          className="min-w-[110px] flex-1 h-8 sm:h-7 px-2 rounded-[6px] border border-transparent hover:border-[#E5E5EA] focus:border-[#0071E3] focus:outline-none text-[#1D1D1F] font-medium disabled:opacity-75"
                        />
                        <select
                          disabled={readOnly}
                          value={n.kind}
                          onChange={(e) => updateNode(n.id, { kind: e.target.value as SpatialNodeKind })}
                          className="h-8 sm:h-7 px-1.5 rounded-[6px] border border-[#E5E5EA] bg-white text-[11px] text-[#6E6E73]"
                        >
                          {Object.entries(NODE_KIND_META).map(([k, m]) => (
                            <option key={k} value={k}>
                              {m.label}
                            </option>
                          ))}
                        </select>
                        <div className="text-[11px] font-mono tabular-nums text-[#6E6E73] whitespace-nowrap">
                          {Math.round(convertShortLength(n.x, shortUnit))},{Math.round(convertShortLength(n.y, shortUnit))} · {formatShortLength(n.elevationM, project.units)}
                        </div>
                        {!readOnly && (
                          <button
                            type="button"
                            onClick={() => deleteNode(n.id)}
                            aria-label={`Remove ${n.name}`}
                            className="p-1.5 text-[#86868B] hover:text-[#B91C1C] cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    ))
                  )}
                </>
              )}

              {activeTab === 'routes' && (
                <>
                  {project.routes.length === 0 ? (
                    <div className="px-4 py-10 text-center text-[12px] text-[#6E6E73]">
                      No haul routes defined. Select Route and tap two nodes on the canvas.
                    </div>
                  ) : (
                    project.routes.map((rt) => {
                      const isSel = selectedRouteId === rt.id;
                      const wpCount = rt.waypoints?.length ?? 0;
                      return (
                        <div
                          key={rt.id}
                          onClick={() => setSelectedRouteId(rt.id)}
                          className={`px-3.5 py-2.5 space-y-2 text-[12px] cursor-pointer transition-colors ${
                            isSel ? 'bg-[#0071E3]/[0.04]' : 'hover:bg-[#FAFAFC]'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="min-w-0 flex items-center gap-2">
                              <span className="font-mono text-[11px] text-[#6E6E73]">{rt.id}</span>
                              <input
                                disabled={readOnly}
                                value={rt.name}
                                onChange={(e) => updateRoute(rt.id, { name: e.target.value })}
                                className="min-w-0 flex-1 h-7 px-1.5 rounded-[6px] border border-transparent hover:border-[#E5E5EA] focus:border-[#0071E3] focus:outline-none font-medium text-[#1D1D1F] bg-transparent"
                              />
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              {!readOnly && (
                                <>
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      insertWaypointOnRoute(rt.id);
                                    }}
                                    title="Add curve waypoint"
                                    className="text-[11px] font-medium text-[#0071E3] hover:underline cursor-pointer"
                                  >
                                    +Curve ({wpCount})
                                  </button>
                                  {wpCount > 0 && (
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        resetRouteCurve(rt.id);
                                      }}
                                      title="Straighten route"
                                      className="p-1 text-[#86868B] hover:text-[#1D1D1F] cursor-pointer"
                                    >
                                      <RotateCcw className="w-3 h-3" />
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      deleteRoute(rt.id);
                                    }}
                                    aria-label={`Delete ${rt.name}`}
                                    className="p-1 text-[#86868B] hover:text-[#B91C1C] cursor-pointer"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </>
                              )}
                            </div>
                          </div>
                          <div className="grid grid-cols-3 gap-2 text-[11px] text-[#6E6E73]">
                            <label className="space-y-0.5">
                              <span>Dist ({distUnit})</span>
                              <input
                                disabled={readOnly}
                                type="number"
                                step="0.1"
                                min="0.1"
                                value={Number(convertDistance(rt.distanceKm, distUnit).toFixed(2))}
                                onChange={(e) => {
                                  const v = Math.max(0.1, Number(e.target.value) || 0.1);
                                  const km = distUnit === 'mi' ? v / 0.62137119 : v;
                                  updateRoute(rt.id, { distanceKm: Number(km.toFixed(2)) });
                                }}
                                className="w-full h-7 px-2 rounded-[6px] border border-[#E5E5EA] font-mono tabular-nums text-[#1D1D1F] bg-white"
                              />
                            </label>
                            <label className="space-y-0.5">
                              <span>Grade (%)</span>
                              <input
                                disabled={readOnly}
                                type="number"
                                step="0.5"
                                value={rt.avgGradePct}
                                onChange={(e) => updateRoute(rt.id, { avgGradePct: Number(e.target.value) || 0 })}
                                className="w-full h-7 px-2 rounded-[6px] border border-[#E5E5EA] font-mono tabular-nums text-[#1D1D1F] bg-white"
                              />
                            </label>
                            <label className="space-y-0.5">
                              <span>RR (%)</span>
                              <input
                                disabled={readOnly}
                                type="number"
                                step="0.5"
                                min="1"
                                value={rt.rollingResistancePct}
                                onChange={(e) => updateRoute(rt.id, { rollingResistancePct: Math.max(1, Number(e.target.value) || 2) })}
                                className="w-full h-7 px-2 rounded-[6px] border border-[#E5E5EA] font-mono tabular-nums text-[#1D1D1F] bg-white"
                              />
                            </label>
                          </div>
                          {isSel && !readOnly && wpCount > 0 && (
                            <div className="flex flex-wrap gap-1.5 pt-1">
                              {(rt.waypoints ?? []).map((wp, wi) => (
                                <button
                                  key={wi}
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    removeRouteWaypoint(rt.id, wi);
                                  }}
                                  className="inline-flex items-center gap-1 px-2 h-6 rounded-[5px] border border-[#E5E5EA] bg-white text-[10.5px] font-mono text-[#6E6E73] hover:text-[#B91C1C] cursor-pointer"
                                  title="Click to remove waypoint"
                                >
                                  <span>
                                    W{wi + 1}: {Math.round(convertShortLength(wp.x, shortUnit))},{Math.round(convertShortLength(wp.y, shortUnit))}
                                  </span>
                                  <span>x</span>
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
                      );
                    })
                  )}
                </>
              )}

              {activeTab === 'boundary' && (
                <div className="p-3.5 space-y-3">
                  {!readOnly && (
                    <div className="grid grid-cols-3 gap-2 text-[11px]">
                      <input
                        type="number"
                        placeholder={`X (${shortUnit})`}
                        value={manualVertex.x}
                        onChange={(e) => setManualVertex((v) => ({ ...v, x: e.target.value }))}
                        className="h-8 px-2 rounded-[6px] border border-[#E5E5EA] font-mono tabular-nums"
                      />
                      <input
                        type="number"
                        placeholder={`Y (${shortUnit})`}
                        value={manualVertex.y}
                        onChange={(e) => setManualVertex((v) => ({ ...v, y: e.target.value }))}
                        className="h-8 px-2 rounded-[6px] border border-[#E5E5EA] font-mono tabular-nums"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const rx = Number(manualVertex.x);
                          const ry = Number(manualVertex.y);
                          if (Number.isFinite(rx) && Number.isFinite(ry)) {
                            const xM = shortUnit === 'ft' ? rx / 3.2808399 : rx;
                            const yM = shortUnit === 'ft' ? ry / 3.2808399 : ry;
                            addBoundaryVertex({ x: Math.round(xM), y: Math.round(yM), elevationM: Number(manualVertex.elev) || 0 });
                            setManualVertex({ x: '', y: '', elev: '0' });
                          }
                        }}
                        className="h-8 rounded-[6px] bg-[#1D1D1F] text-white font-medium cursor-pointer hover:bg-[#3A3A3C]"
                      >
                        Add Vertex
                      </button>
                    </div>
                  )}
                  <div className="divide-y divide-[#F2F2F7]">
                    {project.siteBoundary.vertices.length === 0 ? (
                      <div className="py-6 text-center text-[12px] text-[#6E6E73]">
                        No boundary vertices yet. Tap the grid or enter coordinates above.
                      </div>
                    ) : (
                      project.siteBoundary.vertices.map((v, idx) => (
                        <div key={idx} className="py-1.5 flex items-center justify-between text-[12px] font-mono tabular-nums">
                          <span className="text-[#6E6E73]">P{idx + 1}</span>
                          <span className="text-[#1D1D1F]">
                            {formatShortLength(v.x, project.units)}, {formatShortLength(v.y, project.units)}
                          </span>
                          {!readOnly && (
                            <button
                              type="button"
                              onClick={() => removeBoundaryVertex(idx)}
                              className="p-1 text-[#86868B] hover:text-[#B91C1C] cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
