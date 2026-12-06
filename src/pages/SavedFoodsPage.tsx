import React, { useState } from 'react';
import { Bookmark, Flame, Plus, Search, Trash2, Utensils } from 'lucide-react';
import { useI18n } from '../core/i18n';
import { useAppStore } from '../store/useAppStore';

interface SavedFoodsPageProps {
  onLoggedToDashboard: () => void;
}

export const SavedFoodsPage: React.FC<SavedFoodsPageProps> = ({ onLoggedToDashboard }) => {
  const { savedFoods, logSavedFood, deleteSavedFood } = useAppStore();
  const { tr } = useI18n();
  const [query, setQuery] = useState('');

  const filtered = savedFoods.filter((sf) =>
    sf.name.toLowerCase().includes(query.trim().toLowerCase()),
  );

  return (
    <div className="space-y-6 pb-20 sm:pb-10">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight">
          {tr('Comidas Guardadas', 'Saved Meals')}
        </h1>
        <p className="text-sm text-[#6B6B76] dark:text-zinc-400">
          {tr(
            'Reutiliza tus platos frecuentes corregidos en 1 clic sin gastar tokens de IA.',
            'Reuse your verified favorite meals in 1 tap without using AI tokens.',
          )}
        </p>
      </div>

      <div className="relative">
        <Search className="h-4 w-4 text-[#6B6B76] absolute left-4 top-1/2 -translate-y-1/2" />
        <input
          type="text"
          placeholder={tr('Buscar comida guardada...', 'Search saved meals...')}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          className="w-full pl-11 pr-4 py-3 rounded-2xl bg-white dark:bg-[#16161A] border border-[#EBEBF0] dark:border-white/10 text-sm focus:outline-none focus:ring-2 focus:ring-[#131014] dark:focus:ring-white"
        />
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-card bg-white dark:bg-[#16161A] border border-dashed border-[#EBEBF0] dark:border-white/15 p-10 text-center space-y-2">
          <div className="mx-auto h-12 w-12 rounded-2xl bg-[#F7F7F9] dark:bg-white/5 flex items-center justify-center text-[#6B6B76]">
            <Bookmark className="h-5 w-5" />
          </div>
          <p className="font-semibold text-sm">
            {tr('Aún no tienes comidas guardadas', 'No saved meals yet')}
          </p>
          <p className="text-xs text-[#6B6B76] max-w-sm mx-auto">
            {tr(
              'Abre cualquier comida en tu Dashboard y toca el ícono de marcador (Bookmark) para guardarla aquí con todos sus ingredientes y gramos exactos.',
              'Open any meal on your Dashboard and tap the Bookmark icon to save it here with all its exact ingredients and grams.',
            )}
          </p>
        </div>
      ) : (
        <div className="grid sm:grid-cols-2 gap-3">
          {filtered.map((sf) => (
            <div
              key={sf.id}
              className="rounded-card bg-white dark:bg-[#16161A] border border-[#EBEBF0] dark:border-white/10 p-4 flex items-center justify-between gap-3"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="h-14 w-14 rounded-2xl overflow-hidden bg-[#F7F7F9] dark:bg-white/5 shrink-0 flex items-center justify-center">
                  {sf.thumbDataUrl ? (
                    <img src={sf.thumbDataUrl} alt={sf.name} className="h-full w-full object-cover" />
                  ) : (
                    <Utensils className="h-5 w-5 text-[#6B6B76]" />
                  )}
                </div>
                <div className="min-w-0">
                  <div className="font-bold text-sm truncate">{sf.name}</div>
                  <div className="text-xs font-extrabold tabular-nums flex items-center gap-1 mt-0.5">
                    <Flame className="h-3 w-3" fill="currentColor" />
                    {sf.totalCalories} kcal
                  </div>
                  <div className="text-[11px] text-[#6B6B76] tabular-nums mt-0.5">
                    P {sf.totalProteinG}g · C {sf.totalCarbsG}g · {tr('G', 'F')} {sf.totalFatG}g
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  onClick={async () => {
                    await logSavedFood(sf.id);
                    onLoggedToDashboard();
                  }}
                  className="px-3.5 py-2 rounded-full bg-[#131014] dark:bg-white text-white dark:text-[#131014] text-xs font-semibold inline-flex items-center gap-1 hover:opacity-90"
                >
                  <Plus className="h-3.5 w-3.5" /> {tr('Hoy', 'Today')}
                </button>
                <button
                  onClick={() => deleteSavedFood(sf.id)}
                  className="p-2 rounded-full text-[#6B6B76] hover:text-[#E85D5D] hover:bg-red-500/10"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
