import HomeWidgets from "../../src/components/HomeWidgets";
import MaterialDesignIcons from "@react-native-vector-icons/material-design-icons";
import { useFocusEffect, useRouter } from "expo-router";
import React, { useCallback, useRef, useState } from "react";
import { Image, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import AchievementUnlockModal from "../../src/components/AchievementUnlockModal";
import GamificationSummaryCard from "../../src/components/GamificationSummaryCard";
import MacroSummary from "../../src/components/MacroSummary";
import { iconForMeal } from "../../src/components/MealCard";
import TrainingSummaryCard from "../../src/components/TrainingSummaryCard";
import WaterCard from "../../src/components/WaterCard";
import { AreaDashboardHeader } from "../../src/components/AreaDashboard";
import { getCloudStatus, subscribeCloudStatus, syncCloudNow } from "../../src/cloud/cloudSync";
import { useCloudDataRefresh } from "../../src/cloud/useCloudDataRefresh";
import { dismissAchievement, evaluateGamification, getPendingAchievement } from "../../src/gamification/engine";
import type { AchievementDefinition, GamificationSummary } from "../../src/gamification/types";
import type { HydrationSummary } from "../../src/hydration/types";
import { createPlanConsumption, dayConsumedNutrients } from "../../src/nutrition/records";
import { mealAppliesOnDate, mealTimeForWeekday, resolveMealScheduleFocus, scheduledMealsForDate } from "../../src/nutrition/mealSchedule";
import { visibleTimeline, inferredMealFocusTime, prioritizeCurrentTimelineItem, resolveCurrentTimelineId } from "../../src/home/timeline";
import { addHydrationRecord, getHydrationSummary } from "../../src/store/hydrationStore";
import { listFoodCatalog } from "../../src/store/nutritionStore";
import { addConsumption, dayMacrosDefault, getActivePlan, getChosenOption, listConsumption, removeConsumptionForDayMeal } from "../../src/store/planStore";
import { getTrainingState, prepareTrainingRange } from "../../src/store/trainingStore";
import { addDays, dayEntries, materializePlans } from "../../src/training/calculations";
import { ACTIVITY_COLORS, ACTIVITY_ICONS, ACTIVITY_LABELS } from "../../src/training/catalog";
import type { TrainingDayEntry, TrainingState } from "../../src/training/types";
import { areaColors, breakpoints, colors, flatColors, layout, radius, spacing, withAlpha } from "../../src/theme";
import type { ConsumptionEntry, Plan } from "../../src/types/plan";
import { todayISO } from "../../src/utils/date";
import { FLOATING_TAB_HEIGHT, FLOATING_TAB_MARGIN } from "./_layout";
import { useResponsiveLayout } from "../../src/responsive";
import { listVisibleEvents } from "../../src/admin/service";
import type { AppEvent } from "../../src/admin/types";
import { useAppTheme } from "../../src/components/ThemeProvider";

type SectionKey = "diet" | "water" | "training" | "game";
type DataLoadState = "idle" | "loading" | "success" | "error";

type TimelineItem = {
  id: string;
  kind: "meal" | "training" | "exercise";
  title: string;
  subtitle: string;
  time: string;
  sortTime: string;
  focusTime?: string;
  scheduledTime?: string;
  inProgress?: boolean;
  minutes?: number;
  icon: string;
  accent: string;
  completed: boolean;
  active?: boolean;
  onPress: () => void;
  onToggle?: () => void;
};

const EMPTY_ERRORS: Record<SectionKey, string | null> = { diet: null, water: null, training: null, game: null };

export default function HomeScreen() {
  const insets = useSafeAreaInsets();
  const { width, isDesktop: desktop } = useResponsiveLayout();
  const stackHero = width < 340;
  const router = useRouter();
  const selectedDate = todayISO();
  const [pickedDate, pickDate] = useState<string | null>(null);
  const agendaDate = pickedDate ?? selectedDate;
  const [agenda, setAgenda] = useState<{ date: string; training: TrainingState; options: Record<string, string> } | null>(null);
  const [agendaError, setAgendaError] = useState("");
  const [plan, setPlan] = useState<Plan | null>(null);
  const [consumption, setConsumption] = useState<ConsumptionEntry[]>([]);
  const [chosen, setChosen] = useState<Record<string, string>>({});
  const [gamification, setGamification] = useState<GamificationSummary | null>(null);
  const [water, setWater] = useState<HydrationSummary | null>(null);
  const [savedTraining, setSavedTraining] = useState<TrainingState | null>(null);
  const [trainingEntries, setTrainingEntries] = useState<TrainingDayEntry[]>([]);
  const [pendingAchievement, setPendingAchievement] = useState<AchievementDefinition | null>(null);
  const [loadState, setLoadState] = useState<DataLoadState>("idle");
  const [widget, setWidget] = useState<SectionKey | null>(null);
  const [sectionErrors, setSectionErrors] = useState(EMPTY_ERRORS);
  const [cloudReady, setCloudReady] = useState(getCloudStatus().readyForData);
  const [refreshing, setRefreshing] = useState(false);
  const [savingWater, setSavingWater] = useState(false);
  const [events, setEvents] = useState<AppEvent[]>([]);
  const [expandedDate, expandDate] = useState<string | null>(null);
  const [clockNow, setClockNow] = useState(() => new Date());
  const loadId = useRef(0);
  const waterLock = useRef(false);
  const { appConfig } = useAppTheme();

  React.useEffect(() => subscribeCloudStatus((status) => setCloudReady(status.readyForData)), []);
  useFocusEffect(useCallback(() => {
    let timer: ReturnType<typeof setTimeout>;
    const tick = () => {
      const now = new Date();
      setClockNow(now);
      timer = setTimeout(tick, 60_000 - now.getTime() % 60_000);
    };
    tick();
    return () => clearTimeout(timer);
  }, []));

  const load = useCallback(async () => {
    if (!getCloudStatus().readyForData) return;
    const request = ++loadId.current;
    setLoadState((current) => current === "success" ? current : "loading");
    const selectedAt = localDate(selectedDate);
    const nextErrors = { ...EMPTY_ERRORS };

    const [dietResult, waterResult, trainingResult, gameResult, eventsResult] = await Promise.allSettled([
      Promise.all([getActivePlan(), listConsumption()]),
      getHydrationSummary(selectedAt),
      (async () => {
        await prepareTrainingRange(selectedDate, selectedDate);
        return getTrainingState();
      })(),
      Promise.all([evaluateGamification(), selectedDate === todayISO() ? getPendingAchievement() : Promise.resolve(null)]),
      listVisibleEvents(),
    ]);
    if (request !== loadId.current) return;

    let fulfilled = 0;
    if (dietResult.status === "fulfilled") {
      fulfilled += 1;
      const [currentPlan, entries] = dietResult.value;
      setPlan(currentPlan); setConsumption(entries);
      const map: Record<string, string> = {};
      if (currentPlan) {
        const selected = await Promise.all(currentPlan.meals.map((meal) => getChosenOption(selectedDate, meal.id)));
        if (request !== loadId.current) return;
        currentPlan.meals.forEach((meal, index) => { if (selected[index]) map[meal.id] = selected[index]!; });
      }
      setChosen(map);
    } else nextErrors.diet = "Não foi possível carregar a alimentação.";

    if (waterResult.status === "fulfilled") { fulfilled += 1; setWater(waterResult.value); }
    else nextErrors.water = "A hidratação não respondeu agora.";

    if (trainingResult.status === "fulfilled") {
      fulfilled += 1;
      setSavedTraining(trainingResult.value);
      setTrainingEntries(dayEntries(trainingResult.value, selectedDate));
    } else nextErrors.training = "Não foi possível carregar os treinos.";

    if (gameResult.status === "fulfilled") {
      fulfilled += 1; setGamification(gameResult.value[0]); setPendingAchievement(gameResult.value[1]);
    } else nextErrors.game = "As conquistas estão temporariamente indisponíveis.";

    setEvents(eventsResult.status === "fulfilled" ? eventsResult.value : []);

    setSectionErrors(nextErrors);
    setLoadState(fulfilled ? "success" : "error");
  }, [selectedDate]);

  useFocusEffect(useCallback(() => { if (cloudReady) void load(); }, [cloudReady, load]));
  useCloudDataRefresh(load);

  const onRefresh = async () => { setRefreshing(true); try { await syncCloudNow().catch(() => undefined); await load(); } finally { setRefreshing(false); } };

  React.useEffect(() => {
    let canceled = false;
    setAgendaError("");
    setAgenda(null);
    if (!cloudReady || agendaDate === selectedDate) return;
    const readAgenda = async () => {
      const options = await Promise.all((plan?.meals ?? []).map(async meal =>
        [meal.id, await getChosenOption(agendaDate, meal.id)] as const));
      if (canceled) return;
      const stored = savedTraining ?? await getTrainingState();
      const training = materializePlans(stored, agendaDate, agendaDate);
      if (!canceled) setAgenda({ date: agendaDate, training, options: Object.fromEntries(options.map(([key, value]) => [key, value ?? ""])) });
    };
    void readAgenda().catch(() => { if (!canceled) setAgendaError(agendaDate); });
    return () => { canceled = true; };
  }, [agendaDate, selectedDate, plan, savedTraining, cloudReady]);

  const toggleQuickDone = async (mealId: string, optionId?: string) => {
    const already = consumption.find((entry) => entry.date === selectedDate && entry.mealId === mealId);
    if (already) await removeConsumptionForDayMeal(selectedDate, mealId);
    else {
      const meal = plan?.meals.find((candidate) => candidate.id === mealId);
      const option = meal?.options.find((candidate) => candidate.id === optionId) ?? meal?.options[0];
      if (plan && meal && option) {
        const current = new Date();
        const clock = `${String(current.getHours()).padStart(2, "0")}:${String(current.getMinutes()).padStart(2, "0")}`;
        await addConsumption(createPlanConsumption({ plan, meal, option, date: selectedDate, actualAt: new Date(`${selectedDate}T${clock}:00`).toISOString(), catalog: await listFoodCatalog() }));
      }
    }
    await load();
  };

  const handleWater = async () => {
    if (waterLock.current) return;
    waterLock.current = true; setSavingWater(true);
    try {
      const occurredAt = selectedDate === todayISO() ? new Date().toISOString() : localDate(selectedDate).toISOString();
      await addHydrationRecord({ amountMl: 250, source: "quick", occurredAt, idempotencyKey: `home-250:${selectedDate}:${Date.now()}` });
      await load();
    } finally { waterLock.current = false; setSavingWater(false); }
  };

  const handleDismissAchievement = async () => {
    if (!pendingAchievement) return;
    await dismissAchievement(pendingAchievement.id); setPendingAchievement(await getPendingAchievement());
  };

  const selected = localDate(selectedDate);
  const today = selectedDate === todayISO();
  const mealsForDay = (selected: Date) => plan?.meals.filter((meal) => mealAppliesOnDate(meal, [selected.getFullYear(), String(selected.getMonth()+1).padStart(2,"0"), String(selected.getDate()).padStart(2,"0")].join("-"))).sort((a, b) => (a.order ?? 0) - (b.order ?? 0)) ?? [];
  const dayMeals = mealsForDay(selected);
  const totals = plan ? dayMacrosDefault({ ...plan, meals: dayMeals }) : null;
  const consumedTotals = dayConsumedNutrients(consumption, selectedDate);
  const doneToday = new Set(consumption.filter((entry) => entry.date === selectedDate && entry.status !== "off_plan").map((entry) => entry.mealId));
  const doneCount = dayMeals.filter((meal) => doneToday.has(meal.id)).length;
  const scheduledMeals = plan ? scheduledMealsForDate(plan, consumption, selectedDate, today ? new Date() : new Date(`${selectedDate}T00:00:00`), chosen) : [];
  const nextMeal = resolveMealScheduleFocus(scheduledMeals);
  const firstName = cloudName(getCloudStatus().email);
  const loading = loadState === "idle" || loadState === "loading" || !cloudReady;
  const completedTraining = trainingEntries.filter((entry) => entry.status === "completed").length;
  const totalActivities = dayMeals.length + trainingEntries.length;
  const completedActivities = doneCount + completedTraining;
  const dailyProgress = totalActivities ? Math.round((completedActivities / totalActivities) * 100) : 0;
  const focusTraining = trainingEntries.find((entry) => entry.status === "in_progress") ?? trainingEntries.find((entry) => entry.status !== "completed") ?? trainingEntries[0];
  const openTraining = (entry: TrainingDayEntry) => {
    if (entry.execution?.id && entry.status === "in_progress") router.push(`/treino/${entry.execution.id}` as never);
    else router.push(`/treino-planejado/${entry.planned.id}` as never);
  };
  const openAgendaTraining = async (entry: TrainingDayEntry) => {
    const { planned } = entry;
    if (!planned.idempotencyKey || savedTraining?.plannedSessions.some(session => session.id === planned.id)) {
      openTraining(entry);
      return;
    }
    try {
      const state = await prepareTrainingRange(planned.date, planned.date);
      const saved = dayEntries(state, planned.date).find(item => item.planned.idempotencyKey === planned.idempotencyKey);
      if (saved) openTraining(saved);
      else setAgendaError(planned.date);
    } catch { setAgendaError(planned.date); }
  };
  function buildTimeline(selectedDate: string, chosen: Record<string, string>, trainingEntries: TrainingDayEntry[]): TimelineItem[] {
    const selected = localDate(selectedDate);
    const dayMeals = mealsForDay(selected);
    return [
      ...dayMeals.map((meal) => {
        const option = meal.options.find((candidate) => candidate.id === chosen[meal.id]) ?? meal.options[0];
        const plannedTime = mealTimeForWeekday(meal, selected.getDay());
        const focusTime = plannedTime ?? inferredMealFocusTime(meal.type);
        const entry = consumption.find((candidate) => candidate.date === selectedDate && candidate.mealId === meal.id);
        return {
          id: `meal-${meal.id}`,
          kind: "meal" as const,
          title: meal.name,
          subtitle: option?.name ?? "Escolha uma opção",
          time: plannedTime || "Livre",
          sortTime: focusTime || "99:99",
          focusTime,
          scheduledTime: plannedTime || undefined,
          icon: iconForMeal(meal.type),
          accent: mealColor(meal.type),
          completed: Boolean(entry && entry.status !== "skipped"),
          onPress: () => plan && router.push(`/meal/${plan.id}/${meal.id}?date=${selectedDate}`),
          onToggle: selectedDate === todayISO() ? () => void toggleQuickDone(meal.id, option?.id) : undefined,
        };
      }),
      ...trainingEntries.flatMap((entry) => {
        const baseTime = entry.planned.scheduledTime || "99:98";
        const sessionItem: TimelineItem = {
          id: `training-${entry.planned.id}`,
          kind: "training",
          minutes: entry.planned.estimatedDurationMinutes,
          title: entry.planned.name,
          subtitle: `${ACTIVITY_LABELS[entry.planned.activityType]}${entry.planned.estimatedDurationMinutes ? ` · ${entry.planned.estimatedDurationMinutes} min` : ""}`,
          time: entry.planned.scheduledTime || "Livre",
          sortTime: `${baseTime}:000`,
          focusTime: entry.planned.scheduledTime,
          scheduledTime: entry.planned.scheduledTime,
          inProgress: entry.status === "in_progress",
          icon: ACTIVITY_ICONS[entry.planned.activityType],
          accent: ACTIVITY_COLORS[entry.planned.activityType],
          completed: entry.status === "completed",
          active: entry.status === "in_progress",
          onPress: () => selectedDate === todayISO() ? openTraining(entry) : void openAgendaTraining(entry),
        };
        const exercises: TimelineItem[] = (entry.planned.prescriptionSnapshot.strength?.exercises ?? [])
          .slice()
          .sort((a, b) => a.order - b.order)
          .map((exercise, index) => {
            const results = entry.execution?.result.strengthSets.filter((set) => set.exercisePlanId === exercise.id) ?? [];
            const completed = results.length > 0 && results.every((set) => set.status !== "pending");
            return {
              id: `training-exercise-${entry.planned.id}-${exercise.id}`,
              kind: "exercise",
              title: exercise.exerciseSnapshot.name,
              subtitle: `${entry.planned.name} · ${exercise.sets.length} ${exercise.sets.length === 1 ? "série" : "séries"}`,
              time: "Exercício",
              scheduledTime: entry.planned.scheduledTime,
              inProgress: entry.status === "in_progress",
              sortTime: `${baseTime}:${String(index + 1).padStart(3, "0")}`,
              icon: "dumbbell",
              accent: ACTIVITY_COLORS.strength,
              completed,
              onPress: () => selectedDate === todayISO() ? openTraining(entry) : void openAgendaTraining(entry),
            };
          });
        return [sessionItem, ...exercises];
      }),
    ].sort((a, b) => a.sortTime.localeCompare(b.sortTime));
  }
  const fullDay = buildTimeline(selectedDate, chosen, trainingEntries);
  const timelineItems = visibleTimeline(fullDay, clockNow);
  const expanded = expandedDate === selectedDate;
  const browsing = agendaDate !== selectedDate;
  const activeAgenda = agenda?.date === agendaDate ? agenda : null;
  const rows = !browsing ? (expanded ? fullDay : timelineItems) : activeAgenda ? buildTimeline(agendaDate, activeAgenda.options, dayEntries(activeAgenda.training, agendaDate)) : [];
  const date = localDate(agendaDate);
  const monday = addDays(agendaDate, -((date.getDay() + 6) % 7));
  const training = activeAgenda?.training ?? savedTraining;
  const preview = React.useMemo(() => training && materializePlans(training, monday, addDays(monday, 6)), [training, monday]);
  const month = date.toLocaleDateString("pt-BR", { month: "long" });
  const chooseDay = (iso: string) => { expandDate(null); pickDate(iso === selectedDate ? null : iso); };
  const currentTimelineId = resolveCurrentTimelineId(timelineItems, today, clockNow);
  const orderedTimelineItems = prioritizeCurrentTimelineItem(timelineItems, currentTimelineId);

  return (
    <>
      <ScrollView style={styles.screen} contentContainerStyle={[styles.content, { paddingTop: insets.top + spacing.lg, paddingBottom: FLOATING_TAB_HEIGHT + Math.max(insets.bottom, FLOATING_TAB_MARGIN) + spacing.xl }]} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.brandPrimary} />} testID="home-screen">
        {width < breakpoints.tablet ? <AreaDashboardHeader
          title="UrsoFit"
          subtitle={`${dayGreeting()}, ${firstName} · ${formatLongDate(selected)}`}
          accent={areaColors.home}
          actions={[
            { id: "meal", label: "Registrar refeição", hint: "Abra a dieta e registre o que comeu", icon: "silverware-fork-knife", onPress: () => router.push("/alimentacao") },
            { id: "water", label: "Adicionar água", hint: "Registre sua hidratação", icon: "water-plus-outline", onPress: () => router.push("/hidratacao") },
            { id: "training", label: "Iniciar treino", hint: "Escolha ou crie uma sessão", icon: "dumbbell", onPress: () => router.push(`/treino-novo?date=${selectedDate}` as never) },
          ]}
        /> : null}

        {appConfig.announcementMessage ? <View style={styles.adminAnnouncement} testID="home-admin-announcement"><MaterialDesignIcons name="bullhorn-outline" size={20} color={colors.brandPrimary} /><Text style={styles.adminAnnouncementText}>{appConfig.announcementMessage}</Text></View> : null}
        {events.length ? <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.eventShelf} testID="home-event-shelf">
          {events.map((event) => <Pressable key={event.id} accessibilityRole="button" onPress={() => event.ctaRoute && router.push(event.ctaRoute as never)} style={[styles.homeEventCard, { backgroundColor: withAlpha(event.accentColor, 0.14) }]}>
            <View style={[styles.homeEventIcon, { backgroundColor: event.accentColor }]}><MaterialDesignIcons name="calendar-star" size={19} color="#172000" /></View>
            <View style={styles.homeEventCopy}><Text style={styles.homeEventEyebrow}>EVENTO URSOFIT</Text><Text style={styles.homeEventTitle} numberOfLines={1}>{event.title}</Text><Text style={styles.homeEventDescription} numberOfLines={2}>{event.description || formatEventDate(event.startsAt)}</Text></View>
            {event.ctaRoute ? <MaterialDesignIcons name="arrow-top-right" size={20} color={event.accentColor} /> : null}
          </Pressable>)}
        </ScrollView> : null}

        <View style={[styles.overview, desktop && styles.overviewDesktop]} testID="home-overview-columns">
          <View style={[styles.focusColumn, desktop && styles.focusColumnDesktop]}>
            <View style={[styles.hero, stackHero && styles.heroStacked, desktop && styles.heroDesktop]} testID="home-main-highlight">
              <Pressable style={styles.heroCopy} onPress={() => router.push("/treinos")} accessibilityRole="button" testID="home-highlight-copy">
                <View style={styles.featureTop}><Text style={styles.heroEyebrow}>PLANO DO DIA</Text><MaterialDesignIcons name="link-variant" size={17} color="#FFF8EE" /></View>
                <Text style={styles.heroTitle}>{fullDay.length ? `${fullDay.length} atividades hoje` : "Monte sua rotina"}</Text>
                <View style={styles.featureSchedule}>
                  {orderedTimelineItems.slice(0, 2).map((item) => <View key={item.id} style={styles.featureScheduleRow}><View style={[styles.featureScheduleIcon, { backgroundColor: withAlpha("#FFFFFF", 0.18) }]}><MaterialDesignIcons name={item.icon as never} size={15} color="#FFF8EE" /></View><View style={{ flex: 1 }}><Text style={styles.featureScheduleTitle} numberOfLines={1}>{item.title}</Text><Text style={styles.featureScheduleTime}>{item.time}</Text></View><View style={[styles.featureStatusDot, item.completed && styles.featureStatusDone]} /></View>)}
                  {!timelineItems.length ? <><View style={styles.featureEmptyLine} /><View style={[styles.featureEmptyLine, { width: "68%" }]} /></> : null}
                </View>
              </Pressable>

              <Pressable style={styles.heroArtwork} onPress={() => focusTraining ? openTraining(focusTraining) : router.push(`/treino-novo?date=${selectedDate}` as never)} accessibilityRole="button" testID="home-highlight-artwork">
                <Image source={require("../../assets/images/home-progress-v2.png")} style={styles.heroMascot} resizeMode="contain" accessibilityLabel="Mascote UrsoFit celebrando o progresso" />
                <Text style={styles.moveDate}>{formatShortDate(selected)}</Text>
                <Text style={styles.moveEyebrow}>{focusTraining?.status === "in_progress" ? "CONTINUE AGORA" : "MOVIMENTO DO DIA"}</Text>
                <Text style={styles.moveTitle} numberOfLines={3}>{focusTraining?.planned.name ?? "Comece uma atividade"}</Text>
                <View style={styles.moveAction}><Text style={styles.moveActionText}>{focusTraining ? (focusTraining.status === "in_progress" ? "Continuar" : "Iniciar") : "Adicionar"}</Text><View style={styles.movePlay}><MaterialDesignIcons name={focusTraining ? "play" : "plus"} size={18} color="#EAF0FF" /></View></View>
              </Pressable>
            </View>

            <Pressable style={styles.dailyProgressCard} onPress={() => router.push("/alimentacao")} accessibilityRole="button" accessibilityLabel="Abrir plano alimentar">
              <View style={styles.dailyProgressIcon}><MaterialDesignIcons name="food-apple-outline" size={24} color={colors.onBrandPrimary} /></View>
              <View style={styles.dailyProgressCopy}><Text style={styles.dailyProgressTitle}>Seu dia</Text><Text style={styles.dailyProgressText}>{totalActivities ? `${completedActivities} de ${totalActivities} atividades concluídas` : "Adicione refeições ou treinos ao seu dia"}</Text><View style={styles.dailyProgressTrack}><View style={[styles.dailyProgressFill, { width: `${dailyProgress}%` }]} /></View></View>
              <View style={styles.progressRing}><Text style={styles.progressRingValue}>{dailyProgress}%</Text></View>
            </Pressable>

            <View style={styles.timelineSection}>
              <View style={styles.monthRow}>
                <Text style={styles.monthTitle}>{month[0].toUpperCase() + month.slice(1)} <Text style={{ color: colors.brandPrimary }}>{date.getFullYear()}</Text></Text>
                {browsing && <Pressable accessibilityRole="button" onPress={() => pickDate(null)} style={styles.dateButton}><Text style={styles.sectionAction}>Hoje</Text></Pressable>}
                {[-7, 7].map(n => <Pressable key={n} accessibilityRole="button" accessibilityLabel={n < 0 ? "Semana anterior" : "Próxima semana"} style={styles.dateButton} onPress={() => chooseDay(addDays(agendaDate, n))}>
                  <MaterialDesignIcons name={n < 0 ? "chevron-left" : "chevron-right"} size={21} color={colors.onSurface} />
                </Pressable>)}
              </View>
              <View style={styles.dateStrip}>
                {["Seg", "Ter", "Qua", "Qui", "Sex", "Sáb", "Dom"].map((label, i) => {
                  const iso = addDays(monday, i);
                  const day = localDate(iso);
                  const marked = iso === agendaDate;
                  const dots = [...new Set([
                    ...mealsForDay(day).map(m => mealColor(m.type)),
                    ...(preview ? dayEntries(preview, iso).map(e => ACTIVITY_COLORS[e.planned.activityType]) : []),
                  ])].slice(-5);
                  return <Pressable key={iso} accessibilityRole="button" accessibilityState={{ selected: marked }} accessibilityLabel={formatLongDate(day)} onPress={() => chooseDay(iso)} style={styles.dateSlot}>
                    <Text style={styles.weekLabel}>{label}</Text>
                    <View style={[styles.dayCircle, marked && { backgroundColor: colors.brandPrimary }]}>
                      <Text style={[styles.dayNumber, marked && { color: colors.onBrandPrimary }]}>{day.getDate()}</Text>
                    </View>
                    <View style={styles.marks}>{dots.map(color => <View key={color} style={[styles.mark, { backgroundColor: color }]} />)}</View>
                  </Pressable>;
                })}
              </View>
              <View style={styles.timelineList}>
                <SectionTitle title={browsing ? formatShortDate(date) : "O que temos pra hoje"} action="Ver agenda" onPress={() => router.push("/treinos")} />
                {!browsing && fullDay.length > timelineItems.length && (
                  <Pressable accessibilityRole="button" accessibilityState={{ expanded }}
                    style={{ minHeight: 44, justifyContent: "center", alignSelf: "flex-start" }}
                    onPress={() => expandDate(expanded ? null : selectedDate)}>
                    <Text style={styles.sectionAction}>{expanded ? "Voltar ao horário atual" : "Ver dia completo"}</Text>
                  </Pressable>
                )}
                {browsing && agendaError === agendaDate ? <ErrorCard message="Não foi possível abrir este dia." onRetry={load} /> :
                  (loading || (browsing && !activeAgenda)) ? <SkeletonCard height={220} /> :
                  rows.length ? rows.map((item, index) => <TimelineRow key={item.id} item={item} current={!browsing && item.id === currentTimelineId} first={index === 0} last={index === rows.length - 1} />) :
                  <View style={styles.timelineEmpty}><Text style={[styles.timelineEmptyTitle, { flex: 1 }]}>{!browsing && fullDay.length ? "Não há mais atividades previstas para hoje." : "Seu dia está livre"}</Text>
                    <Pressable accessibilityRole="button" accessibilityLabel="Adicionar treino" style={styles.compactAdd} onPress={() => router.push(`/treino-novo?date=${agendaDate}` as never)}><MaterialDesignIcons name="plus" size={18} color={colors.onBrandPrimary} /></Pressable>
                  </View>}
              </View>
            </View>
          </View>

          <View style={[styles.dashboard, desktop && styles.dashboardDesktop]}>
            <View style={styles.sectionHeading}>
              <Text style={styles.sectionTitle}>Resumo de hoje</Text>
              {widget && <Pressable accessibilityRole="button" hitSlop={8} onPress={() => setWidget(null)}>
                <Text style={styles.sectionAction}>Fechar detalhes</Text>
              </Pressable>}
            </View>
            {loading ? <SkeletonCard height={312} /> : <HomeWidgets
              date={selectedDate} kcal={consumedTotals.kcal} goal={totals?.kcal}
              water={water} training={savedTraining} game={gamification} errors={sectionErrors}
              selected={widget} select={setWidget} addWater={handleWater} saving={savingWater}
            />}
            {widget === "diet" && <View style={styles.column}>
              <SectionTitle title="Alimentação" action="Abrir dieta" onPress={() => router.push("/alimentacao")} />
              {loading && !plan ? <SkeletonCard height={210} /> : sectionErrors.diet ? <ErrorCard message={sectionErrors.diet} onRetry={load} /> : plan && totals ? <><MacroSummary compact title={today ? "CONSUMIDO HOJE" : "CONSUMIDO NO DIA"} kcal={consumedTotals.kcal} protein={consumedTotals.protein} carbs={consumedTotals.carbs} fats={consumedTotals.fats} fiber={consumedTotals.fiber} subtitle={nextMeal ? `Próxima: ${nextMeal.meal.name} · meta ${Math.round(totals.kcal)} kcal` : `Meta: ${Math.round(totals.kcal)} kcal · ${doneCount}/${dayMeals.length} refeições`} /><View style={styles.progressTrack}><View style={[styles.progressFill, { width: `${dayMeals.length ? Math.min(100, (doneCount / dayMeals.length) * 100) : 0}%` }]} /></View></> : <EmptyCard icon="food-apple-outline" title="Nenhum plano alimentar ativo" text="Crie ou ative um plano para acompanhar o dia." action="Ir para planos" onPress={() => router.push("/planos-alimentares" as never)} />}
            </View>}
            {widget === "water" && <View style={styles.column}>
              <SectionTitle title="Hidratação" action="Abrir" onPress={() => router.push("/hidratacao")} />
              {loading && !water ? <SkeletonCard height={210} /> : sectionErrors.water ? <ErrorCard message={sectionErrors.water} onRetry={load} /> : water ? <WaterCard summary={water} onQuickAdd={handleWater} onPress={() => router.push("/hidratacao")} saving={savingWater} /> : null}
            </View>}
            {widget === "training" && <View style={styles.column}>
              <SectionTitle title="Treinos" action="Abrir" onPress={() => router.push("/treinos")} />
              {loading && !trainingEntries.length ? <SkeletonCard height={180} /> : sectionErrors.training ? <ErrorCard message={sectionErrors.training} onRetry={load} /> : <TrainingSummaryCard entries={trainingEntries} onPress={() => router.push("/treinos")} />}
            </View>}
            {widget === "game" && <View style={styles.column}>
              <SectionTitle title="Conquistas" action="Ver todas" onPress={() => router.push("/conquistas")} />
              {loading && !gamification ? <SkeletonCard height={220} /> : sectionErrors.game ? <ErrorCard message={sectionErrors.game} onRetry={load} /> : gamification ? <GamificationSummaryCard summary={gamification} onPress={() => router.push("/conquistas")} /> : null}
            </View>}
          </View>
        </View>
      </ScrollView>
      <AchievementUnlockModal achievement={pendingAchievement} onDismiss={handleDismissAchievement} />
    </>
  );
}


function mealColor(type: string) {
  if (type === "cafe" || type === "pre_treino") return "#FD9084";
  if (type === "almoco") return "#96C76C";
  if (type === "lanche") return "#F2B15A";
  return "#80B9E8";
}

function TimelineRow({ item, current, first, last }: { item: TimelineItem; current: boolean; first: boolean; last: boolean }) {
  const { accent, completed, minutes } = item;
  const duration = minutes ? Math.min(94, 48 + minutes * 0.65) : item.kind === "exercise" ? 36 : 46;
  const start = /^\d{2}:\d{2}$/.test(item.time) ? item.time.split(":").map(Number) : null;
  const end = start && minutes ? (start[0] * 60 + start[1] + minutes) % 1440 : null;
  const until = end === null ? "" : "Até " + String(Math.floor(end / 60)).padStart(2, "0") + ":" + String(end % 60).padStart(2, "0");
  return <View style={styles.timelineRow}>
    <Pressable style={styles.timelineBody} onPress={item.onPress} accessibilityRole="button" accessibilityLabel={[item.title, item.time, until, item.subtitle].join(", ")}>
      <Text style={styles.timelineTime}>{item.kind === "exercise" ? "" : item.time}</Text>
      <View style={styles.timelineRail}>
        {!first && <View style={[styles.timelineLine, { top: 0, backgroundColor: accent }]} />}
        {!last && <View style={[styles.timelineLine, { bottom: 0, backgroundColor: accent }]} />}
        <View style={[styles.timelineIcon, { backgroundColor: accent, height: duration, width: item.kind === "exercise" ? 36 : 46 }]}>
          <MaterialDesignIcons name={item.icon as never} size={item.kind === "exercise" ? 18 : 23} color="#161822" />
        </View>
      </View>
      <View style={styles.timelineCopy}>
        {current || until ? <Text style={styles.timelineHint}>{[current && "AGORA", until].filter(Boolean).join(" · ")}</Text> : null}
        <Text style={[styles.timelineTitle, completed && styles.timelineTitleDone]}>{item.title}</Text>
        <Text style={styles.timelineSubtitle} numberOfLines={2}>{item.subtitle}</Text>
      </View>
    </Pressable>
    <Pressable style={styles.timelineAction} onPress={item.onToggle ?? item.onPress} accessibilityRole={item.onToggle ? "checkbox" : "button"}
      accessibilityState={item.onToggle ? { checked: completed } : undefined}
      accessibilityLabel={(item.onToggle ? (completed ? "Desmarcar " : "Registrar ") : "Abrir ") + item.title}>
      <View style={[styles.statusCircle, { borderColor: accent }, completed && { backgroundColor: accent }]}>
        {completed ? <MaterialDesignIcons name="check" size={16} color="#161822" /> : !item.onToggle ? <MaterialDesignIcons name="chevron-right" size={16} color={accent} /> : null}
      </View>
    </Pressable>
  </View>;
}

function SectionTitle({ title, action, onPress }: { title: string; action: string; onPress: () => void }) {
  return <View style={styles.sectionHeading}><Text style={styles.sectionTitle}>{title}</Text><Pressable onPress={onPress} accessibilityLabel={action}><Text style={styles.sectionAction}>{action}</Text></Pressable></View>;
}

function SkeletonCard({ height }: { height: number }) { return <View style={[styles.skeleton, { height }]} accessibilityLabel="Carregando"><View style={styles.skeletonIcon} /><View style={[styles.skeletonLine, { width: "48%" }]} /><View style={[styles.skeletonLine, { width: "78%" }]} /><View style={[styles.skeletonBlock, { flex: 1 }]} /></View>; }

function ErrorCard({ message, onRetry }: { message: string; onRetry: () => void }) { return <View style={styles.stateCard} accessibilityRole="alert"><MaterialDesignIcons name="cloud-alert-outline" size={27} color={colors.error} /><Text style={styles.stateTitle}>Esta área não carregou</Text><Text style={styles.stateText}>{message}</Text><Pressable style={styles.retry} onPress={onRetry}><Text style={styles.retryText}>Tentar novamente</Text></Pressable></View>; }

function EmptyCard({ icon, title, text, action, onPress }: { icon: string; title: string; text: string; action: string; onPress: () => void }) { return <View style={styles.stateCard}><MaterialDesignIcons name={icon as never} size={28} color={colors.brandPrimary} /><Text style={styles.stateTitle}>{title}</Text><Text style={styles.stateText}>{text}</Text><Pressable style={styles.retry} onPress={onPress}><Text style={styles.retryText}>{action}</Text></Pressable></View>; }

function localDate(iso: string) { const [year, month, day] = iso.split("-").map(Number); return new Date(year, month - 1, day, 12, 0, 0); }
function dayGreeting() { const hour = new Date().getHours(); return hour < 12 ? "Bom dia" : hour < 18 ? "Boa tarde" : "Boa noite"; }
function cloudName(email: string | null) { const raw = email?.split("@")[0]?.split(/[._-]/)[0] || "amigo"; return raw.charAt(0).toUpperCase() + raw.slice(1); }
function formatEventDate(value: string) { return new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" }).format(new Date(value)); }
function formatLongDate(date: Date) { return new Intl.DateTimeFormat("pt-BR", { weekday: "long", day: "2-digit", month: "long" }).format(date); }
function formatShortDate(date: Date) { return new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "short" }).format(date).replace(".", ""); }

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.surface },
  content: { width: "100%", maxWidth: layout.editorMax, alignSelf: "center", paddingHorizontal: spacing.lg, gap: spacing.lg },
  adminAnnouncement: { minHeight: 48, flexDirection: "row", alignItems: "center", gap: spacing.sm, paddingHorizontal: spacing.md, paddingVertical: spacing.sm, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surfaceElevated },
  adminAnnouncementText: { flex: 1, color: colors.onSurface, fontSize: 12, lineHeight: 17, fontWeight: "700" },
  eventShelf: { gap: spacing.sm, paddingRight: spacing.lg },
  homeEventCard: { width: 330, minHeight: 104, flexDirection: "row", alignItems: "center", gap: spacing.md, padding: spacing.md, borderRadius: radius.xl, borderWidth: 1, borderColor: colors.border },
  homeEventIcon: { width: 42, height: 42, alignItems: "center", justifyContent: "center", borderRadius: radius.md },
  homeEventCopy: { flex: 1, minWidth: 0 },
  homeEventEyebrow: { color: colors.onSurfaceTertiary, fontSize: 8, fontWeight: "900", letterSpacing: 0.7 },
  homeEventTitle: { color: colors.onSurface, fontSize: 15, fontWeight: "900", marginTop: 3 },
  homeEventDescription: { color: colors.onSurfaceSecondary, fontSize: 10, lineHeight: 14, marginTop: 3 },
  topbar: { gap: spacing.md },
  topbarDesktop: { flexDirection: "row", alignItems: "center" },
  header: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  headerDesktop: { flex: 0.78, minWidth: 360 },
  avatar: { width: 52, height: 52, borderRadius: 18, overflow: "hidden", borderWidth: 2, borderColor: colors.brandPrimary, backgroundColor: colors.surfaceSecondary },
  avatarImage: { width: "100%", height: "100%" },
  greeting: { color: colors.onSurface, fontSize: 18, fontWeight: "900", letterSpacing: -0.3 },
  greetingMessage: { color: colors.onSurfaceSecondary, fontSize: 12, fontWeight: "600", marginTop: 2 },
  headerDate: { color: colors.onSurfaceTertiary, fontSize: 10, marginTop: 3, textTransform: "capitalize" },
  iconButton: { position: "relative", width: 44, height: 44, borderRadius: radius.md, alignItems: "center", justifyContent: "center", backgroundColor: colors.surfaceSecondary },
  notificationDot: { position: "absolute", right: 9, top: 8, width: 8, height: 8, borderRadius: 4, backgroundColor: colors.brandPrimary, borderWidth: 2, borderColor: colors.surfaceSecondary },
  weekWrap: { flexDirection: "row", alignItems: "center", gap: spacing.xs, padding: spacing.xs, borderRadius: radius.lg, backgroundColor: colors.surfaceSecondary },
  weekWrapWide: { width: "100%", maxWidth: 680, alignSelf: "flex-start" },
  weekWrapDesktop: { flex: 1.22, maxWidth: 760 },
  weekArrow: { width: 36, minHeight: 64, alignItems: "center", justifyContent: "center", borderRadius: radius.md },
  weekDays: { flexGrow: 1, justifyContent: "space-between", gap: 5 },
  day: { width: 52, minHeight: 64, alignItems: "center", justifyContent: "center", gap: 2, borderRadius: radius.md },
  dayActive: { backgroundColor: colors.brandPrimary },
  dayName: { color: colors.onSurfaceTertiary, fontSize: 9, fontWeight: "800", textTransform: "uppercase" },
  dayNameActive: { color: colors.onBrandPrimary },
  dayNumber: { color: colors.onSurface, fontSize: 17, fontWeight: "900" },
  dayNumberActive: { color: colors.onBrandPrimary },
  dayDot: { width: 4, height: 4, borderRadius: 2, backgroundColor: "transparent" },
  dayDotOn: { backgroundColor: colors.brandSecondary },
  dayDotActive: { backgroundColor: colors.onBrandPrimary },
  hero: { minHeight: 228, flexDirection: "row", alignItems: "stretch", gap: spacing.sm },
  heroStacked: { flexDirection: "column", minHeight: 390 },
  heroDesktop: { minHeight: 236 },
  heroCopy: { flex: 1.05, minWidth: 0, overflow: "hidden", borderRadius: radius.xl, backgroundColor: flatColors.hero, padding: spacing.lg },
  featureTop: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: spacing.sm },
  heroEyebrow: { color: "#FFF8EE", fontSize: 10, fontWeight: "900", letterSpacing: 0.7 },
  heroTitle: { maxWidth: "100%", color: "#FFFFFF", fontSize: 22, lineHeight: 25, fontWeight: "900", letterSpacing: -0.6, marginTop: spacing.sm },
  featureSchedule: { gap: spacing.sm, marginTop: spacing.lg },
  featureScheduleRow: { minHeight: 46, flexDirection: "row", alignItems: "center", gap: spacing.sm, paddingHorizontal: spacing.sm, borderRadius: radius.md, backgroundColor: "rgba(255,255,255,0.14)" },
  featureScheduleIcon: { width: 30, height: 30, alignItems: "center", justifyContent: "center", borderRadius: radius.pill },
  featureScheduleTitle: { color: "#FFFFFF", fontSize: 11, fontWeight: "800" },
  featureScheduleTime: { color: "rgba(255,255,255,0.72)", fontSize: 9, fontWeight: "600", marginTop: 1 },
  featureStatusDot: { width: 12, height: 12, borderRadius: radius.pill, borderWidth: 2, borderColor: "rgba(255,255,255,0.78)" },
  featureStatusDone: { backgroundColor: "#FFFFFF" },
  featureEmptyLine: { width: "88%", height: 12, borderRadius: radius.pill, backgroundColor: "rgba(255,255,255,0.18)" },
  heroArtwork: { flex: 0.95, minWidth: 0, overflow: "hidden", borderRadius: radius.xl, backgroundColor: flatColors.lavender, padding: spacing.lg },
  heroMascot: { width: 66, height: 58, alignSelf: "flex-end", marginTop: -10, marginRight: -8, marginBottom: -16 },
  moveDate: { color: "rgba(15,20,39,0.62)", fontSize: 9, fontWeight: "700" },
  moveEyebrow: { color: "#17203B", fontSize: 9, fontWeight: "900", letterSpacing: 0.5, marginTop: spacing.sm },
  moveTitle: { flex: 1, color: "#11182D", fontSize: 21, lineHeight: 23, fontWeight: "900", letterSpacing: -0.6, marginTop: spacing.xs },
  moveAction: { minHeight: 38, flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: spacing.sm, paddingLeft: spacing.md, paddingRight: spacing.xs, borderRadius: radius.pill, backgroundColor: "rgba(255,255,255,0.72)" },
  moveActionText: { color: "#11182D", fontSize: 11, fontWeight: "900" },
  movePlay: { width: 31, height: 31, borderRadius: radius.pill, alignItems: "center", justifyContent: "center", backgroundColor: "#11182D" },
  dailyProgressCard: { minHeight: 92, flexDirection: "row", alignItems: "center", gap: spacing.md, padding: spacing.md, borderRadius: radius.xl, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surfaceElevated },
  dailyProgressIcon: { width: 48, height: 48, borderRadius: radius.pill, alignItems: "center", justifyContent: "center", backgroundColor: colors.brandPrimary },
  dailyProgressCopy: { flex: 1, minWidth: 0 },
  dailyProgressTitle: { color: colors.onSurface, fontSize: 16, fontWeight: "900" },
  dailyProgressText: { color: colors.onSurfaceTertiary, fontSize: 10, lineHeight: 14, marginTop: 2 },
  dailyProgressTrack: { height: 4, overflow: "hidden", borderRadius: radius.pill, backgroundColor: colors.surfaceTertiary, marginTop: spacing.sm },
  dailyProgressFill: { height: "100%", borderRadius: radius.pill, backgroundColor: colors.brandTertiary },
  progressRing: { width: 52, height: 52, borderRadius: radius.pill, alignItems: "center", justifyContent: "center", borderWidth: 5, borderColor: colors.brandTertiary, backgroundColor: colors.surfaceSecondary },
  progressRingValue: { color: colors.onSurface, fontSize: 11, fontWeight: "900" },
  overview: { gap: spacing.lg },
  overviewDesktop: { flexDirection: "row", alignItems: "stretch" },
  focusColumn: { minWidth: 0, gap: spacing.md },
  focusColumnDesktop: { flex: 0.9 },
  dashboard: { minWidth: 0, gap: spacing.lg },
  dashboardDesktop: { flex: 1.1, gap: spacing.md },
  column: { gap: spacing.sm },
  sectionHeading: { minHeight: 28, flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: spacing.md },
  sectionTitle: { color: colors.onSurface, fontSize: 17, fontWeight: "900" },
  sectionAction: { color: colors.brandPrimary, fontSize: 10, fontWeight: "800" },
  timelineSection: { gap: 10 },
  monthRow: { flexDirection: "row", alignItems: "center" },
  monthTitle: { flex: 1, color: colors.onSurface, fontWeight: "800", fontSize: 22, letterSpacing: -0.6 },
  dateButton: { minWidth: 44, height: 44, justifyContent: "center", alignItems: "center" },
  dateStrip: { flexDirection: "row", paddingBottom: 4 },
  dateSlot: { flex: 1, alignItems: "center", gap: 5 },
  weekLabel: { fontSize: 11, color: colors.onSurfaceSecondary },
  dayCircle: { width: 32, height: 32, borderRadius: 16, alignItems: "center", justifyContent: "center" },
  marks: { height: 10, flexDirection: "row", paddingRight: 3 },
  mark: { width: 9, height: 9, marginRight: -3, borderRadius: 5, borderWidth: 1, borderColor: colors.surface },
  timelineList: { backgroundColor: colors.surfaceSecondary, paddingHorizontal: 10, paddingTop: 16, paddingBottom: 8, borderRadius: 24 },
  timelineRow: { flexDirection: "row", alignItems: "stretch" },
  timelineBody: { flex: 1, minWidth: 0, flexDirection: "row", alignItems: "center" },
  timelineRail: { width: 46, alignSelf: "stretch", alignItems: "center", justifyContent: "center", paddingVertical: 9 },
  timelineLine: { position: "absolute", width: 2, height: "51%", left: 22 },
  timelineIcon: { alignItems: "center", justifyContent: "center", borderRadius: 24 },
  timelineCopy: { flex: 1, paddingLeft: 10, paddingVertical: 11 },
  timelineTitle: { color: colors.onSurface, fontSize: 15, fontWeight: "700", lineHeight: 20 },
  timelineTitleDone: { color: colors.onSurfaceSecondary },
  timelineHint: { color: colors.onSurfaceSecondary, fontWeight: "800", fontSize: 10, marginBottom: 3 },
  timelineSubtitle: { color: colors.onSurfaceSecondary, fontSize: 11, lineHeight: 15, marginTop: 3 },
  timelineTime: { width: 40, fontSize: 11, fontVariant: ["tabular-nums"], color: colors.onSurfaceSecondary },
  timelineAction: { width: 44, alignItems: "center", justifyContent: "center" },
  statusCircle: { width: 24, height: 24, borderRadius: 12, borderWidth: 2, alignItems: "center", justifyContent: "center" },
  timelineEmpty: { minHeight: 84, flexDirection: "row", alignItems: "center", gap: spacing.md, padding: spacing.md, borderRadius: radius.lg, backgroundColor: colors.surfaceSecondary },
  timelineEmptyTitle: { color: colors.onSurface, fontSize: 13, fontWeight: "900" },
  timelineEmptyText: { color: colors.onSurfaceTertiary, fontSize: 10, marginTop: 2 },
  compactAdd: { width: 40, height: 40, borderRadius: radius.pill, alignItems: "center", justifyContent: "center", backgroundColor: colors.brandPrimary },
  progressTrack: { height: 6, marginTop: -18, marginHorizontal: spacing.lg, marginBottom: spacing.lg, overflow: "hidden", borderRadius: radius.pill, backgroundColor: colors.surfaceTertiary },
  progressFill: { height: "100%", borderRadius: radius.pill, backgroundColor: colors.brandPrimary },
  skeleton: { gap: spacing.md, padding: spacing.lg, borderRadius: radius.lg, backgroundColor: colors.surfaceSecondary },
  skeletonIcon: { width: 44, height: 44, borderRadius: radius.md, backgroundColor: colors.surfaceTertiary },
  skeletonLine: { height: 12, borderRadius: radius.pill, backgroundColor: colors.surfaceTertiary },
  skeletonBlock: { minHeight: 70, borderRadius: radius.md, backgroundColor: withAlpha(colors.surfaceTertiary, 0.78) },
  stateCard: { minHeight: 164, alignItems: "center", justifyContent: "center", gap: spacing.sm, padding: spacing.lg, borderRadius: radius.lg, backgroundColor: colors.surfaceSecondary },
  stateTitle: { color: colors.onSurface, fontSize: 14, fontWeight: "900", textAlign: "center" },
  stateText: { maxWidth: 360, color: colors.onSurfaceTertiary, fontSize: 11, lineHeight: 16, textAlign: "center" },
  retry: { minHeight: 40, justifyContent: "center", paddingHorizontal: spacing.md, borderRadius: radius.pill, backgroundColor: withAlpha(colors.brandPrimary, 0.12) },
  retryText: { color: colors.brandPrimary, fontSize: 10, fontWeight: "900" },
  pressed: { opacity: 0.72 },
  disabled: { opacity: 0.5 },
});
