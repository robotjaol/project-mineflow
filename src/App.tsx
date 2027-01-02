/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useRef, useState } from 'react';
import { AppShell } from './components/layout/AppShell';
import { ConfigurationModule } from './components/modules/ConfigurationModule';
import { CycleTimeModule } from './components/modules/CycleTimeModule';
import { DataExplorerModule } from './components/modules/DataExplorerModule';
import { DataScienceLabModule } from './components/modules/DataScienceLabModule';
import { DocumentationModule } from './components/modules/DocumentationModule';
import { EconomicPerformanceModule } from './components/modules/EconomicPerformanceModule';
import { EnergyFuelModule } from './components/modules/EnergyFuelModule';
import { EquipmentHealthModule } from './components/modules/EquipmentHealthModule';
import { FleetModule } from './components/modules/FleetModule';
import { HaulageOptimizationModule } from './components/modules/HaulageOptimizationModule';
import { OverviewModule } from './components/modules/OverviewModule';
import { PredictiveModule } from './components/modules/PredictiveModule';
import { ProductionModule } from './components/modules/ProductionModule';
import { QueueBottleneckModule } from './components/modules/QueueBottleneckModule';
import { ScenarioSimulationModule } from './components/modules/ScenarioSimulationModule';
import { ProjectLauncher } from './components/project/ProjectLauncher';
import { ProjectSetupWizard } from './components/project/ProjectSetupWizard';
import { DigitalTwinView } from './components/twin/DigitalTwinView';
import { BrandLoader } from './components/ui/BrandLoader';
import { ModuleSkeleton } from './components/ui/ModuleSkeleton';
import { SpotlightTour } from './components/ui/SpotlightTour';
import { MineProvider, useMine } from './context/MineContext';
import { ProjectProvider, useProject } from './context/ProjectContext';
import { TourProvider } from './context/TourContext';
import { isWorkspaceRouteEnabled } from './domain/modules';

function ModuleRouter() {
  const { activeModule, setActiveModule } = useMine();
  const { activeProject } = useProject();
  const [transitioning, setTransitioning] = useState(false);
  const firstMountRef = useRef(true);

  useEffect(() => {
    if (activeProject && !isWorkspaceRouteEnabled(activeModule, activeProject.modules)) {
      setActiveModule('overview');
    }
  }, [activeModule, activeProject, setActiveModule]);

  useEffect(() => {
    if (firstMountRef.current) {
      firstMountRef.current = false;
      return;
    }
    setTransitioning(true);
    const t = window.setTimeout(() => setTransitioning(false), 180);
    return () => window.clearTimeout(t);
  }, [activeModule]);

  if (transitioning) {
    return <ModuleSkeleton variant={activeModule === 'twin' ? 'twin' : 'analytics'} />;
  }

  switch (activeModule) {
    case 'twin':
      return <DigitalTwinView />;
    case 'fleet':
      return <FleetModule />;
    case 'haulage':
      return <HaulageOptimizationModule />;
    case 'cycle':
      return <CycleTimeModule />;
    case 'queues':
      return <QueueBottleneckModule />;
    case 'production':
      return <ProductionModule />;
    case 'predictive':
      return <PredictiveModule />;
    case 'health':
      return <EquipmentHealthModule />;
    case 'energy':
      return <EnergyFuelModule />;
    case 'datascience':
      return <DataScienceLabModule />;
    case 'scenarios':
      return <ScenarioSimulationModule />;
    case 'economics':
      return <EconomicPerformanceModule />;
    case 'explorer':
      return <DataExplorerModule />;
    case 'config':
      return <ConfigurationModule />;
    case 'docs':
      return <DocumentationModule />;
    case 'overview':
    default:
      return <OverviewModule />;
  }
}

function AppContent() {
  const { screenMode } = useProject();
  const [showLoader, setShowLoader] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return !window.location.search.includes('autostart=1');
  });

  return (
    <>
      {showLoader && <BrandLoader onDone={() => setShowLoader(false)} />}
      {screenMode === 'launcher' && <ProjectLauncher />}
      {screenMode === 'wizard' && <ProjectSetupWizard />}
      {screenMode === 'workspace' && (
        <AppShell>
          <ModuleRouter />
        </AppShell>
      )}
    </>
  );
}

export default function App() {
  return (
    <ProjectProvider>
      <MineProvider>
        <TourProvider>
          <AppContent />
          <SpotlightTour />
        </TourProvider>
      </MineProvider>
    </ProjectProvider>
  );
}
