import React, { createContext, useCallback, useContext, useMemo, useState } from 'react';
import { TOUR_TRACKS, type TourStep, type TourTrackId } from '../domain/tourSteps';
import { BUILT_IN_TEMPLATES } from '../domain/templates';
import { useMine } from './MineContext';
import { useProject } from './ProjectContext';

interface TourContextValue {
  isActive: boolean;
  track: TourTrackId;
  stepIndex: number;
  steps: TourStep[];
  currentStep: TourStep | null;
  startTour: (track: TourTrackId, startIndex?: number) => void;
  nextStep: () => void;
  prevStep: () => void;
  goToStep: (idx: number) => void;
  switchTrack: (nextTrack: TourTrackId) => void;
  stopTour: () => void;
}

const TourContext = createContext<TourContextValue | null>(null);

export function TourProvider({ children }: { children: React.ReactNode }) {
  const {
    activeProject,
    wizardDraft,
    wizardInitialPath,
    setScreenMode,
    openNewProjectWizard,
    setWizardStep,
    createFromTemplateQuick,
  } = useProject();
  const { setActiveModule } = useMine();

  const [isActive, setIsActive] = useState(false);
  const [track, setTrack] = useState<TourTrackId>('build');
  const [stepIndex, setStepIndex] = useState(0);

  const steps = TOUR_TRACKS[track];
  const currentStep = isActive ? (steps[stepIndex] ?? null) : null;

  const navigateForStep = useCallback(
    (step: TourStep) => {
      if (step.screenMode === 'launcher') {
        setScreenMode('launcher');
      } else if (step.screenMode === 'wizard') {
        const desiredPath = step.wizardPath ?? (step.track === 'template' ? 'template' : 'blank');
        if (!wizardDraft || wizardInitialPath !== desiredPath) {
          if (desiredPath === 'template') {
            openNewProjectWizard('template', BUILT_IN_TEMPLATES[0]);
          } else {
            openNewProjectWizard('blank');
          }
        } else {
          setScreenMode('wizard');
        }
        if (typeof step.wizardStep === 'number') {
          setWizardStep(step.wizardStep);
        }
      } else if (step.screenMode === 'workspace') {
        if (!activeProject) {
          const starter = BUILT_IN_TEMPLATES[0];
          if (starter) createFromTemplateQuick(starter);
        } else {
          setScreenMode('workspace');
        }
        if (step.module) {
          setActiveModule(step.module);
        }
      }
    },
    [
      activeProject,
      createFromTemplateQuick,
      openNewProjectWizard,
      setActiveModule,
      setScreenMode,
      setWizardStep,
      wizardDraft,
      wizardInitialPath,
    ],
  );

  const startTour = useCallback(
    (nextTrack: TourTrackId, startIndex = 0) => {
      const targetSteps = TOUR_TRACKS[nextTrack];
      const clamped = Math.max(0, Math.min(targetSteps.length - 1, startIndex));
      setTrack(nextTrack);
      setStepIndex(clamped);
      setIsActive(true);
      navigateForStep(targetSteps[clamped]);
    },
    [navigateForStep],
  );

  const goToStep = useCallback(
    (idx: number) => {
      const clamped = Math.max(0, Math.min(steps.length - 1, idx));
      setStepIndex(clamped);
      navigateForStep(steps[clamped]);
    },
    [navigateForStep, steps],
  );

  const nextStep = useCallback(() => {
    if (stepIndex >= steps.length - 1) {
      setIsActive(false);
      return;
    }
    goToStep(stepIndex + 1);
  }, [goToStep, stepIndex, steps.length]);

  const prevStep = useCallback(() => {
    if (stepIndex <= 0) return;
    goToStep(stepIndex - 1);
  }, [goToStep, stepIndex]);

  const switchTrack = useCallback(
    (nextTrack: TourTrackId) => {
      startTour(nextTrack, 0);
    },
    [startTour],
  );

  const stopTour = useCallback(() => {
    setIsActive(false);
  }, []);

  const value = useMemo<TourContextValue>(
    () => ({
      isActive,
      track,
      stepIndex,
      steps,
      currentStep,
      startTour,
      nextStep,
      prevStep,
      goToStep,
      switchTrack,
      stopTour,
    }),
    [currentStep, goToStep, isActive, nextStep, prevStep, startTour, stepIndex, steps, stopTour, switchTrack, track],
  );

  return <TourContext.Provider value={value}>{children}</TourContext.Provider>;
}

export function useTour(): TourContextValue {
  const ctx = useContext(TourContext);
  if (!ctx) throw new Error('useTour must be used inside TourProvider');
  return ctx;
}
