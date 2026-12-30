import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ContentContainer, PageHeader } from "../../src/components/DesignSystem";
import { listPlans } from "../../src/store/planStore";
import { colors, spacing } from "../../src/theme";
import type { Plan } from "../../src/types/plan";

export default function FoodPlanPreview() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [plan, setPlan] = useState<Plan | null>();
  const [expanded, setExpanded] = useState<string>();
  const [failed, setFailed] = useState(false);
  useFocusEffect(useCallback(() => {
    let mounted = true;
    setPlan(undefined);
    setFailed(false);
    setExpanded(undefined);
    void listPlans().then(plans => {
      if (mounted) setPlan(plans.find(item => item.id === id) ?? null);
    }).catch(() => { if (mounted) setFailed(true); });
    return () => { mounted = false; };
  }, [id]));
  const meals = plan?.meals.filter(meal => !meal.archived).slice().sort((a, b) => (a.order ?? 0) - (b.order ?? 0)) ?? [];
  return <ScrollView style={{ backgroundColor: colors.surface }} contentContainerStyle={{ paddingTop: insets.top + spacing.lg, paddingBottom: insets.bottom + 100 }}>
    <ContentContainer maxWidth={760} style={styles.content}>
      <PageHeader title={plan?.name ?? "Plano alimentar"} description={plan?.description}
        onBack={() => router.canGoBack() ? router.back() : router.replace("/planos-alimentares" as never)} />
      <Text style={styles.label}>Refeições e opções</Text>
      {!meals.length && <Text style={styles.detail}>{failed ? "Não foi possível carregar o plano." : plan === undefined ? "Carregando…" : plan ? "Este plano ainda não tem refeições." : "Plano não encontrado."}</Text>}
      {meals.map(meal => {
        const open = expanded === meal.id;
        return <View key={meal.id} style={styles.card}>
          <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} style={styles.row}
            onPress={() => setExpanded(open ? undefined : meal.id)}>
            <View style={{ flex: 1 }}>
              <Text style={styles.title}>{meal.name}</Text>
              <Text style={styles.detail}>{[meal.suggestedTime, meal.options.length + (meal.options.length === 1 ? " opção" : " opções")].filter(Boolean).join(" · ")}</Text>
            </View>
            <Text style={styles.label}>{open ? "−" : "+"}</Text>
          </Pressable>
          {open && <View style={styles.options}>
            {!meal.options.length && <Text style={styles.detail}>Nenhuma opção cadastrada.</Text>}
            {meal.options.map(option => <View key={option.id} style={styles.option}>
              <Text style={styles.title}>{option.name}</Text>
              {!!option.notes && <Text style={styles.detail}>{option.notes}</Text>}
              {option.foods.map(food => <Text key={food.id} style={styles.detail}>{food.name} · {food.quantity} {food.unit === "porcao" ? (food.quantity === 1 ? "porção" : "porções") : food.unit}</Text>)}
            </View>)}
          </View>}
        </View>;
      })}
    </ContentContainer>
  </ScrollView>;
}
const styles = StyleSheet.create({
  content: { gap: 14, paddingHorizontal: 16 },
  label: { fontSize: 17, fontWeight: "800", color: colors.brandPrimary },
  title: { fontSize: 16, fontWeight: "800", color: colors.onSurface },
  detail: { fontSize: 14, lineHeight: 20, color: colors.onSurfaceSecondary },
  card: { backgroundColor: colors.surfaceSecondary, borderRadius: 20 },
  row: { minHeight: 64, padding: 16, flexDirection: "row", alignItems: "center", gap: 12 },
  options: { paddingHorizontal: 12, paddingBottom: 12, gap: 8 },
  option: { borderRadius: 14, backgroundColor: colors.surfaceTertiary, padding: 12, gap: 5 },
});
