import React, { useState } from 'react';
import {
  Bookmark,
  Check,
  Copy,
  Flame,
  Loader2,
  Minus,
  Pencil,
  Plus,
  RotateCcw,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { useI18n } from '../../core/i18n';
import { useAppStore } from '../../store/useAppStore';
import { HealthScoreBar } from '../common/ProgressRing';

interface MealDetailModalProps {
  mealId: string | null;
  onClose: () => void;
}

export const MealDetailModal: React.FC<MealDetailModalProps> = ({ mealId, onClose }) => {
  const {
    meals,
    updateMealMeta,
    updateMealDirectTotals,
    updateMealItemGrams,
    addMealItem,
    removeMealItem,
    deleteMeal,
    duplicateMealToDate,
    toggleBookmarkMeal,
    fixMealWithAI,
    undoMealFix,
  } = useAppStore();
  const { locale, tr } = useI18n();

  const meal = meals.find((m) => m.id === mealId);
  const [editingTotals, setEditingTotals] = useState(false);
  const [editKcal, setEditKcal] = useState(0);
  const [editP, setEditP] = useState(0);
  const [editC, setEditC] = useState(0);
  const [editF, setEditF] = useState(0);

  const [showFixBox, setShowFixBox] = useState(false);
  const [fixText, setFixText] = useState('');
  const [fixing, setFixing] = useState(false);
  const [fixError, setFixError] = useState<string | null>(null);

  const [showAddIng, setShowAddIng] = useState(false);
  const [newIngName, setNewIngName] = useState('');
  const [newIngGrams, setNewIngGrams] = useState(50);
  const [newIngKcal, setNewIngKcal] = useState(100);
  const [newIngP, setNewIngP] = useState(5);
  const [newIngC, setNewIngC] = useState(10);
  const [newIngF, setNewIngF] = useState(4);

  if (!mealId || !meal) return null;

  const hiddenChips = [
    {
      label: tr('+1 cdta aceite (+44 kcal)', '+1 tsp oil (+44 kcal)'),
      name: tr('Aceite de oliva (cocción)', 'Olive oil (cooking)'),
      grams: 5,
      kcal: 44,
      p: 0,
      c: 0,
      f: 5,
    },
    {
      label: tr('+1 cda mantequilla (+102 kcal)', '+1 tbsp butter (+102 kcal)'),
      name: tr('Mantequilla', 'Butter'),
      grams: 14,
      kcal: 102,
      p: 0.1,
      c: 0,
      f: 11.5,
    },
    {
      label: tr('+1 cda aderezo (+70 kcal)', '+1 tbsp dressing (+70 kcal)'),
      name: tr('Aderezo cremoso / vinagreta', 'Creamy dressing / vinaigrette'),
      grams: 15,
      kcal: 70,
      p: 0.3,
      c: 1.5,
      f: 7,
    },
  ];

  const loggedTime = new Date(meal.loggedAt).toLocaleTimeString(
    locale === 'en' ? 'en-US' : 'es-ES',
    {
      hour: '2-digit',
      minute: '2-digit',
    },
  );

  const handleRunFix = async () => {
    if (!fixText.trim()) return;
    setFixing(true);
    setFixError(null);
    try {
      await fixMealWithAI(meal.id, fixText.trim());
      setFixText('');
      setShowFixBox(false);
    } catch (err) {
      setFixError(
        err instanceof Error
          ? err.message
          : tr('Error al corregir resultados con IA.', 'Error fixing results with AI.'),
      );
    } finally {
      setFixing(false);
    }
  };

  const handleAddQuickChip = async (chip: (typeof hiddenChips)[number]) => {
    const scale = 100 / chip.grams;
    await addMealItem(meal.id, {
      name: chip.name,
      portionLabel: `${chip.grams}g`,
      grams: chip.grams,
      calories: chip.kcal,
      proteinG: chip.p,
      carbsG: chip.c,
      fatG: chip.f,
      fiberG: 0,
      sugarG: 0,
      sodiumMg: 0,
      kcalPer100g: Number((chip.kcal * scale).toFixed(2)),
      proteinPer100g: Number((chip.p * scale).toFixed(2)),
      carbsPer100g: Number((chip.c * scale).toFixed(2)),
      fatPer100g: Number((chip.f * scale).toFixed(2)),
      fiberPer100g: 0,
      sugarPer100g: 0,
      sodiumPer100g: 0,
      confidence: 'high',
      isHiddenIngredient: true,
    });
  };

  const handleAddCustomIngredient = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newIngName.trim()) return;
    const g = Math.max(1, newIngGrams);
    const scale = 100 / g;
    await addMealItem(meal.id, {
      name: newIngName.trim(),
      portionLabel: `${g}g`,
      grams: g,
      calories: newIngKcal,
      proteinG: newIngP,
      carbsG: newIngC,
      fatG: newIngF,
      fiberG: 0,
      sugarG: 0,
      sodiumMg: 0,
      kcalPer100g: Number((newIngKcal * scale).toFixed(2)),
      proteinPer100g: Number((newIngP * scale).toFixed(2)),
      carbsPer100g: Number((newIngC * scale).toFixed(2)),
      fatPer100g: Number((newIngF * scale).toFixed(2)),
      fiberPer100g: 0,
      sugarPer100g: 0,
      sodiumPer100g: 0,
      confidence: 'high',
      isHiddenIngredient: false,
    });
    setNewIngName('');
    setShowAddIng(false);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/55 backdrop-blur-sm p-0 sm:p-4">
      <div className="w-full sm:max-w-xl bg-white dark:bg-[#16161A] border border-[#EBEBF0] dark:border-white/10 rounded-t-[28px] sm:rounded-[28px] shadow-2xl overflow-hidden max-h-[92dvh] flex flex-col">
        <div className="relative h-44 sm:h-48 bg-[#131014] shrink-0 overflow-hidden">
          {meal.imageDataUrl || meal.thumbDataUrl ? (
            <img
              src={meal.imageDataUrl || meal.thumbDataUrl}
              alt={meal.mealName}
              className="w-full h-full object-cover opacity-90"
            />
          ) : (
            <div className="w-full h-full bg-gradient-to-br from-zinc-800 to-zinc-950 flex items-center justify-center text-white/30">
              <Flame className="h-14 w-14" />
            </div>
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/15 to-black/35" />

          <div className="absolute top-4 inset-x-4 flex items-center justify-between">
            <button
              onClick={onClose}
              className="h-9 w-9 rounded-full bg-black/45 backdrop-blur text-white flex items-center justify-center hover:bg-black/65"
            >
              <X className="h-4 w-4" />
            </button>
            <div className="flex items-center gap-2">
              <button
                onClick={() => toggleBookmarkMeal(meal.id)}
                title={tr('Guardar en Comidas Guardadas', 'Save to Saved Meals')}
                className={`h-9 w-9 rounded-full backdrop-blur flex items-center justify-center transition ${
                  meal.isBookmarked
                    ? 'bg-amber-400 text-[#131014]'
                    : 'bg-black/45 text-white hover:bg-black/65'
                }`}
              >
                <Bookmark className="h-4 w-4" fill={meal.isBookmarked ? 'currentColor' : 'none'} />
              </button>
              <button
                onClick={async () => {
                  await duplicateMealToDate(meal.id);
                  onClose();
                }}
                title={tr('Duplicar en este día', 'Duplicate on this day')}
                className="h-9 w-9 rounded-full bg-black/45 backdrop-blur text-white flex items-center justify-center hover:bg-black/65"
              >
                <Copy className="h-4 w-4" />
              </button>
              <button
                onClick={async () => {
                  await deleteMeal(meal.id);
                  onClose();
                }}
                title={tr('Eliminar comida', 'Delete meal')}
                className="h-9 w-9 rounded-full bg-black/45 backdrop-blur text-red-300 flex items-center justify-center hover:bg-red-600 hover:text-white"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div className="absolute bottom-3 left-5 right-5 flex items-end justify-between text-white">
            <span className="text-xs px-2.5 py-1 rounded-full bg-black/50 backdrop-blur font-medium">
              {loggedTime} ·{' '}
              {meal.aiModelUsed ? `${tr('IA', 'AI')}: ${meal.aiModelUsed}` : meal.sourceType}
            </span>
            {meal.previousSnapshot && (
              <button
                onClick={() => undoMealFix(meal.id)}
                className="text-xs px-3 py-1 rounded-full bg-white text-[#131014] font-semibold inline-flex items-center gap-1 shadow"
              >
                <RotateCcw className="h-3 w-3" /> {tr('Deshacer Fix', 'Undo Fix')}
              </button>
            )}
          </div>
        </div>

        <div className="p-5 sm:p-6 overflow-y-auto space-y-5 flex-1">
          <div className="flex items-start justify-between gap-3">
            <input
              type="text"
              value={meal.mealName}
              onChange={(e) => updateMealMeta(meal.id, { mealName: e.target.value })}
              className="flex-1 text-xl font-extrabold tracking-tight bg-transparent focus:outline-none focus:bg-[#F7F7F9] dark:focus:bg-white/5 rounded-lg px-1 -ml-1"
            />
            <div className="inline-flex items-center gap-2 px-2 py-1 rounded-full border border-[#EBEBF0] dark:border-white/15 bg-[#F7F7F9] dark:bg-white/5 shrink-0">
              <button
                onClick={() =>
                  updateMealMeta(meal.id, { servings: Math.max(0.5, Number((meal.servings - 0.5).toFixed(1))) })
                }
                className="h-6 w-6 rounded-full hover:bg-black/10 flex items-center justify-center"
              >
                <Minus className="h-3.5 w-3.5" />
              </button>
              <span className="text-xs font-bold tabular-nums min-w-[28px] text-center">
                {meal.servings}x
              </span>
              <button
                onClick={() =>
                  updateMealMeta(meal.id, { servings: Number((meal.servings + 0.5).toFixed(1)) })
                }
                className="h-6 w-6 rounded-full hover:bg-black/10 flex items-center justify-center"
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          <div className="space-y-2.5">
            {editingTotals ? (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  await updateMealDirectTotals(meal.id, {
                    calories: editKcal,
                    proteinG: editP,
                    carbsG: editC,
                    fatG: editF,
                  });
                  setEditingTotals(false);
                }}
                className="p-4 rounded-2xl bg-[#F7F7F9] dark:bg-white/5 border border-[#131014]/25 dark:border-white/25 space-y-3"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold">
                    {tr('Editar totales directamente', 'Edit totals directly')}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setEditingTotals(false)}
                      className="px-2.5 py-1 rounded-full text-xs text-[#6B6B76] hover:bg-black/5"
                    >
                      {tr('Cancelar', 'Cancel')}
                    </button>
                    <button
                      type="submit"
                      className="px-3 py-1 rounded-full bg-[#131014] dark:bg-white text-white dark:text-[#131014] text-xs font-semibold inline-flex items-center gap-1"
                    >
                      <Check className="h-3 w-3" /> {tr('Guardar', 'Save')}
                    </button>
                  </div>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  <label className="space-y-1">
                    <span className="text-[11px] font-semibold text-[#6B6B76]">
                      {tr('Calorías', 'Calories')}
                    </span>
                    <input
                      type="number"
                      min={0}
                      autoFocus
                      value={editKcal}
                      onChange={(e) => setEditKcal(Number(e.target.value) || 0)}
                      className="w-full px-2.5 py-2 rounded-xl bg-white dark:bg-[#16161A] border border-[#EBEBF0] dark:border-white/10 font-extrabold text-sm tabular-nums"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-[11px] font-semibold text-[#E85D5D]">
                      {tr('Proteína (g)', 'Protein (g)')}
                    </span>
                    <input
                      type="number"
                      min={0}
                      step="0.1"
                      value={editP}
                      onChange={(e) => setEditP(Number(e.target.value) || 0)}
                      className="w-full px-2.5 py-2 rounded-xl bg-white dark:bg-[#16161A] border border-[#EBEBF0] dark:border-white/10 font-extrabold text-sm tabular-nums"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-[11px] font-semibold text-[#E89B48]">
                      {tr('Carbos (g)', 'Carbs (g)')}
                    </span>
                    <input
                      type="number"
                      min={0}
                      step="0.1"
                      value={editC}
                      onChange={(e) => setEditC(Number(e.target.value) || 0)}
                      className="w-full px-2.5 py-2 rounded-xl bg-white dark:bg-[#16161A] border border-[#EBEBF0] dark:border-white/10 font-extrabold text-sm tabular-nums"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-[11px] font-semibold text-[#4A90E2]">
                      {tr('Grasas (g)', 'Fat (g)')}
                    </span>
                    <input
                      type="number"
                      min={0}
                      step="0.1"
                      value={editF}
                      onChange={(e) => setEditF(Number(e.target.value) || 0)}
                      className="w-full px-2.5 py-2 rounded-xl bg-white dark:bg-[#16161A] border border-[#EBEBF0] dark:border-white/10 font-extrabold text-sm tabular-nums"
                    />
                  </label>
                </div>
              </form>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setEditKcal(meal.totalCalories);
                    setEditP(meal.totalProteinG);
                    setEditC(meal.totalCarbsG);
                    setEditF(meal.totalFatG);
                    setEditingTotals(true);
                  }}
                  className="w-full text-left p-4 rounded-2xl bg-[#F7F7F9] dark:bg-white/5 border border-[#EBEBF0] dark:border-white/10 hover:border-black/25 dark:hover:border-white/25 transition flex items-center justify-between group"
                  title={tr(
                    'Haz clic para editar calorías y macros directamente',
                    'Click to edit calories and macros directly',
                  )}
                >
                  <div className="flex items-center gap-2.5">
                    <div className="h-9 w-9 rounded-full bg-white dark:bg-[#16161A] flex items-center justify-center">
                      <Flame className="h-4 w-4" />
                    </div>
                    <div>
                      <span className="text-sm font-semibold text-[#6B6B76] block">
                        {tr('Calorías totales', 'Total calories')}
                      </span>
                      <span className="text-[10px] text-[#6B6B76] opacity-75">
                        {tr('Clic para editar manualmente', 'Click to edit manually')}
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-2xl font-extrabold tabular-nums">{meal.totalCalories}</span>
                    <Pencil className="h-3.5 w-3.5 text-[#6B6B76] opacity-60 group-hover:opacity-100" />
                  </div>
                </button>

                <div className="grid grid-cols-3 gap-2.5">
                  {(
                    [
                      [tr('Proteína', 'Protein'), meal.totalProteinG, 'text-[#E85D5D]'],
                      [tr('Carbos', 'Carbs'), meal.totalCarbsG, 'text-[#E89B48]'],
                      [tr('Grasas', 'Fat'), meal.totalFatG, 'text-[#4A90E2]'],
                    ] as const
                  ).map(([label, val, colorCls]) => (
                    <button
                      type="button"
                      key={label}
                      onClick={() => {
                        setEditKcal(meal.totalCalories);
                        setEditP(meal.totalProteinG);
                        setEditC(meal.totalCarbsG);
                        setEditF(meal.totalFatG);
                        setEditingTotals(true);
                      }}
                      className="text-left p-3.5 rounded-2xl bg-[#F7F7F9] dark:bg-white/5 border border-[#EBEBF0] dark:border-white/10 hover:border-black/25 dark:hover:border-white/25 transition group"
                    >
                      <div className="flex items-center justify-between">
                        <span className={`text-[11px] font-semibold ${colorCls}`}>{label}</span>
                        <Pencil className="h-3 w-3 text-[#6B6B76] opacity-0 group-hover:opacity-100 transition" />
                      </div>
                      <div className="text-lg font-extrabold tabular-nums mt-0.5">{val}g</div>
                    </button>
                  ))}
                </div>
              </>
            )}

            <div className="flex items-center justify-between text-xs text-[#6B6B76] px-1">
              <span>
                {tr('Fibra:', 'Fiber:')} <strong className="tabular-nums">{meal.totalFiberG}g</strong>
              </span>
              <span>
                {tr('Azúcar:', 'Sugar:')} <strong className="tabular-nums">{meal.totalSugarG}g</strong>
              </span>
              <span>
                {tr('Sodio:', 'Sodium:')} <strong className="tabular-nums">{meal.totalSodiumMg}mg</strong>
              </span>
            </div>
          </div>

          {typeof meal.healthScore === 'number' && (
            <div className="p-4 rounded-2xl bg-[#F7F7F9] dark:bg-white/5 border border-[#EBEBF0] dark:border-white/10">
              <HealthScoreBar score={meal.healthScore} reason={meal.healthScoreReason} />
            </div>
          )}

          <div className="space-y-2">
            <div className="text-xs font-semibold text-[#6B6B76]">
              {tr('¿Llevaba ingredientes ocultos? (1 clic)', 'Had hidden ingredients? (1 tap)')}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {hiddenChips.map((chip) => (
                <button
                  key={chip.label}
                  onClick={() => handleAddQuickChip(chip)}
                  className="px-3 py-1.5 rounded-full text-[11px] font-semibold bg-[#F7F7F9] dark:bg-white/5 border border-[#EBEBF0] dark:border-white/10 hover:border-[#131014] dark:hover:border-white transition"
                >
                  {chip.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold">
                {tr('Ingredientes (edita los gramos en vivo)', 'Ingredients (edit grams live)')}
              </h3>
              <button
                onClick={() => setShowAddIng((v) => !v)}
                className="text-xs font-semibold text-[#4A90E2] hover:underline inline-flex items-center gap-1"
              >
                <Plus className="h-3.5 w-3.5" /> {tr('Añadir', 'Add')}
              </button>
            </div>

            {showAddIng && (
              <form
                onSubmit={handleAddCustomIngredient}
                className="p-3.5 rounded-2xl bg-[#F7F7F9] dark:bg-white/5 border border-[#EBEBF0] dark:border-white/10 space-y-2.5"
              >
                <input
                  type="text"
                  required
                  placeholder={tr('Nombre del ingrediente', 'Ingredient name')}
                  value={newIngName}
                  onChange={(e) => setNewIngName(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-white dark:bg-[#16161A] border border-[#EBEBF0] dark:border-white/10 text-xs"
                />
                <div className="grid grid-cols-5 gap-2 text-[11px]">
                  <label>
                    {tr('Gramos', 'Grams')}
                    <input
                      type="number"
                      value={newIngGrams}
                      onChange={(e) => setNewIngGrams(Number(e.target.value) || 0)}
                      className="w-full mt-0.5 px-2 py-1.5 rounded-lg bg-white dark:bg-[#16161A] border border-black/10 font-bold tabular-nums"
                    />
                  </label>
                  <label>
                    Kcal
                    <input
                      type="number"
                      value={newIngKcal}
                      onChange={(e) => setNewIngKcal(Number(e.target.value) || 0)}
                      className="w-full mt-0.5 px-2 py-1.5 rounded-lg bg-white dark:bg-[#16161A] border border-black/10 font-bold tabular-nums"
                    />
                  </label>
                  <label>
                    {tr('Prot', 'Prot')}
                    <input
                      type="number"
                      value={newIngP}
                      onChange={(e) => setNewIngP(Number(e.target.value) || 0)}
                      className="w-full mt-0.5 px-2 py-1.5 rounded-lg bg-white dark:bg-[#16161A] border border-black/10 font-bold tabular-nums"
                    />
                  </label>
                  <label>
                    Carbs
                    <input
                      type="number"
                      value={newIngC}
                      onChange={(e) => setNewIngC(Number(e.target.value) || 0)}
                      className="w-full mt-0.5 px-2 py-1.5 rounded-lg bg-white dark:bg-[#16161A] border border-black/10 font-bold tabular-nums"
                    />
                  </label>
                  <label>
                    {tr('Grasa', 'Fat')}
                    <input
                      type="number"
                      value={newIngF}
                      onChange={(e) => setNewIngF(Number(e.target.value) || 0)}
                      className="w-full mt-0.5 px-2 py-1.5 rounded-lg bg-white dark:bg-[#16161A] border border-black/10 font-bold tabular-nums"
                    />
                  </label>
                </div>
                <button
                  type="submit"
                  className="px-4 py-1.5 rounded-full bg-[#131014] dark:bg-white text-white dark:text-[#131014] text-xs font-semibold"
                >
                  {tr('Agregar ingrediente', 'Add ingredient')}
                </button>
              </form>
            )}

            <div className="space-y-2">
              {meal.items.map((item) => (
                <div
                  key={item.id}
                  className="p-3 rounded-2xl bg-[#F7F7F9] dark:bg-white/5 border border-[#EBEBF0] dark:border-white/10 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="font-semibold text-sm truncate">{item.name}</span>
                      {item.isHiddenIngredient && (
                        <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-amber-500/15 text-amber-700 dark:text-amber-300 font-semibold">
                          {tr('Oculto', 'Hidden')}
                        </span>
                      )}
                      {item.confidence === 'low' && (
                        <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-red-500/15 text-[#E85D5D] font-semibold">
                          {tr('Est. aprox.', 'Approx. est.')}
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-[#6B6B76] tabular-nums mt-0.5">
                      P {item.proteinG}g · C {item.carbsG}g · {tr('G', 'F')} {item.fatG}g
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <div className="flex items-center gap-1 bg-white dark:bg-[#16161A] border border-[#EBEBF0] dark:border-white/10 rounded-xl px-2 py-1">
                      <input
                        type="number"
                        min={0}
                        step={5}
                        value={item.grams}
                        onChange={(e) =>
                          updateMealItemGrams(meal.id, item.id, Number(e.target.value) || 0)
                        }
                        className="w-12 text-right font-bold text-xs tabular-nums bg-transparent focus:outline-none"
                      />
                      <span className="text-[11px] text-[#6B6B76]">g</span>
                    </div>
                    <span className="text-xs font-bold tabular-nums w-14 text-right">
                      {item.calories} kcal
                    </span>
                    <button
                      onClick={() => removeMealItem(meal.id, item.id)}
                      className="text-[#6B6B76] hover:text-[#E85D5D] p-1"
                      title={tr('Quitar ingrediente', 'Remove ingredient')}
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {showFixBox && (
            <div className="p-4 rounded-2xl bg-[#F7F7F9] dark:bg-white/5 border border-[#131014]/20 dark:border-white/20 space-y-2.5">
              <div className="text-xs font-bold flex items-center gap-1.5">
                <Sparkles className="h-3.5 w-3.5" />{' '}
                {tr('¿Qué debe corregir la IA?', 'What should AI fix?')}
              </div>
              <textarea
                rows={2}
                placeholder={tr(
                  'Ej. "El arroz es integral y son 100g, no 160g; quita el aceite."',
                  'e.g. "The rice is brown rice and it is 100g, not 160g; remove the oil."',
                )}
                value={fixText}
                onChange={(e) => setFixText(e.target.value)}
                className="w-full p-2.5 rounded-xl bg-white dark:bg-[#16161A] border border-[#EBEBF0] dark:border-white/10 text-xs focus:outline-none"
              />
              {fixError && (
                <p className="text-xs font-mono text-[#E85D5D] bg-red-500/10 p-2 rounded-lg break-words select-text">
                  {fixError}
                </p>
              )}
              <div className="flex justify-end gap-2">
                <button
                  onClick={() => setShowFixBox(false)}
                  className="px-3 py-1.5 rounded-full text-xs font-semibold text-[#6B6B76]"
                >
                  {tr('Cancelar', 'Cancel')}
                </button>
                <button
                  disabled={fixing || !fixText.trim()}
                  onClick={handleRunFix}
                  className="px-4 py-1.5 rounded-full bg-[#131014] dark:bg-white text-white dark:text-[#131014] text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-40"
                >
                  {fixing && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  {tr('Aplicar corrección', 'Apply fix')}
                </button>
              </div>
            </div>
          )}
        </div>

        <div className="px-5 py-4 border-t border-black/5 dark:border-white/10 bg-white dark:bg-[#16161A] flex items-center gap-3">
          <button
            onClick={() => setShowFixBox((v) => !v)}
            className="flex-1 py-3 rounded-full border border-[#EBEBF0] dark:border-white/15 bg-[#F7F7F9] dark:bg-white/5 font-semibold text-sm hover:bg-black/5 inline-flex items-center justify-center gap-1.5"
          >
            <Sparkles className="h-4 w-4" />
            {tr('Corregir con IA', 'Fix Results')}
          </button>
          <button
            onClick={onClose}
            className="flex-1 py-3 rounded-full bg-[#131014] dark:bg-white text-white dark:text-[#131014] font-semibold text-sm hover:opacity-90"
          >
            {tr('Listo', 'Done')}
          </button>
        </div>
      </div>
    </div>
  );
};
