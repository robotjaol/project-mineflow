# MineFlow Intelligence

<p align="center">
  <strong>Interactive 3D Open-Pit Mining Operations Optimization, Digital Twin &amp; Data Science Simulation Platform</strong>
</p>

<p align="center">
  <img alt="React 19" src="https://img.shields.io/badge/React-19-2563EB?logo=react&logoColor=white" />
  <img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-Strict-3178C6?logo=typescript&logoColor=white" />
  <img alt="Three.js" src="https://img.shields.io/badge/Three.js-WebGL2-11161C?logo=three.js&logoColor=white" />
  <img alt="Vite" src="https://img.shields.io/badge/Vite-8-646CFF?logo=vite&logoColor=white" />
  <img alt="Tailwind CSS" src="https://img.shields.io/badge/Tailwind_CSS-v4-06B6D4?logo=tailwindcss&logoColor=white" />
  <img alt="Unit Tests" src="https://img.shields.io/badge/Tests-21%20Passing-15803D" />
</p>

<p align="center">
  <img src="docs/screenshots/digital-twin-dusk.png" alt="MineFlow Intelligence 3D Open-Pit Digital Twin in Dusk Mode" width="100%" />
</p>

---

**MineFlow Intelligence** is a frontend-only, responsive engineering simulation platform for open-pit mining operations. It pairs a high-contrast enterprise operations console with an immersive **Three.js 3D Digital Twin**, deterministic haulage optimization models, live truck-to-shovel queueing physics, and a **24-chart Data Science & Algorithms Lab**, all running entirely in the browser with zero backend dependencies.

> **Disclaimer:** MineFlow Intelligence is an independent engineering simulation using synthetic data. It is **not** an official Petrosea product and does not represent actual Petrosea operational data, assets, or performance metrics.

---

## Screenshots

### Overview Command Center
Synchronized day-shift KPIs, hourly production vs. target velocity, active alert feed, quick Shift Report export, and a live embedded 3D pit preview.

![Overview Command Center](docs/screenshots/overview-command-center.png)

### 3D Digital Twin: Dynamic Lighting Rig
Switch seamlessly between **Day**, **Dusk**, and **Night** modes without rebuilding the WebGL scene, complete with terrain-hugging haul roads, volumetric halogen headlight beams, brake lights, rising dust plumes, and floating unit ID labels.

| Day Shift | Night Shift |
| :---: | :---: |
| ![3D Digital Twin Day Lighting](docs/screenshots/digital-twin-day.png) | ![3D Digital Twin Night Lighting](docs/screenshots/digital-twin-night.png) |

### Haulage Optimization Engine
Compare classic dispatch heuristics, toggle between **Max TPH** and **Min Cost/t** objectives, inspect fleet-size sensitivity sweeps, review shovel-to-truck move recommendations, and push balanced assignments directly to the live 3D Digital Twin.

![Haulage Optimization](docs/screenshots/haulage-optimization.png)

### Data Science & Algorithms Lab
24 live analytical visualizations powered by pure TypeScript algorithms. Click **`</> Logic`** on any chart card to inspect the exact source function and underlying mathematical formula.

![Data Science & Algorithms Lab](docs/screenshots/data-science-lab.png)

---

## Key Features

### 1. High-Detail 3D Open-Pit Digital Twin
- **Procedural open-pit terrain:** Terraced multi-bench pit mesh with geological strata vertex colors, procedural bump/roughness maps, perimeter boulders, and a dewatering sump pond.
- **Articulated heavy equipment fleet:**
  - **Haul Trucks (CAT 793F-class):** Six treaded wheels with yellow rims/hubs, twin frame rails, radiator louvers, catwalk/handrails/diagonal ladder, offset ROPS cab with mirrors and flashing beacon, twin exhaust stacks, ribbed dump bed with telescoping dual hoist cylinders, dynamic payload fill/dump mound, volumetric headlight cones, and reactive red brake lights.
  - **Hydraulic Shovels (PC2000/EX2600-class):** Crawlers with idlers/sprockets, slew ring, chamfered counterweight with hazard striping, animated swinging turret, boom/stick/bucket articulation with five bucket teeth and chrome rams.
  - **Support Fleet:** Tracked dozers with rear ripper and blade cylinders, motor graders with drawbar circle, water tankers with spray bar, and a rotary drill rig.
- **Industrial pit infrastructure:** Primary crusher with hazard retaining wall and dust hood, inclined overland conveyor with animated ore lumps, surge silo, maintenance workshop, bunded fuel farm, and a dispatch control tower with a rotating radar dish.
- **Terrain-hugging haul roads & segments:** Custom cross-section road ribbon meshes snapped directly to the pit bench elevations with no floating geometry. Click any **Haul Road Segment** to inspect length, grade (%), rolling resistance (%), speed limit, roughness (IRI), risk level, and UTM coordinates.
- **Realistic truck-to-shovel physics:** Deterministic spacing engine (`stepTruckSpacing`) enforces safe queue gaps, loading/dumping bay crawls, growing payload mounds during loading, bed hoisting during dumping, and illuminated brake lights when queued or stopped.
- **Interactive spatial layers (10 toggles):** Haul Routes (with animated directional flow arrows), Traffic Density, Production Rings, Elevation Contours, Road Conditions, Queue Congestion Halos, Operational Risk Markers, **30m UTM GIS Grid**, **Slope-Risk Heatmap**, and **Drill & Blast Pattern**.
- **Dispatch interaction & camera modes:** Click any unit to inspect live telemetry, **Hold/Release** a truck, **Reassign** its target shovel live, log events to the **Dispatch Radio**, and toggle **Orbit**, **Top-Down**, **Cinematic**, **Pit Rim**, **First-Person**, or **Tracking Cam**.
- **Zero-overhead floating 3D ID labels:** Unit ID badges (`HT-01`, `EX-02 SHV`, etc.) update directly via DOM transforms outside React's render loop and can be toggled with `L`.

### 2. Optimization & Operational Modules (16 Total)
| Group | Module | Capabilities |
| :--- | :--- | :--- |
| **Operations** | **Overview Command Center** | Live KPIs, production vs. target chart, embedded 3D pit preview, Shift Report export |
| | **3D Mine Digital Twin** | Full-screen coal-black WebGL workspace with dock, layers, radio log, and unit inspector |
| | **Fleet Management** | Equipment roster, operational status, utilization, maintenance logs, and shovel routing |
| | **Haulage Optimization** | Dispatch algorithm selector, Max TPH / Min Cost/t toggle, fleet sensitivity sweep, move planner |
| **Analytics** | **Cycle Time Analytics** | Phase decomposition (spot, load, haul, dump, return, wait), percentiles, outliers |
| | **Queue & Bottleneck Intelligence** | Shovel/dump waiting times, congestion hotspots, and lost-tonnage attribution |
| | **Production Intelligence** | Shift-over-shift comparison, ore/overburden material classes, plan vs. actual tracking |
| | **Predictive Analytics** | Regression-based forecasts for output, cycle duration, and operational risk |
| | **Equipment Health** | Vibration, coolant temperature, oil condition, and anomaly threshold alerts |
| | **Energy & Fuel Analytics** | Diesel burn by asset, route, phase, and fuel intensity (L/tonne) |
| | **Data Science & Algorithms Lab** | **24 live diagrams** with filter tabs, inspectable formulas, and complexity reference table |
| **Planning** | **Scenario Simulation** | Create, compare, persist, and reset custom what-if operational scenarios |
| | **Economic Performance** | Cost per tonne, operating expense breakdown, margin analysis, and sensitivity |
| **System** | **Data Explorer** | Multi-dataset table browser with local CSV import and export |
| | **Engineering Configuration** | Pit bench geometry, fleet specs, alert thresholds, seed control, workspace reset |
| | **System Documentation** | Model assumptions, equations, architecture notes, and simulation limitations |

### 3. Data Science & Algorithms Lab (24 Live Visualizations)
Implemented in pure, zero-dependency TypeScript (`src/simulation/algorithms.ts`):

- **Optimization & Flow (4):** Dispatch Algorithm Multi-Axis Radar, Throughput vs. Cost/Tonne Benchmark (`Greedy O(N·M)`, `MTW O(M log M)`, `LP Flow O(M³)`, `Dynamic MF O(T·M)`), and Custom SVG Shovel → Material → Destination **Sankey Mass-Balance Diagram**.
- **ML & Clustering (6):** **K-Means** Cycle Regime Clustering (Lloyd's algorithm, `k=3`), Cluster Population & Mean Duration, **Multiple Linear Regression (OLS)** normal-equations fit with ridge stabilization (`R²`, `RMSE`, `MAE`), Residual Error Diagnostics, OLS `β` Feature Weights, and Multivariate **Z-Score Anomaly Scores**.
- **Statistical & SPC (5):** **Monte Carlo** Shift Throughput Simulation (400 Box-Muller trials with Histogram, CDF, P10/P50/P90), **SPC X-bar Control Chart** (`±2σ` bands), **Pareto 80/20** Delay Root-Cause Analysis, **OEE Waterfall**, and Custom SVG **Box-and-Whisker** Cycle Phase Distribution.
- **Physics & GIS (5):** **8×8 Pearson Correlation Matrix** Heatmap, **Rimpull-Speed-Grade** Traction Curve, Required Tractive Effort vs. Fuel Burn, and Selectable **Longitudinal Haul Route Elevation & Grade Profile** (scaled to true route km and bounded to realistic open-pit ramp grades).
- **Reliability & Risk (4):** **Erlang-C (M/M/c)** Queueing Theory (`E[Wq]` & `P(wait)`), Shovel TPH Ceiling vs. Match Factor, **Weibull** Reliability `R(t)` & Hazard Rate, Component Failure Density `f(t)`, **6×6 Markov Chain** State Transition Matrix Heatmap, and Vibration vs. Coolant Z-Score Vector Map.

### 4. UX, Reporting & Persistence
- **Global Quick Search:** Press **`/`** or **`⌘/Ctrl + K`** to jump instantly to any module, equipment unit, or operational zone.
- **Printable Shift Report:** Generate an A4 print-ready Shift Operations Report (`window.print()`) or download the full snapshot as JSON.
- **Guided Tour & Shortcuts Modal:** Press **`?`** anytime for a 4-step walkthrough and full keyboard reference.
- **Fast Local Persistence:** Lighting mode, spatial layers, graphics quality, fleet overrides, haulage parameters, custom scenarios, and acknowledged alerts automatically persist in `localStorage` (with a one-click reset in Engineering Configuration).
- **Responsive Design:** Adapts cleanly from widescreen desktop monitors down to mobile viewports with a collapsible navigation drawer and scrollable control dock.

---

## Keyboard Shortcuts

| Key | Action |
| :--- | :--- |
| `/` or `⌘/Ctrl + K` | Open global search across modules, fleet, and zones |
| `?` | Open Quick Tour & Keyboard Shortcuts modal |
| `Space` | Play / pause the live simulation clock |
| `L` | Toggle 3D floating unit ID labels |
| `1` – `5` | Jump between core modules (Overview, Digital Twin, Fleet, Haulage, Cycle Time) |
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
| `npx tsx --test src/simulation/*.test.ts` | Run the simulation, dispatch, and algorithm unit tests (21 tests) |

---

## Project Structure

```text
├── docs/
│   └── screenshots/              # README showcase screenshots
├── public/
│   └── favicon.svg               # Custom "mineflow" tab icon
├── src/
│   ├── components/
│   │   ├── layout/
│   │   │   └── AppShell.tsx      # Navigation rail, top bar, search, notifications
│   │   ├── modules/              # 16 operational, analytics, planning & system views
│   │   ├── twin/
│   │   │   ├── DigitalTwinView.tsx   # Dock, layer toggles, radio log, inspectors
│   │   │   ├── MineScene3D.tsx       # Three.js engine, lighting, terrain roads, physics
│   │   │   └── mineGeometry.ts       # Procedural equipment, infrastructure & GIS layers
│   │   └── ui/                   # Reusable cards, DataTable, ShiftReport & Tour modals
│   ├── context/
│   │   └── MineContext.tsx       # Global simulation state, shortcuts & localStorage sync
│   ├── simulation/
│   │   ├── algorithms.ts         # 16 pure-TS ML, queueing, physics & stats engines
│   │   ├── dispatch.ts           # Queue spacing physics & fleet sensitivity sweep
│   │   ├── engine.ts             # Seeded terrain, fleet, cycles & optimization model
│   │   └── *.test.ts             # 21 automated node:test unit tests
│   ├── types/
│   │   └── mine.ts               # Shared domain TypeScript interfaces
│   ├── utils/
│   │   └── storage.ts            # Namespaced localStorage helpers
│   ├── App.tsx                   # Module router & boot loader
│   ├── index.css                 # Tailwind v4 imports & @media print report styles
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
- **3D Rendering:** [Three.js](https://threejs.org/) (`WebGL2`, `OrbitControls`, `RoomEnvironment`, `InstancedMesh`)
- **Data Visualization:** [Recharts](https://recharts.org/) + custom SVG Sankey, Box-and-Whisker, Correlation & Markov heatmaps
- **Styling & Motion:** [Tailwind CSS v4](https://tailwindcss.com/) + [Framer Motion](https://www.framer.com/motion/) + [Lucide Icons](https://lucide.dev/)
- **Build & Test:** [Vite](https://vite.dev/) + Node.js native test runner (`node:test` via `tsx`)

---

## Architecture Notes

- **Deterministic simulation:** All terrain relief, fleet states, cycle times, alerts, and Monte Carlo trials are driven by a configurable PRNG seed in `src/simulation/engine.ts` for reproducible comparisons.
- **Software WebGL graceful pacing:** `MineScene3D.tsx` detects software renderers (e.g., SwiftShader/llvmpipe) and applies `fenceSync` frame pacing to stay responsive on constrained environments.
- **Zero-GC animation loop:** Reusable scratch vectors/matrices, instanced dust plumes, instanced route flow arrows, and direct-DOM floating label positioning avoid per-frame React re-renders.
- **Pure frontend execution:** No API keys, servers, or external databases are required to run or deploy the built `dist/` bundle.

---

## License

Released under the [Apache-2.0 License](https://www.apache.org/licenses/LICENSE-2.0).
