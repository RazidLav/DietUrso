import { useWindowDimensions } from "react-native";
import { useCloudDataRefresh } from "../../../src/cloud/useCloudDataRefresh";
import React, { useMemo, useCallback, useState } from "react";
import {
  ScrollView,
  StyleSheet,
  Text,
  View,
  Pressable,
  Modal,
  TextInput,
  KeyboardAvoidingView,
  Platform,
} from "react-native";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import MaterialDesignIcons from "@react-native-vector-icons/material-design-icons";
import { colors, withAlpha, radius, spacing } from "../../../src/theme";
import MacroSummary from "../../../src/components/MacroSummary";
import {
  addConsumption,
  listPlans,
  getChosenOption,
  listConsumption,
  optionMacros,
  removeConsumptionForDayMeal,
  setChosenOption,
} from "../../../src/store/planStore";
import { todayISO } from "../../../src/utils/date";
import type { ConsumptionEntry, Food, FoodCatalogItem, Meal, MealOption, Plan } from "../../../src/types/plan";
import { createPlanConsumption, resolvePlanFood } from "../../../src/nutrition/records";
import { listFoodCatalog } from "../../../src/store/nutritionStore";

export default function MealDetailScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { width } = useWindowDimensions();
  const wide = width >= 1100;
  const compact = width < 420;
  const gutter = width >= 768 ? spacing.xl : spacing.lg;
  const { planId, mealId, date: dateParam } = useLocalSearchParams<{
    planId: string;
    mealId: string;
    date?: string;
  }>();
  const date = dateParam ?? todayISO();

  const [plan, setPlan] = useState<Plan | null>(null);
  const [proteinOpen, setProteinOpen] = useState(false);
  const [includedExtras, setIncludedExtras] = useState<string[]>([]);
  const [optionsOpen, setOptionsOpen] = useState(false);
  const [optionId, setOptionId] = useState<string | null>(null);
  // per-food substitution overrides (foodId -> subId or "original")
  const [subs, setSubs] = useState<Record<string, string>>({});
  const [entry, setEntry] = useState<ConsumptionEntry | null>(null);
  const [catalog, setCatalog] = useState<FoodCatalogItem[]>([]);

  // Modify modal state
  const [showModify, setShowModify] = useState(false);
  const [modNote, setModNote] = useState("");
  const [modFreeMeal, setModFreeMeal] = useState(false);
  const [quantities, setQuantities] = useState<Record<string, string>>({});
  const [actualTime, setActualTime] = useState("");

  const load = useCallback(async () => {
    const [plans, foodCatalog] = await Promise.all([listPlans(), listFoodCatalog()]);
    const p = plans.find(item => item.id === planId) ?? null;
    setPlan(p);
    setCatalog(foodCatalog);
    if (!p) return;
    const meal = p.meals.find((m) => m.id === mealId);
    if (!meal) return;
    const chosen = await getChosenOption(date, mealId as string);
    setOptionId(meal.options.some(option => option.id === chosen) ? chosen : meal.options[0]?.id ?? null);
    const all = await listConsumption();
    setEntry(all.find((e) => e.date === date && e.mealId === mealId) ?? null);
    setSubs({});
  }, [planId, mealId, date]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  const refreshPlan = useCallback(async () => {
    const plans = await listPlans();
    setPlan(plans.find(item => item.id === planId) ?? null);
  }, [planId]);
  useCloudDataRefresh(refreshPlan);

  const meal: Meal | undefined = plan?.meals.find((m) => m.id === mealId);
  const baseOption = meal?.options.find(o => o.id === optionId);
  const optionalFoods = baseOption?.optionalFoods ?? [];
  const currentOption: MealOption | undefined = useMemo(() => {
    if (!baseOption) return undefined;
    const extras = baseOption.optionalFoods?.filter(food => includedExtras.includes(food.id)) ?? [];
    return extras.length ? { ...baseOption, foods: [...baseOption.foods, ...extras] } : baseOption;
  }, [baseOption, includedExtras]);

  const effectiveFoods = currentOption?.foods.map((f) => {
        return resolvePlanFood(f, subs[f.id], catalog);
      }) ?? [];

  const macros = (() => {
    if (!currentOption) return { kcal: 0, protein: 0, carbs: 0, fats: 0, fiber: 0, sodium: 0 };
    const patched: MealOption = { ...currentOption, foods: effectiveFoods };
    return optionMacros(patched);
  })();

  const handleChooseOption = async (oid: string) => {
    setOptionId(oid);
    setIncludedExtras([]);
    setSubs({});
    await setChosenOption(date, mealId as string, oid);
  };

  const handleAsPlanned = async () => {
    if (!optionId) return;
    await removeConsumptionForDayMeal(date, mealId as string);
    if (plan && meal && currentOption) await addConsumption(createPlanConsumption({
      plan,
      meal,
      option: currentOption,
      date,
      substitutions: subs,
      catalog,
    }));
    router.back();
  };

  const openModify = () => {
    setModNote(entry?.note ?? "");
    setModFreeMeal(Boolean(entry?.isFreeMeal));
    const nextQuantities: Record<string, string> = {};
    currentOption?.foods.forEach((food, index) => {
      nextQuantities[food.id] = String(entry?.consumedItems?.[index]?.quantity ?? effectiveFoods[index]?.quantity ?? food.quantity);
    });
    setQuantities(nextQuantities);
    setActualTime(entry?.actualAt ? new Date(entry.actualAt).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", hour12: false }) : new Date().toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", hour12: false }));
    setShowModify(true);
  };

  const handleSubmitModify = async () => {
    if (!optionId) return;
    await removeConsumptionForDayMeal(date, mealId as string);
    if (plan && meal && currentOption) await addConsumption(createPlanConsumption({
      plan,
      meal,
      option: currentOption,
      date,
      substitutions: subs,
      catalog,
      quantities: Object.fromEntries(Object.entries(quantities).map(([key, value]) => [key, Math.max(0, Number(value.replace(",", ".")) || 0)])),
      note: modNote,
      actualAt: new Date(`${date}T${/^\d{2}:\d{2}$/.test(actualTime) ? actualTime : "12:00"}:00`).toISOString(),
      isFreeMeal: modFreeMeal,
    }));
    setShowModify(false);
    router.back();
  };

  const handleSkipped = async () => {
    if (!plan || !meal || !currentOption) return;
    await removeConsumptionForDayMeal(date, meal.id);
    const snapshot = createPlanConsumption({ plan, meal, option: currentOption, date });
    await addConsumption({ ...snapshot, status: "skipped", consumedItems: [], foodNames: [] });
    router.back();
  };

  const handleClearLog = async () => {
    await removeConsumptionForDayMeal(date, mealId as string);
    await load();
  };

  if (!plan || !meal) {
    return (
      <View style={[styles.screen, { paddingTop: insets.top + spacing.xl }]}>
        <Text style={styles.emptyText}>Refeição não encontrada.</Text>
      </View>
    );
  }

  const hasProteinChoices = plan.id === "junior_jan_fev_2027_revisado_proteinas_v3" && meal.type === "almoco";
  const isProtein = (food: Food) =>
    /-(chicken|beef|fish|pork_raw|egg)$/.test(food.foodId ?? "") || /-(R03|R13)$/.test(food.recipeId ?? "");
  const renderIngredient = (food: Food) => <FoodRow key={food.id} food={food}
    currentSub={subs[food.id]} catalog={catalog}
    onChangeSub={value => setSubs(previous => ({ ...previous, [food.id]: value }))} />;

  return (
    <View style={{ flex: 1, backgroundColor: colors.surface }} testID="meal-detail-screen">
      {/* Sticky header */}
      <View style={[styles.header, { paddingTop: insets.top + spacing.md }]}>
        <View style={[styles.headerRow, styles.frame, { paddingHorizontal: gutter }]}>
          <Pressable onPress={() => router.back()} style={styles.backBtn} testID="back-btn">
            <MaterialDesignIcons name="chevron-left" size={26} color={colors.onSurface} />
          </Pressable>
          <View style={{ flex: 1 }}>
            <Text style={styles.eyebrow}>REFEIÇÃO</Text>
            <Text style={styles.title} numberOfLines={1}>{meal.name}</Text>
          </View>
        </View>
      </View>

      <ScrollView style={{ flex: 1, minHeight: 0 }} contentContainerStyle={[styles.frame, { paddingHorizontal: gutter, paddingTop: spacing.lg, paddingBottom: spacing.xl, gap: spacing.lg }]}>
        {!hasProteinChoices && meal.options.length > 1 && (
          <Pressable accessibilityRole="button" accessibilityState={{ expanded: optionsOpen }}
            onPress={() => setOptionsOpen(true)}
            style={[styles.optChip, { minHeight: 52, flexDirection: "row", alignItems: "center", gap: spacing.sm }]}>
            <View style={{ flex: 1 }}>
              <Text style={styles.optNotes}>Trocar opção · {meal.options.length} disponíveis</Text>
              <Text style={styles.optChipText}>{currentOption?.name ?? "Escolher refeição"}</Text>
            </View>
            <MaterialDesignIcons name="chevron-down" size={24} color={colors.onSurface} />
          </Pressable>
        )}

        {currentOption ? (
          <>
            <View style={[styles.overview, wide && styles.overviewWide]}>
            <View style={[styles.optHeader, wide && styles.overviewCopy]}>
              <Text style={styles.optName}>{currentOption.name}</Text>
              {currentOption.notes ? <Text style={styles.optNotes}>{currentOption.notes}</Text> : null}
            </View>

            <View style={wide && styles.overviewNutrition}><MacroSummary compact={wide}
              kcal={macros.kcal}
              protein={macros.protein}
              carbs={macros.carbs}
              fats={macros.fats}
              fiber={macros.fiber}
            /></View>
            </View>

            {!!optionalFoods.length && <View style={{ gap: spacing.sm }}>
              <Text style={styles.sectionTitle}>Complementos opcionais</Text>
              {optionalFoods.map(food => {
                const selected = includedExtras.includes(food.id);
                return <Pressable key={food.id} accessibilityRole="checkbox" accessibilityState={{ checked: selected }}
                  style={[styles.optChip, { minHeight: 48, justifyContent: "center" }, selected && styles.optChipSelected]}
                  onPress={() => setIncludedExtras(current => selected ? current.filter(id => id !== food.id) : [...current, food.id])}>
                  <Text style={[styles.optChipText, selected && styles.optChipTextSelected]}>{selected ? "✓ " : "+ "}{food.name} · {food.quantity} {food.unit}</Text>
                  <Text style={styles.optNotes}>+{food.kcal?.toLocaleString("pt-BR")} kcal ao selecionar</Text>
                </Pressable>;
              })}
            </View>}
            <Text style={styles.sectionTitle}>Ingredientes</Text>
            <View style={{ gap: spacing.sm }}>
              {hasProteinChoices && <>
                <Text style={styles.sectionTitle}>Proteína</Text>
                {currentOption.foods.filter(isProtein).map(renderIngredient)}
                <Pressable accessibilityRole="button" accessibilityState={{ expanded: proteinOpen }}
                  style={[styles.optChip, { minHeight: 48, justifyContent: "center" }]}
                  onPress={() => setProteinOpen(value => !value)}>
                  <Text style={styles.optChipText}>{proteinOpen ? "Ocultar alternativas" : "Ver alternativas de proteína"}</Text>
                </Pressable>
                {proteinOpen && <>
                  <Text style={styles.optNotes}>A escolha também aplica as porções de acompanhamento do plano.</Text>
                  {meal.options.filter(option => !option.id.endsWith("-A4")).map(option => {
                    const selected = option.id === optionId;
                    const proteins = option.foods.filter(isProtein).map(food => food.name).join(" + ");
                    return <Pressable key={option.id} accessibilityRole="button" accessibilityState={{ selected }}
                      style={[styles.optChip, { minHeight: 48, justifyContent: "center" }, selected && styles.optChipSelected]}
                      onPress={() => { void handleChooseOption(option.id); setProteinOpen(false); }}>
                      <Text style={[styles.optChipText, selected && styles.optChipTextSelected]}>{selected ? "✓ " : ""}{proteins || option.name}</Text>
                      {!!proteins && <Text style={styles.optNotes}>{option.name}</Text>}
                    </Pressable>;
                  })}
                </>}
                <Text style={styles.sectionTitle}>Acompanhamentos</Text>
                {meal.options.filter(option => option.id.endsWith("-A4")).map(option =>
                  <Pressable key={option.id} accessibilityRole="button" accessibilityState={{ selected: option.id === optionId }}
                    style={[styles.optChip, { minHeight: 48, justifyContent: "center" }]}
                    onPress={() => void handleChooseOption(option.id)}>
                    <Text style={styles.optChipText}>{option.id === optionId ? "✓ " : ""}{option.name}</Text>
                  </Pressable>)}
              </>}
              {currentOption.foods.filter(food => !hasProteinChoices || !isProtein(food)).map(renderIngredient)}
            </View>

            {entry ? (
              <View
                style={[
                  styles.statusBox,
                  { borderColor: entry.status === "as_planned" ? colors.brandPrimary : entry.status === "skipped" ? colors.borderStrong : colors.warning },
                ]}
              >
                <MaterialDesignIcons
                  name={entry.status === "as_planned" ? "check-circle" : entry.status === "skipped" ? "minus-circle" : "pencil-circle"}
                  size={22}
                  color={entry.status === "as_planned" ? colors.brandPrimary : entry.status === "skipped" ? colors.onSurfaceTertiary : colors.warning}
                />
                <View style={{ flex: 1 }}>
                  <Text style={styles.statusTitle}>
                    {entry.status === "as_planned" ? "Consumido conforme o plano" : entry.status === "skipped" ? "Refeição não realizada" : "Consumo com alteração"}
                  </Text>
                  {entry.note ? <Text style={styles.statusNote}>{entry.note}</Text> : null}
                  {entry.status === "modified" ? (
                    <Text style={styles.statusNote}>
                      {entry.manualKcal} kcal · P {entry.manualProtein}g · C {entry.manualCarbs}g · G {entry.manualFats}g
                    </Text>
                  ) : null}
                </View>
                <Pressable onPress={handleClearLog} testID="clear-log-btn">
                  <MaterialDesignIcons name="close" size={20} color={colors.onSurfaceTertiary} />
                </Pressable>
              </View>
            ) : null}
          </>
        ) : (
          <Text style={styles.emptyText}>Nenhuma opção. Edite o plano para adicionar.</Text>
        )}
      </ScrollView>

      {/* Sticky bottom CTA */}
      {currentOption ? (
        <View
          style={[
            styles.bottomBar,
            { paddingBottom: Math.max(insets.bottom, spacing.md) + spacing.sm },
          ]}
        >
          <View style={[styles.frame, styles.actionLayout, { paddingHorizontal: gutter }, !compact && styles.actionLayoutWide]}>
          <Pressable style={[styles.ctaSecondary, compact && styles.ctaStacked]} onPress={openModify} testID="cta-modify-btn">
            <MaterialDesignIcons name="pencil" size={18} color={colors.onSurface} />
            <Text style={styles.ctaSecondaryText}>Registrar alteração</Text>
          </Pressable>
          <Pressable style={[styles.ctaPrimary, compact && styles.ctaStacked]} onPress={handleAsPlanned} testID="cta-as-planned-btn">
            <MaterialDesignIcons name="check" size={18} color={colors.onBrandPrimary} />
            <Text style={styles.ctaPrimaryText}>Comi conforme o plano</Text>
          </Pressable>
          <Pressable style={styles.skipButton} onPress={handleSkipped} testID="cta-skipped-btn">
            <Text style={styles.skipButtonText}>Não realizei esta refeição</Text>
          </Pressable>
          </View>
        </View>
      ) : null}

      {/* Modify modal */}
      <Modal visible={optionsOpen} transparent animationType="fade" onRequestClose={() => setOptionsOpen(false)}>
        <View style={{ flex: 1, padding: spacing.lg, justifyContent: "center", backgroundColor: colors.overlay }}>
          <View style={{ height: "82%", width: "100%", maxWidth: 560, alignSelf: "center", padding: spacing.lg, borderRadius: 20, backgroundColor: colors.surface }}>
            <Pressable accessibilityRole="button" accessibilityLabel="Fechar opções" onPress={() => setOptionsOpen(false)}
              style={{ alignSelf: "flex-end", minHeight: 44, paddingHorizontal: spacing.md, justifyContent: "center" }}>
              <MaterialDesignIcons name="close" size={24} color={colors.onSurface} />
            </Pressable>
            <ScrollView style={{ flex: 1, minHeight: 0 }} contentContainerStyle={{ paddingBottom: spacing.md }} keyboardShouldPersistTaps="handled">
        {!hasProteinChoices && meal.options.length > 1 ? (
          <View style={{ gap: spacing.sm }}>
            <Text style={styles.sectionTitle}>Opções completas da refeição</Text>
            <Text style={styles.optNotes}>
              Escolha uma opção para ver os ingredientes e as porções correspondentes.
            </Text>
            {[...meal.options].sort((a, b) => {
              if (meal.type !== "lanche" || !plan.id.endsWith("_proteinas_v3")) return 0;
              const priority = (id: string) => id.endsWith("-L3") ? 0 : id.endsWith("-L4") ? 1 : 2;
              return priority(a.id) - priority(b.id);
            }).map((option, index) => {
              const selected = option.id === optionId;
              return (
                <Pressable
                  key={option.id}
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                  style={[styles.optChip, { minHeight: 48, justifyContent: "center" }, selected && styles.optChipSelected]}
                  onPress={() => { void handleChooseOption(option.id); setOptionsOpen(false); }}
                  testID={`option-chip-${index}`}
                >
                  <Text style={[styles.optChipText, selected && styles.optChipTextSelected]}>
                    {selected ? "✓ " : ""}{option.name || "Opção " + (index + 1)}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        ) : null}

            </ScrollView>
          </View>
        </View>
      </Modal>
      <Modal visible={showModify} transparent animationType="fade" onRequestClose={() => setShowModify(false)}>
        <KeyboardAvoidingView
          behavior={Platform.OS === "ios" ? "padding" : "height"}
          style={styles.modalWrap}
        >
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Registrar alteração</Text>
            <Text style={styles.modalDesc}>Isso não altera o plano original.</Text>
            <TextInput
              style={styles.input}
              placeholder="Observação (o que comeu diferente?)"
              placeholderTextColor={colors.muted}
              value={modNote}
              onChangeText={setModNote}
              testID="mod-note-input"
              multiline
            />
            <Text style={styles.modalSectionLabel}>QUANTIDADE REALMENTE CONSUMIDA</Text>
            <ScrollView style={{ maxHeight: 210 }} contentContainerStyle={{ gap: spacing.sm }}>
              {currentOption?.foods.map((food) => {
                const selected = subs[food.id] && subs[food.id] !== "original" ? food.substitutions.find((sub) => sub.id === subs[food.id]) : null;
                return <View key={food.id} style={styles.quantityRow}><View style={{ flex: 1 }}><Text style={styles.quantityName}>{selected?.name ?? food.name}</Text><Text style={styles.quantityHint}>Planejado: {selected?.quantity ?? food.quantity} {selected?.unit ?? food.unit}</Text></View><TextInput value={quantities[food.id] ?? ""} onChangeText={(value) => setQuantities((current) => ({ ...current, [food.id]: value }))} keyboardType="decimal-pad" style={styles.quantityInput} /><Text style={styles.quantityUnit}>{selected?.unit ?? food.unit}</Text></View>;
              })}
            </ScrollView>
            <Text style={styles.modalSectionLabel}>HORÁRIO REAL</Text>
            <TextInput style={styles.input} value={actualTime} onChangeText={setActualTime} placeholder="HH:MM" placeholderTextColor={colors.muted} />
            <Pressable style={[styles.freeMealToggle, modFreeMeal && styles.freeMealToggleActive]} onPress={() => setModFreeMeal((value) => !value)} testID="mod-free-meal-toggle">
              <MaterialDesignIcons name={modFreeMeal ? "checkbox-marked-circle" : "checkbox-blank-circle-outline"} size={20} color={modFreeMeal ? colors.brandPrimary : colors.onSurfaceTertiary} />
              <View style={{ flex: 1 }}>
                <Text style={styles.freeMealTitle}>Refeição livre</Text>
                <Text style={styles.freeMealDescription}>Sem culpa — marcar ajuda o histórico a contar a história real.</Text>
              </View>
            </Pressable>
            <Pressable style={styles.extraLink} onPress={() => { setShowModify(false); router.push(`/fora-do-plano?date=${date}`); }}><MaterialDesignIcons name="plus-circle-outline" size={18} color={colors.brandSecondary} /><Text style={styles.extraLinkText}>Adicionar alimento extra como registro separado</Text></Pressable>
            <View style={styles.modalActions}>
              <Pressable style={styles.modalBtnSecondary} onPress={() => setShowModify(false)}>
                <Text style={styles.modalBtnSecondaryText}>Cancelar</Text>
              </Pressable>
              <Pressable style={styles.modalBtnPrimary} onPress={handleSubmitModify} testID="mod-save-btn">
                <Text style={styles.modalBtnPrimaryText}>Salvar</Text>
              </Pressable>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
}

function FoodRow({
  food,
  currentSub,
  catalog,
  onChangeSub,
}: {
  food: Food;
  currentSub?: string;
  catalog: FoodCatalogItem[];
  onChangeSub: (v: string) => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const hasSubs = food.substitutions.length > 0;
  const activeSub = currentSub && currentSub !== "original"
    ? food.substitutions.find((s) => s.id === currentSub)
    : null;

  const display = resolvePlanFood(food, currentSub, catalog);

  return (
    <View style={styles.foodCard} testID={`food-row-${food.id}`}>
      <View style={styles.foodMain}>
        <View style={{ flex: 1 }}>
          <Text style={styles.foodName}>
            {display.name}
            {activeSub ? <Text style={styles.subBadge}>  · SUBSTITUÍDO</Text> : null}
          </Text>
          <Text style={styles.foodQty}>
            {formatQuantity(display.quantity, display.unit)}
          </Text>
          {food.notes ? <Text style={styles.foodNotes}>{food.notes}</Text> : null}
        </View>
        <View style={styles.foodMacros}>
          <Text style={styles.foodKcal}>{display.kcal !== null ? Math.round(display.kcal) : "—"}</Text>
          <Text style={styles.foodKcalLabel}>kcal</Text>
        </View>
      </View>
      <View style={styles.foodMacroLine}>
        <MacroDot label="P" value={display.protein} color={colors.protein} />
        <MacroDot label="C" value={display.carbs} color={colors.carbs} />
        <MacroDot label="G" value={display.fats} color={colors.fats} />
      </View>
      {hasSubs ? (
        <>
          <Pressable
            style={styles.subToggle}
            onPress={() => setExpanded((v) => !v)}
            testID={`toggle-subs-${food.id}`}
          >
            <MaterialDesignIcons
              name="swap-horizontal"
              size={16}
              color={colors.brandSecondary}
            />
            <Text style={styles.subToggleText}>
              {expanded ? "Ocultar substituições" : `Substituir (${food.substitutions.length})`}
            </Text>
            {activeSub ? (
              <Pressable
                onPress={() => onChangeSub("original")}
                style={styles.restoreBtn}
                testID={`restore-${food.id}`}
              >
                <Text style={styles.restoreText}>Restaurar</Text>
              </Pressable>
            ) : null}
          </Pressable>
          {expanded ? (
            <View style={styles.subList}>
              {food.substitutions.map((sub) => {
                const sel = currentSub === sub.id;
                return (
                  <Pressable
                    key={sub.id}
                    style={[styles.subRow, sel && styles.subRowSelected]}
                    onPress={() => onChangeSub(sel ? "original" : sub.id)}
                    testID={`sub-${food.id}-${sub.id}`}
                  >
                    <MaterialDesignIcons
                      name={sel ? "radiobox-marked" : "radiobox-blank"}
                      size={18}
                      color={sel ? colors.brandPrimary : colors.onSurfaceTertiary}
                    />
                    <Text style={styles.subText}>
                      {sub.name} — {formatQuantity(sub.quantity, sub.unit)}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          ) : null}
        </>
      ) : null}
    </View>
  );
}

function MacroDot({ label, value, color }: { label: string; value: number | null; color: string }) {
  return (
    <View style={styles.macroDotWrap}>
      <View style={[styles.macroDot, { backgroundColor: color }]} />
      <Text style={styles.macroDotText}>
        {label} {value !== null ? Math.round(value) : "—"}g
      </Text>
    </View>
  );
}

function formatQuantity(q: number, unit: string) {
  if (unit === "un") return q === 1 ? "1 unidade" : `${q} unidades`;
  return `${q} ${unit}`;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.surface },
  header: {
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    paddingBottom: spacing.md,
    paddingHorizontal: spacing.lg,
  },
  frame: { width: "100%", maxWidth: 1040, alignSelf: "center" },
  overview: { gap: spacing.md },
  overviewWide: { flexDirection: "row", alignItems: "flex-start", gap: spacing.xl },
  overviewCopy: { flex: 1, minWidth: 0 },
  overviewNutrition: { width: 340 },
  headerRow: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceSecondary,
    alignItems: "center",
    justifyContent: "center",
  },
  eyebrow: { color: colors.brandPrimary, fontSize: 11, fontWeight: "800", letterSpacing: 1.5 },
  title: { color: colors.onSurface, fontSize: 20, fontWeight: "800" },
  sectionTitle: {
    color: colors.onSurfaceTertiary,
    fontSize: 12,
    fontWeight: "700",
    letterSpacing: 1,
    marginBottom: spacing.sm,
    textTransform: "uppercase",
  },
  optChip: {
    height: 36,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.pill,
    backgroundColor: colors.surfaceSecondary,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  optChipSelected: { backgroundColor: colors.brandPrimary, borderColor: colors.brandPrimary },
  optChipText: { color: colors.onSurfaceSecondary, fontWeight: "600" },
  optChipTextSelected: { color: colors.onBrandPrimary, fontWeight: "800" },
  optHeader: { gap: spacing.xs },
  optName: { color: colors.onSurface, fontSize: 18, fontWeight: "700" },
  optNotes: { color: colors.onSurfaceTertiary, fontSize: 13 },
  foodCard: {
    backgroundColor: colors.surfaceSecondary,
    borderRadius: radius.md,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
    gap: spacing.sm,
  },
  foodMain: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  foodName: { color: colors.onSurface, fontSize: 15, fontWeight: "700" },
  subBadge: { color: colors.brandTertiary, fontSize: 10, fontWeight: "800" },
  foodQty: { color: colors.onSurfaceSecondary, fontSize: 13, marginTop: 2 },
  foodNotes: { color: colors.onSurfaceTertiary, fontSize: 11, marginTop: 4, fontStyle: "italic" },
  foodMacros: { alignItems: "flex-end" },
  foodKcal: { color: colors.onSurface, fontSize: 18, fontWeight: "800" },
  foodKcalLabel: { color: colors.onSurfaceTertiary, fontSize: 10 },
  foodMacroLine: { flexDirection: "row", gap: spacing.md, flexWrap: "wrap" },
  macroDotWrap: { flexDirection: "row", alignItems: "center", gap: 4 },
  macroDot: { width: 6, height: 6, borderRadius: 999 },
  macroDotText: { color: colors.onSurfaceTertiary, fontSize: 12, fontWeight: "600" },
  subToggle: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
    marginTop: spacing.xs,
  },
  subToggleText: { color: colors.brandSecondary, fontSize: 13, fontWeight: "700", flex: 1 },
  restoreBtn: {
    backgroundColor: colors.surfaceTertiary,
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
    borderRadius: radius.sm,
  },
  restoreText: { color: colors.onSurface, fontSize: 11, fontWeight: "700" },
  subList: {
    marginTop: spacing.xs,
    backgroundColor: colors.surfaceTertiary,
    borderRadius: radius.sm,
    padding: spacing.sm,
    gap: spacing.xs,
  },
  subRow: { flexDirection: "row", alignItems: "center", gap: spacing.sm, paddingVertical: 6 },
  subRowSelected: {},
  subText: { color: colors.onSurfaceSecondary, fontSize: 13, flex: 1 },
  statusBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    borderWidth: 1,
    padding: spacing.md,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceSecondary,
  },
  statusTitle: { color: colors.onSurface, fontWeight: "700" },
  statusNote: { color: colors.onSurfaceTertiary, fontSize: 12, marginTop: 2 },
  bottomBar: {
    flexShrink: 0, paddingTop: spacing.sm, backgroundColor: colors.surfaceSecondary,
    borderTopWidth: 1, borderTopColor: colors.border,
  },
  actionLayout: { flexDirection: "column", gap: spacing.sm },
  actionLayoutWide: { flexDirection: "row", flexWrap: "wrap", justifyContent: "flex-end" },
  ctaStacked: { width: "100%" },
  ctaSecondary: {
    minHeight: 44, paddingHorizontal: spacing.md,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.xs,
    backgroundColor: colors.surfaceTertiary,
    paddingVertical: spacing.md,
    borderRadius: radius.pill,
  },
  ctaSecondaryText: { color: colors.onSurface, fontWeight: "700", fontSize: 13 },
  ctaPrimary: {
    minHeight: 44, paddingHorizontal: spacing.md,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.xs,
    backgroundColor: colors.brandPrimary,
    paddingVertical: spacing.md,
    borderRadius: radius.pill,
  },
  ctaPrimaryText: { color: colors.onBrandPrimary, fontWeight: "800", fontSize: 13 },
  skipButton: { alignItems: "center", justifyContent: "center", minHeight: 44, paddingHorizontal: spacing.md },
  skipButtonText: { color: colors.onSurfaceTertiary, fontSize: 11, fontWeight: "600" },
  emptyText: { color: colors.onSurfaceTertiary, textAlign: "center", marginTop: spacing.xl },
  modalWrap: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.6)",
    alignItems: "center",
    justifyContent: "center",
    padding: spacing.lg,
  },
  modalCard: {
    width: "100%",
    maxWidth: 420,
    backgroundColor: colors.surfaceSecondary,
    padding: spacing.lg,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    gap: spacing.md,
    maxHeight: "92%",
  },
  modalTitle: { color: colors.onSurface, fontSize: 18, fontWeight: "800" },
  modalDesc: { color: colors.onSurfaceTertiary, fontSize: 13 },
  input: {
    backgroundColor: colors.surfaceTertiary,
    color: colors.onSurface,
    padding: spacing.md,
    borderRadius: radius.md,
    fontSize: 14,
    minHeight: 60,
  },
  modalSectionLabel: { color: colors.brandPrimary, fontSize: 10, fontWeight: "800", letterSpacing: 1.1 },
  quantityRow: { flexDirection: "row", alignItems: "center", gap: spacing.sm, backgroundColor: colors.surfaceTertiary, borderRadius: radius.md, padding: spacing.sm },
  quantityName: { color: colors.onSurface, fontSize: 12, fontWeight: "700" },
  quantityHint: { color: colors.onSurfaceTertiary, fontSize: 9, marginTop: 2 },
  quantityInput: { width: 64, color: colors.onSurface, backgroundColor: colors.surface, borderRadius: radius.sm, padding: spacing.sm, textAlign: "right" },
  quantityUnit: { color: colors.onSurfaceTertiary, fontSize: 10, minWidth: 24 },
  extraLink: { flexDirection: "row", alignItems: "center", gap: spacing.sm, padding: spacing.sm },
  extraLinkText: { color: colors.brandSecondary, fontSize: 11, fontWeight: "700" },
  freeMealToggle: { flexDirection: "row", alignItems: "center", gap: spacing.sm, padding: spacing.md, backgroundColor: colors.surfaceTertiary, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border },
  freeMealToggleActive: { borderColor: withAlpha(colors.brandPrimary, "88"), backgroundColor: withAlpha(colors.brandPrimary, "12") },
  freeMealTitle: { color: colors.onSurface, fontSize: 13, fontWeight: "800" },
  freeMealDescription: { color: colors.onSurfaceTertiary, fontSize: 10, lineHeight: 14, marginTop: 2 },
  modalActions: { flexDirection: "row", justifyContent: "flex-end", gap: spacing.sm },
  modalBtnSecondary: {
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderRadius: radius.pill,
    backgroundColor: colors.surfaceTertiary,
  },
  modalBtnSecondaryText: { color: colors.onSurface, fontWeight: "600" },
  modalBtnPrimary: {
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderRadius: radius.pill,
    backgroundColor: colors.brandPrimary,
  },
  modalBtnPrimaryText: { color: colors.onBrandPrimary, fontWeight: "800" },
});
