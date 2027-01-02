# MineFlow Intelligence

<p align="center">
  <strong>Interactive 3D Open-Pit Mining Operations Optimization, Digital Twin &amp; Data Science Simulation Platform</strong>
</p>

<p align="center">
  <img alt="React 19" src="https://img.shields.io/badge/React-19-0071E3?logo=react&logoColor=white" />
  <img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-Strict-3178C6?logo=typescript&logoColor=white" />
  <img alt="Three.js" src="https://img.shields.io/badge/Three.js-WebGL2-161618?logo=three.js&logoColor=white" />
  <img alt="Vite" src="https://img.shields.io/badge/Vite-8-646CFF?logo=vite&logoColor=white" />
  <img alt="Tailwind CSS" src="https://img.shields.io/badge/Tailwind_CSS-v4-06B6D4?logo=tailwindcss&logoColor=white" />
  <img alt="Unit Tests" src="https://img.shields.io/badge/Tests-48%20Passing-15803D" />
</p>

<p align="center">
  <img src="docs/screenshots/digital-twin-dusk.png" alt="MineFlow Intelligence 3D Open-Pit Digital Twin in Dusk Mode" width="100%" />
</p>

---

**MineFlow Intelligence** is a frontend-only, responsive engineering simulation platform for open-pit mining operations. Designed with an Apple-inspired light operations canvas (`#F5F5F7` / `#FFFFFF` / `#0071E3`) and dark 3D studio (`#161618` / `#1C1C1E` / `#0A84FF`), it pairs progressive-disclosure controls with an immersive **Three.js 3D Digital Twin**, deterministic haulage optimization, field reconciliation tools, and a **24-chart Data Science & Algorithms Lab**, all running locally in the browser with zero backend dependencies.

> **Disclaimer:** MineFlow Intelligence is an independent engineering simulation using synthetic data. It is **not** an official Petrosea product and does not represent actual Petrosea operational data, assets, or performance metrics.

---

## Screenshots

### Overview Command Center
Consolidated day-shift KPI cards, unboxed inline metrics strip, hourly production vs. target chart, active alert feed, Shift Report export, collapsible Rule-Based Dispatch Mitigations, and a live embedded 3D pit preview.

![Overview Command Center](docs/screenshots/overview-command-center.png)

### 3D Digital Twin: Dynamic Lighting, PBR Terrain & TKPH Alerts
Switch seamlessly between **Day**, **Dusk**, and **Night** lighting and four weather presets without rebuilding the WebGL scene. Includes procedural PBR terrain and atmospheric sky dome, textured terraced benches, animated dewatering sump water, articulated heavy equipment, glowing over-limit **TKPH** tire thermal alerts, **Trolley-Assist Ramp**, **Ore Grade Block Model**, and a compact frosted zero-scrollbar dock.

| Day Shift | Night Shift |
| :---: | :---: |
| ![3D Digital Twin Day Lighting](docs/screenshots/digital-twin-day.png) | ![3D Digital Twin Night Lighting](docs/screenshots/digital-twin-night.png) |

### Haulage Optimization & Road Segment ROI
Compare classic dispatch heuristics, toggle between **Max TPH** and **Min Cost/t** objectives, keep advanced haul constraints tucked neatly into an expandable drawer, prioritize haul road segment investments by fuel savings and payback months, and push balanced assignments directly to the live 3D Digital Twin.

![Haulage Optimization](docs/screenshots/haulage-optimization.png)

### Production Payload Reconciliation & Carryback Control
Bridge the gap between truck-count production and joint-survey accepted paid volume. Adjust bed carryback, unrecorded in-pit dumping, and payload sensor coverage to see the live step-down waterfall, monthly financial exposure, ranked recovery drivers, unified blast inventory ledger, and operator efficiency ranking.

![Production Payload Reconciliation](docs/screenshots/production-reconciliation.png)

### Disposal Capacity & Dozer Push-Distance Simulator
Model closed-loop loader, hauler, and slot-dozing capacity limits as push distance increases. Inspect disposal days-to-full and projected dump queues, or click **Auto-solve** to size the exact dozer fleet required to hold utilization below 85%.

![Disposal Capacity and Dozer Push-Distance Simulator](docs/screenshots/disposal-dozer-simulator.png)

### Data Science & Algorithms Lab
24 live analytical visualizations powered by pure TypeScript algorithms, including the **Kuz-Ram P80 Mine-to-Mill Fragmentation Optimizer**. Click **`</> Logic`** on any chart card to inspect the exact source function and underlying mathematical formula.

![Data Science & Algorithms Lab](docs/screenshots/data-science-lab.png)

### In-Browser 9-Step Telemetry & CSV Cleaning Pipeline
Run a zero-upload local cleaning pass on any operational dataset or imported CSV inside **Data Explorer**: whitespace normalization, empty-row removal, deduplication, numeric coercion, median imputation, negative spike clamping, 3.5x IQR outlier capping, ID standardization, and frozen-sensor auditing, complete with quality score deltas, revert, and CSV export.

![Data Explorer 9-Step Telemetry Cleaner](docs/screenshots/data-explorer-cleaner.png)

### Engineering Configuration (Progressive Disclosure)
Reorganized into four Apple-inspired collapsible categories (**Site & Pit Geometry**, **Fleet & Shift Constraints**, **Display, Graphics & Motion**, and **Advanced Seed & Workspace Storage**) that preserve user configuration state when collapsed and use inline two-step confirmation for workspace resets.

![Engineering Configuration](docs/screenshots/engineering-configuration.png)

---

## Key Features

### 0. Modular Multi-Project Platform & Project Studio
- **Dual Initialization Paths:** Enter through a calm **Project Launcher** supporting **Build from Scratch** (zero hidden demo fleet, routes, or sample coordinates) or **Start from Template** across 7 editable, clearly labeled illustrative starter templates (**Open-Pit Coal**, **Open-Pit Nickel**, **Open-Pit Copper**, **Quarry Operations**, **Small-Scale Mining**, **Large-Scale Mining**, **Custom Fleet Simulation**).
- **19 Independent Domain Modules:** Toggle modules inside the 5-step **Setup Wizard** or **Project Studio** with automatic dependency resolution, required-module protection, and live filtering of the left navigation rail.
- **Interactive Spatial Workspace & GeoJSON:** Draw lease boundary polygons (auto-calculating area), place typed spatial nodes (`loading_point`, `dumping_area`, `waste_facility`, `stockpile`, `processing_facility`, `workshop`, `fuel_station`, `maintenance_zone`, `drainage`), drag vertices/nodes/route waypoints with smooth Catmull-Rom curved haul routes, switch between `Nodes` and `Site` zoom views, and import/export GeoJSON.
- **Heterogeneous Fleet & Custom Equipment Library:** Configure mixed fleets from 14 multi-manufacturer illustrative reference specs (Caterpillar, Komatsu, Hitachi, Liebherr, Volvo, Epiroc, Metso) or author custom equipment specs, editing per-unit payloads, fuel burn, availability, utilization, speed, cost, and route assignments.
- **Global Metric/Imperial Units & Currency:** Toggle `Metric` (`t`, `km`, `L`, `m`) or `Imperial` (`st`, `mi`, `gal`, `ft`) and reporting currency (`USD`, `AUD`, `IDR`, `EUR`, `CAD`) live across Overview KPIs, charts, Fleet, Haulage, Production, Queues, Predictive, Studio, and 3D Digital Twin overlays.
- **Isolated Multi-Project State, CSV Backups & Read-Only Share Links:** Local schema v2 (`mineflow_projects_v2`) supports autosave, legacy config migration, per-project undo/redo, version snapshots with restore, project duplication, save-as-custom-template, validated JSON import/export, fleet CSV export, and read-only `?project=<token>` teammate preview links with one-click **Clone to Edit**.
- **Provenance & Readiness Diagnostics:** Live readiness assessment distinguishes required vs. recommended vs. optional setup gaps without blocking project creation, and simulation outputs distinguish `measured`, `assumed`, `calculated`, and `simulated` states (handling zero equipment/routes cleanly with zero `NaN`).

### 1. High-Detail 3D Open-Pit Digital Twin
- **Procedural PBR environment & atmospheric sky dome:** Multi-scale procedural albedo/bump/roughness maps, dynamic Rayleigh/Mie sky scattering across **Day**, **Dusk**, and **Night** modes, weather controls (**Clear**, **Overcast**, **Rain**, **Storm**), animated dewatering sump pond water, and perimeter boulders.
- **Articulated AAA-inspired equipment fleet:**
  - **Haul Trucks (CAT 793F-class):** Six treaded wheels with detailed rims/hubs, ladder-frame chassis, radiator louvers, catwalks/handrails/diagonal ladder, offset ROPS cab with mirrors and flashing beacon, twin exhaust stacks, ribbed dump bed with dual hoist cylinders, growing payload mounds, volumetric headlight cones, reactive red brake lights, and **red TKPH tire thermal glow** when exceeding rated limits.
  - **Hydraulic Shovels (PC2000/EX2600-class):** Crawlers with idlers/sprockets, slew ring, chamfered counterweight with hazard striping, animated swinging turret, boom/stick/bucket articulation with chrome rams.
  - **Support Fleet:** Tracked dozers with rear ripper and blade cylinders, motor graders with drawbar circle, water tankers with spray bar, and a rotary drill rig.
- **Industrial pit infrastructure:** Primary crusher with hazard retaining wall and dust hood, inclined overland conveyor with animated ore lumps, surge silo, maintenance workshop, bunded fuel farm, and dispatch control tower with a rotating radar dish.
- **Trolley-Assist Ramp & Ore Grade Block Model:** Toggle overhead electric trolley-assist catenary lines on primary haul ramps and 3D color-coded ore grade block voxels directly inside the Layers popover.
- **Terrain-hugging haul roads & segments:** Custom cross-section road ribbon meshes snapped directly to pit bench elevations. Click any **Haul Road Segment** to inspect length, grade (%), rolling resistance (%), speed limit, roughness (IRI), risk level, and UTM coordinates.
- **Interactive spatial layers & camera controls:** Haul Routes (animated directional flow arrows), Traffic Density, Production Rings, Elevation Contours, Road Conditions, Queue Congestion Halos, Operational Risk Markers, **30m UTM GIS Grid**, **Slope-Risk Heatmap**, **Drill & Blast Pattern**, **Ore Grade Blocks**, and **Trolley Ramp**. Includes **Orbit**, **Top-Down**, **Cinematic**, **Pit Rim**, **First-Person**, and **Tracking Cam**.
- **Custom Site Sync, Blank 3D Sandbox & Live Placement:** Renders the active project's lease boundary ribbon and corner posts, custom `SpatialNode` beacons, and capacity-scaled haul trucks and excavators. Blank projects open onto a clean flat survey grid free of sample pit clutter, and the **Place Node (`Pin`)** dock tool lets you click terrain to drop new spatial nodes directly in 3D.
- **Compact frosted dock, mobile quick-nav & hover rail:** Zero-scrollbar single-row floating glass dock (responsive down to 390px field phones), fixed mobile/tablet bottom quick-nav bar (`Overview`, `3D Twin`, `Fleet`, `Studio`, `More`), and a collapsible desktop left navigation rail that expands on hover without pushing the viewport.

### 2. Optimization, Field Ops & Operational Modules (16 Total)
| Group | Module | Capabilities |
| :--- | :--- | :--- |
| **Operations** | **Overview Command Center** | 5 primary KPIs + unboxed inline strip, hourly production chart, 3D preview, Shift Report export, Rule-Based Dispatch Mitigations |
| | **3D Mine Digital Twin** | Full-screen dark WebGL studio with frosted dock, weather/lighting, ore blocks, trolley ramp, TKPH heat glow, radio log, unit inspector |
| | **Fleet Management** | Equipment roster, operational status, utilization, maintenance logs, and shovel routing |
| | **Haulage Optimization** | Dispatch heuristic selector, Max TPH / Min Cost/t toggle, fleet sensitivity sweep, move planner, **Haul Road Segment ROI Prioritizer** |
| **Analytics** | **Cycle Time Analytics** | Phase decomposition (spot, load, haul, dump, return, wait), percentiles, outliers |
| | **Queue & Bottleneck Intelligence** | Shovel/dump waiting times, congestion hotspots, **Disposal & Dozer Push-Distance Simulator** with one-click Auto-solve |
| | **Production Intelligence** | Material Mix, **Payload Reconciliation & Carryback Control** waterfall, **Blast Inventory & Coverage** ledger, **Operator Efficiency Ranking** |
| | **Predictive Analytics** | Regression-based forecasts for output, cycle duration, and operational risk |
| | **Equipment Health** | Vibration, coolant temperature, oil condition, and anomaly threshold alerts |
| | **Energy & Fuel Analytics** | Diesel burn by asset/phase, fuel intensity (L/t), and **Carbon Exposure (`kg CO2e/BCM` & `$/BCM`)** |
| | **Data Science & Algorithms Lab** | **24 live diagrams** including **Kuz-Ram P80 Mine-to-Mill** fragmentation optimization, inspectable formulas, and complexity table |
| **Planning** | **Scenario Simulation** | Create, compare, persist, and reset custom what-if operational scenarios |
| | **Economic Performance** | Cost per tonne, operating expense breakdown, margin analysis, and sensitivity |
| **System** | **Data Explorer** | Multi-dataset table browser, local CSV import/export, and **9-Step Telemetry Cleaning Pipeline** |
| | **Engineering Configuration** | Apple-style collapsible preference categories: Site & Pit Geometry, Fleet & Shift Constraints, Display/Graphics/Motion, Seed & Reset |
| | **System Documentation** | Model assumptions, equations, architecture notes, and simulation limitations |

### 3. Global Modes & Live Delta Banner
- **Autonomous Haulage (AHS) Mode:** Toggle between **Manned** and **AHS** fleets directly from the top bar to evaluate fatigue reduction, speed consistency, and ramp throughput gains.
- **TKPH Tire Thermal Guard:** Activate live thermal speed throttling from Overview mitigations or Fleet/Digital Twin controls to eliminate OTR sidewall blowout risk.
- **Live vs. Baseline Delta Banner:** Quiet hairline banner summarizes active mode impacts (`t/h`, cycle time, cost/t, TKPH alerts) across every page whenever AHS, TKPH Guard, or optimized dispatch overrides are active.

### 4. Data Science & Algorithms Lab (24 Live Visualizations)
Implemented in pure, zero-dependency TypeScript (`src/simulation/algorithms.ts` & `src/simulation/operations.ts`):

- **Optimization & Flow (4):** Dispatch Algorithm Multi-Axis Radar, Throughput vs. Cost/Tonne Benchmark (`Greedy O(N*M)`, `MTW O(M log M)`, `LP Flow O(M^3)`, `Dynamic MF O(T*M)`), and Custom SVG Shovel to Material to Destination **Sankey Mass-Balance Diagram**.
- **ML & Clustering (6):** **K-Means** Cycle Regime Clustering (Lloyd's algorithm, `k=3`), Cluster Population & Mean Duration, **Multiple Linear Regression (OLS)** normal-equations fit with ridge stabilization (`R^2`, `RMSE`, `MAE`), Residual Error Diagnostics, OLS Feature Weights, and Multivariate **Z-Score Anomaly Scores**.
- **Statistical & SPC (5):** **Monte Carlo** Shift Throughput Simulation (400 Box-Muller trials with Histogram, CDF, P10/P50/P90), **SPC X-bar Control Chart**, **Pareto 80/20** Delay Root-Cause Analysis, **OEE Waterfall**, and Custom SVG **Box-and-Whisker** Cycle Phase Distribution.
- **Physics, Fragmentation & GIS (5):** **8x8 Pearson Correlation Matrix** Heatmap, **Rimpull-Speed-Grade** Traction Curve, Required Tractive Effort vs. Fuel Burn, **Kuz-Ram P80 Mine-to-Mill** curve, and Selectable **Longitudinal Haul Route Elevation & Grade Profile**.
- **Reliability & Risk (4):** **Erlang-C (M/M/c)** Queueing Theory, Shovel TPH Ceiling vs. Match Factor, **Weibull** Reliability `R(t)` & Hazard Rate, **6x6 Markov Chain** State Transition Matrix Heatmap, and Vibration vs. Coolant Z-Score Vector Map.

### 5. UX, Reporting & Persistence
- **Apple-inspired progressive disclosure:** Reusable `DisclosureSection` groups keep primary metrics immediately legible while tucking advanced controls away without losing state or hiding warnings.
- **Global Quick Search:** Press **`/`** or **`Cmd/Ctrl + K`** to jump instantly to any module, equipment unit, or operational zone.
- **Printable Shift Report:** Generate an A4 print-ready Shift Operations Report (`window.print()`) or download the full snapshot as JSON.
- **Guided Tour & Shortcuts Modal:** Press **`?`** anytime for a 4-step walkthrough and full keyboard reference.
- **Fast Local Persistence:** Lighting mode, weather, spatial layers, graphics quality, motion preference, AHS/TKPH modes, fleet overrides, haulage parameters, custom scenarios, and acknowledged alerts persist automatically in `localStorage`.

---

## Keyboard Shortcuts

| Key | Action |
| :--- | :--- |
| `/` or `Cmd/Ctrl + K` | Open global search across modules, fleet, and zones |
| `?` | Open Quick Tour & Keyboard Shortcuts modal |
| `Space` | Play / pause the live simulation clock |
| `L` | Toggle 3D floating unit ID labels |
| `1` - `5` | Jump between core modules (Overview, Digital Twin, Fleet, Haulage, Cycle Time) |
| `Esc` | Close active modals, drawers, or popovers |

---

## Getting Started

### Prerequisites
- **Node.js** `>= 20`
- **npm** `>= 10`

### Installation & Development

```bash
# 1. Install dependencies
npm install

# 2. Start the development server (runs on http://localhost:3000)
npm run dev
```

### Available Scripts

| Command | Description |
| :--- | :--- |
| `npm run dev` | Start Vite dev server on port `3000` (`0.0.0.0`) |
| `npm run build` | Build production bundle into `dist/` |
| `npm run preview` | Preview the production build locally |
| `npm run lint` | Run TypeScript type-checking (`tsc --noEmit`) |
| `npx tsx --test src/simulation/*.test.ts src/domain/*.test.ts` | Run all simulation, domain, units, share-token, CSV, and field-ops unit tests (48 tests) |

---

## Project Structure

```text
├── docs/
│   └── screenshots/              # 10 README showcase screenshots
├── public/
│   └── favicon.svg               # Custom "mineflow" tab icon
├── src/
│   ├── components/
│   │   ├── layout/
│   │   │   └── AppShell.tsx      # Hover-overlay rail, top bar, delta banner, search
│   │   ├── modules/              # 16 operational, analytics, planning & system views
│   │   ├── twin/
│   │   │   ├── DigitalTwinView.tsx   # Compact frosted dock, popovers, radio log, inspectors
│   │   │   ├── MineScene3D.tsx       # Three.js engine, lighting, weather, terrain roads, physics
│   │   │   ├── aaaAssets.ts          # Detailed haul truck, shovel & industrial asset builders
│   │   │   ├── mineGeometry.ts       # Pit terrain, infrastructure & GIS spatial layers
│   │   │   └── proceduralPbr.ts      # Procedural PBR maps, atmospheric sky dome & water shader
│   │   └── ui/                   # Apple-inspired primitives, DisclosureSection, DataTable, modals
│   ├── context/
│   │   └── MineContext.tsx       # Global simulation state, AHS/TKPH modes & localStorage sync
│   ├── domain/
│   │   ├── *.ts                # Multi-project schema, templates, units, share tokens, CSV export
│   │   └── domain.test.ts      # Domain, unit conversion, share link & CSV unit tests
│   ├── simulation/
│   │   ├── algorithms.ts         # 16 pure-TS ML, queueing, physics & stats engines
│   │   ├── dispatch.ts           # Queue spacing physics & fleet sensitivity sweep
│   │   ├── engine.ts             # Seeded terrain, fleet, cycles & optimization model
│   │   ├── fieldOps.ts           # Reconciliation, blast inventory, dozer push, road ROI, 9-step cleaner, carbon
│   │   ├── operations.ts         # AHS, TKPH tire heat, ore blocks, trolley ramp & Kuz-Ram P80
│   │   └── *.test.ts             # Automated node:test unit tests (48 total across simulation + domain)
│   ├── types/
│   │   └── mine.ts               # Shared domain TypeScript interfaces
│   ├── utils/
│   │   └── storage.ts            # Namespaced localStorage helpers
│   ├── App.tsx                   # Module router & boot loader
│   ├── index.css                 # Tailwind v4 imports, Apple tokens & @media print styles
│   └── main.tsx                  # React entry point
├── index.html
├── metadata.json
├── package.json
├── tsconfig.json
└── vite.config.ts
```

---

## Tech Stack

- **Framework:** [React 19](https://react.dev/) + [TypeScript](https://www.typescriptlang.org/)
- **3D Rendering:** [Three.js](https://threejs.org/) (`WebGL2`, `OrbitControls`, `RoomEnvironment`, `InstancedMesh`, custom GLSL shaders)
- **Data Visualization:** [Recharts](https://recharts.org/) + custom SVG Sankey, Box-and-Whisker, Correlation & Markov heatmaps
- **Styling & Motion:** [Tailwind CSS v4](https://tailwindcss.com/) + [Framer Motion](https://www.framer.com/motion/) + [Lucide Icons](https://lucide.dev/)
- **Build & Test:** [Vite](https://vite.dev/) + Node.js native test runner (`node:test` via `tsx`)

---

## Architecture Notes

- **Deterministic simulation:** All terrain relief, fleet states, cycle times, alerts, reconciliation waterfalls, dozer push curves, and Monte Carlo trials are driven by a configurable PRNG seed in `src/simulation/engine.ts` for reproducible comparisons.
- **Software WebGL graceful pacing:** `MineScene3D.tsx` detects software renderers (e.g., SwiftShader/llvmpipe) and applies `fenceSync` frame pacing to stay responsive on constrained environments.
- **Zero-GC animation loop:** Reusable scratch vectors/matrices, instanced dust plumes, instanced route flow arrows, and direct-DOM floating label positioning avoid per-frame React re-renders.
- **Pure frontend execution:** No API keys, servers, or external databases are required to run or deploy the built `dist/` bundle.

---

## License

Released under the [Apache-2.0 License](https://www.apache.org/licenses/LICENSE-2.0).
