import React, { useCallback, useEffect, useState } from 'react';
import { App as CapacitorApp } from '@capacitor/app';
import { StatusBar, Style } from '@capacitor/status-bar';
import { Sparkles, X } from 'lucide-react';
import { platformBridge } from './core/platform/webLocalStorage';
import { useAppStore } from './store/useAppStore';
import { OnboardingFlow } from './components/onboarding/OnboardingFlow';
import { AppShell, type NavTab } from './components/layout/AppShell';
import { DashboardPage } from './pages/DashboardPage';
import { ProgressPage } from './pages/ProgressPage';
import { SavedFoodsPage } from './pages/SavedFoodsPage';
import { SettingsPage } from './pages/SettingsPage';
import { CaptureModal } from './components/capture/CaptureModal';
import { MealDetailModal } from './components/meals/MealDetailModal';
import { ExerciseModal } from './components/exercise/ExerciseModal';
import { StreakHeatmapModal } from './components/common/StreakHeatmapModal';
import { CoachModal } from './components/coach/CoachModal';
import { IntroTutorialModal } from './components/tutorial/IntroTutorialModal';

export const App: React.FC = () => {
  const { hydrated, hydrate, profile, toast, clearToast, setSelectedDate } = useAppStore();

  const [activeTab, setActiveTab] = useState<NavTab>('home');
  const [captureOpen, setCaptureOpen] = useState(false);
  const [initialDropFile, setInitialDropFile] = useState<File | null>(null);
  const [selectedMealId, setSelectedMealId] = useState<string | null>(null);
  const [exerciseOpen, setExerciseOpen] = useState(false);
  const [streakHeatmapOpen, setStreakHeatmapOpen] = useState(false);
  const [coachOpen, setCoachOpen] = useState(false);
  const [tutorialOpen, setTutorialOpen] = useState(false);

  useEffect(() => {
    hydrate();
  }, [hydrate]);

  useEffect(() => {
    if (platformBridge.runtime !== 'capacitor') return;
    const isDark = document.documentElement.classList.contains('dark');
    StatusBar.setStyle({ style: isDark ? Style.Dark : Style.Light }).catch(() => {});
    StatusBar.setBackgroundColor({ color: isDark ? '#0B0B0D' : '#F7F7F9' }).catch(() => {});
  }, [profile?.themeMode, hydrated]);

  useEffect(() => {
    if (platformBridge.runtime !== 'capacitor') return;
    const listenerPromise = CapacitorApp.addListener('backButton', () => {
      if (captureOpen) {
        setCaptureOpen(false);
        setInitialDropFile(null);
      } else if (selectedMealId) {
        setSelectedMealId(null);
      } else if (exerciseOpen) {
        setExerciseOpen(false);
      } else if (streakHeatmapOpen) {
        setStreakHeatmapOpen(false);
      } else if (coachOpen) {
        setCoachOpen(false);
      } else if (tutorialOpen) {
        setTutorialOpen(false);
      } else if (activeTab !== 'home') {
        setActiveTab('home');
      } else {
        CapacitorApp.exitApp();
      }
    });
    return () => {
      listenerPromise.then((h) => h.remove()).catch(() => {});
    };
  }, [captureOpen, selectedMealId, exerciseOpen, streakHeatmapOpen, coachOpen, tutorialOpen, activeTab]);

  const handleOpenCapture = useCallback((file?: File) => {
    setInitialDropFile(file ?? null);
    setCaptureOpen(true);
  }, []);

  if (!hydrated) {
    return (
      <div className="min-h-screen bg-[#F7F7F9] dark:bg-[#0B0B0D] flex items-center justify-center">
        <div className="h-10 w-10 rounded-full border-2 border-[#131014] dark:border-white border-t-transparent animate-spin" />
      </div>
    );
  }

  if (!profile?.onboardingCompleted) {
    return <OnboardingFlow />;
  }

  return (
    <AppShell
      activeTab={activeTab}
      onChangeTab={setActiveTab}
      onOpenCapture={handleOpenCapture}
      onOpenExercise={() => setExerciseOpen(true)}
    >
      {activeTab === 'home' && (
        <DashboardPage
          onOpenCapture={() => handleOpenCapture()}
          onSelectMeal={(id) => setSelectedMealId(id)}
          onOpenExerciseModal={() => setExerciseOpen(true)}
          onOpenSettings={() => setActiveTab('settings')}
          onOpenStreakHeatmap={() => setStreakHeatmapOpen(true)}
          onOpenCoach={() => setCoachOpen(true)}
        />
      )}

      {activeTab === 'progress' && (
        <ProgressPage onOpenStreakHeatmap={() => setStreakHeatmapOpen(true)} />
      )}

      {activeTab === 'saved' && (
        <SavedFoodsPage onLoggedToDashboard={() => setActiveTab('home')} />
      )}

      {activeTab === 'settings' && (
        <SettingsPage onOpenTutorial={() => setTutorialOpen(true)} />
      )}

      <CaptureModal
        open={captureOpen}
        initialFile={initialDropFile}
        onClose={() => {
          setCaptureOpen(false);
          setInitialDropFile(null);
        }}
        onOpenSettings={() => setActiveTab('settings')}
        onMealOpened={(id) => setSelectedMealId(id)}
      />

      <MealDetailModal
        mealId={selectedMealId}
        onClose={() => setSelectedMealId(null)}
      />

      <ExerciseModal open={exerciseOpen} onClose={() => setExerciseOpen(false)} />

      <StreakHeatmapModal
        open={streakHeatmapOpen}
        onClose={() => setStreakHeatmapOpen(false)}
        onJumpToDate={(dateStr) => {
          setSelectedDate(dateStr);
          setActiveTab('home');
        }}
      />

      <CoachModal
        open={coachOpen}
        onClose={() => setCoachOpen(false)}
        onOpenSettings={() => setActiveTab('settings')}
      />

      <IntroTutorialModal
        open={tutorialOpen}
        mode="settings"
        onComplete={() => setTutorialOpen(false)}
        onSkip={() => setTutorialOpen(false)}
      />

      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed z-50 left-4 right-4 sm:left-auto sm:right-6 bottom-[calc(5.25rem+env(safe-area-inset-bottom))] sm:bottom-6 sm:max-w-md pointer-events-auto"
        >
          <div className="flex items-start gap-2.5 px-4 py-3 rounded-2xl bg-[#131014]/95 dark:bg-[#1E1E24]/95 text-white border border-white/10 shadow-xl backdrop-blur-md text-xs leading-relaxed">
            <Sparkles className="h-4 w-4 text-emerald-400 shrink-0 mt-0.5" />
            <span className="flex-1 font-medium">{toast.message}</span>
            <button
              type="button"
              onClick={clearToast}
              aria-label={useAppStore.getState().locale === 'en' ? 'Dismiss notice' : 'Cerrar aviso'}
              className="p-0.5 rounded-full hover:bg-white/10 text-zinc-400 hover:text-white shrink-0"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}
    </AppShell>
  );
};

export default App;
