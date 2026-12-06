import React, { useEffect, useState } from 'react';
import {
  BarChart3,
  Bookmark,
  Dumbbell,
  Home,
  Plus,
  Settings,
  Upload,
} from 'lucide-react';
import { useI18n } from '../../core/i18n';

export type NavTab = 'home' | 'progress' | 'saved' | 'settings';

interface AppShellProps {
  activeTab: NavTab;
  onChangeTab: (tab: NavTab) => void;
  onOpenCapture: (initialFile?: File) => void;
  onOpenExercise: () => void;
  children: React.ReactNode;
}

export const AppShell: React.FC<AppShellProps> = ({
  activeTab,
  onChangeTab,
  onOpenCapture,
  onOpenExercise,
  children,
}) => {
  const { tr } = useI18n();
  const [draggingOver, setDraggingOver] = useState(false);

  useEffect(() => {
    const handleGlobalPaste = (e: ClipboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;
      const items = e.clipboardData?.items;
      if (!items) return;
      for (const item of items) {
        if (item.type.startsWith('image/')) {
          const file = item.getAsFile();
          if (file) {
            onOpenCapture(file);
            break;
          }
        }
      }
    };
    window.addEventListener('paste', handleGlobalPaste);
    return () => window.removeEventListener('paste', handleGlobalPaste);
  }, [onOpenCapture]);

  const navItems: Array<{ id: NavTab; label: string; icon: React.FC<{ className?: string }> }> = [
    { id: 'home', label: tr('Inicio', 'Home'), icon: Home },
    { id: 'progress', label: tr('Progreso', 'Progress'), icon: BarChart3 },
    { id: 'saved', label: tr('Guardadas', 'Saved'), icon: Bookmark },
    { id: 'settings', label: tr('Ajustes', 'Settings'), icon: Settings },
  ];

  return (
    <div
      className="min-h-screen bg-[#F7F7F9] dark:bg-[#0B0B0D] text-[#131014] dark:text-[#F5F5F7] flex"
      onDragOver={(e) => {
        e.preventDefault();
        if (e.dataTransfer.types.includes('Files')) setDraggingOver(true);
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) setDraggingOver(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        setDraggingOver(false);
        const file = e.dataTransfer.files?.[0];
        if (file && file.type.startsWith('image/')) {
          onOpenCapture(file);
        }
      }}
    >
      {draggingOver && (
        <div className="fixed inset-0 z-50 bg-[#131014]/70 backdrop-blur-sm flex items-center justify-center p-6 pointer-events-none">
          <div className="rounded-[28px] border-2 border-dashed border-white/60 bg-black/40 text-white px-10 py-12 text-center space-y-3">
            <Upload className="h-10 w-10 mx-auto" />
            <div className="text-xl font-extrabold">
              {tr('Suelta la foto de tu comida aquí', 'Drop your meal photo here')}
            </div>
            <p className="text-xs text-white/75">
              {tr(
                'Se abrirá lista para analizar con tu API BYOK',
                'It will open ready to analyze with your BYOK API',
              )}
            </p>
          </div>
        </div>
      )}

      <aside className="hidden sm:flex w-60 shrink-0 flex-col justify-between border-r border-[#EBEBF0] dark:border-white/10 bg-white dark:bg-[#16161A] p-4 sticky top-0 h-screen">
        <div className="space-y-6">
          <div className="flex items-center gap-2.5 px-2 pt-1">
            <img
              src="/opencal-icon.svg"
              alt="OpenCal"
              className="h-9 w-9 rounded-xl shadow-sm shrink-0"
            />
            <div>
              <div className="font-extrabold text-sm leading-tight">OpenCal</div>
              <div className="text-[10px] text-[#6B6B76] font-medium">
                {tr('100% Gratis · Local', '100% Free · Local')}
              </div>
            </div>
          </div>

          <button
            onClick={() => onOpenCapture()}
            className="w-full py-3 px-4 rounded-full bg-[#131014] dark:bg-white text-white dark:text-[#131014] font-semibold text-sm hover:opacity-90 transition flex items-center justify-center gap-2 shadow-sm"
          >
            <Plus className="h-4 w-4" />
            {tr('Registrar comida', 'Log meal')}
          </button>

          <nav className="space-y-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => onChangeTab(item.id)}
                  className={`w-full px-3.5 py-2.5 rounded-2xl text-sm font-semibold flex items-center gap-3 transition ${
                    isActive
                      ? 'bg-[#F7F7F9] dark:bg-white/10 text-[#131014] dark:text-white'
                      : 'text-[#6B6B76] hover:bg-black/5 dark:hover:bg-white/5'
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  {item.label}
                </button>
              );
            })}
          </nav>
        </div>

        <button
          onClick={onOpenExercise}
          className="w-full px-3.5 py-2.5 rounded-2xl border border-[#EBEBF0] dark:border-white/10 text-xs font-semibold text-[#6B6B76] hover:text-[#131014] dark:hover:text-white hover:bg-[#F7F7F9] dark:hover:bg-white/5 flex items-center gap-2.5 transition"
        >
          <Dumbbell className="h-4 w-4 text-[#E89B48]" />
          {tr('Registrar ejercicio', 'Log exercise')}
        </button>
      </aside>

      <main className="flex-1 min-w-0 pt-[env(safe-area-inset-top)]">
        <div className="max-w-3xl mx-auto px-4 sm:px-8 pt-6 pb-24 sm:pb-8">{children}</div>
      </main>

      <div className="sm:hidden fixed bottom-0 inset-x-0 z-40 bg-white/95 dark:bg-[#16161A]/95 backdrop-blur border-t border-[#EBEBF0] dark:border-white/10 px-4 pt-2 pb-[calc(0.5rem+env(safe-area-inset-bottom))] flex items-center justify-between">
        <div className="flex items-center justify-around flex-1 mr-3">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => onChangeTab(item.id)}
                className={`flex flex-col items-center gap-0.5 px-2 py-1 ${
                  isActive ? 'text-[#131014] dark:text-white' : 'text-[#6B6B76]'
                }`}
              >
                <Icon className="h-5 w-5" />
                <span className="text-[10px] font-semibold">{item.label}</span>
              </button>
            );
          })}
        </div>

        <button
          onClick={() => onOpenCapture()}
          aria-label={tr('Registrar comida', 'Log meal')}
          className="h-12 w-12 rounded-full bg-[#131014] dark:bg-white text-white dark:text-[#131014] flex items-center justify-center shadow-lg active:scale-95 transition shrink-0"
        >
          <Plus className="h-6 w-6" />
        </button>
      </div>
    </div>
  );
};
