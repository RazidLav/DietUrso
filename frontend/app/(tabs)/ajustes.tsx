import { AreaDashboardHeader } from "../../src/components/AreaDashboard";
import React from "react";
import { ScrollView, StyleSheet, Text, View, Pressable } from "react-native";
import { useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import MaterialDesignIcons from "@react-native-vector-icons/material-design-icons";
import { colors, withAlpha, radius, spacing, themeKeys, themeNames, themeArtwork, isDarkTheme, themePalettes, type ThemePreference } from "../../src/theme";
import { FLOATING_TAB_HEIGHT, FLOATING_TAB_MARGIN } from "./_layout";
import CloudSyncCard from "../../src/components/CloudSyncCard";
import { useAppTheme } from "../../src/components/ThemeProvider";

export default function AjustesScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { preference, setPreference } = useAppTheme();

  return (
    <View style={{ flex: 1, backgroundColor: colors.surface }} testID="ajustes-screen">
      <View style={[styles.header, { paddingTop: insets.top + spacing.lg }]}>
        <AreaDashboardHeader title="Ajustes" accent={colors.brandPrimary} actions={[]}
          onBack={() => router.canGoBack() ? router.back() : router.replace("/perfil")} />
      </View>

      <ScrollView contentContainerStyle={{
        width: "100%", maxWidth: 760, alignSelf: "center", padding: spacing.lg,
        paddingBottom: FLOATING_TAB_HEIGHT + Math.max(insets.bottom, FLOATING_TAB_MARGIN) + spacing.xl,
        gap: spacing.sm,
      }}>
        <Setting icon="account-lock-outline" title="Perfil e privacidade" hint="Foto, nome, biografia e visibilidade" path="/perfil?painel=editar" />
        <Setting icon="clipboard-account-outline" title="Minhas preferências" hint="Anamnese e objetivos pessoais" path="/anamnese" />

        <View style={styles.appearance} testID="appearance-settings">
          <View style={styles.appearanceHeader}>
            <View style={styles.appearanceIcon}><MaterialDesignIcons name="palette-outline" size={21} color={colors.brandPrimary} /></View>
            <View style={{ flex: 1 }}><Text style={styles.statsTitle}>Aparência</Text><Text style={styles.statsDesc}>Escolha uma das oito paletas.</Text></View>
          </View>
          <View style={styles.themeGrid} accessibilityRole="radiogroup" accessibilityLabel="Tema do aplicativo">
            {themeKeys.map((theme) => <ThemeChoice key={theme} theme={theme} selected={preference === theme} onPress={() => void setPreference(theme)} />)}
          </View>
          <Text style={styles.themeSyncHint}>A escolha é aplicada agora, salva neste aparelho e sincronizada com sua conta.</Text>
        </View>

        <Text style={styles.section}>Minha rotina</Text>
        <Setting icon="calendar-plus" title="Montar minha rotina" hint="Criar treino e cardápio com horários e estimativas" path="/rotina" />
        <Setting icon="silverware-fork-knife" title="Alimentação" hint="Escolher ou editar o plano alimentar" path="/planos-alimentares" />
        <Setting icon="cart-outline" title="Compras" hint="Período, quantidades e substituições" path="/compras" />
        <Setting icon="water-outline" title="Hidratação" hint="Meta, horários, fuso e lembretes" path="/hidratacao-config" />
        <Setting icon="bottle-soda-outline" title="Recipientes" hint="Garrafas, copos e volumes" path="/hidratacao-recipientes" />
        <Setting icon="dumbbell" title="Treinos" hint="Planos, horários e modelos de treino" path="/treinos-planos" />
        <Setting icon="weight-lifter" title="Exercícios" hint="Exercícios pessoais e favoritos" path="/treinos-exercicios" />
        <Text style={styles.section}>Conta e sincronização</Text>
        <CloudSyncCard />
        <Text style={styles.section}>Dados</Text>
        <Setting icon="backup-restore" title="Zerar progresso" hint="Apaga registros e conquistas. Exige confirmação." path="/perfil?painel=progresso" danger />
      </ScrollView>
    </View>
  );
}

function Setting({ icon, title, hint, path, danger }: {
  icon: React.ComponentProps<typeof MaterialDesignIcons>["name"];
  title: string; hint: string; path: string; danger?: boolean;
}) {
  const router = useRouter();
  return <Pressable accessibilityRole="button" accessibilityLabel={title} accessibilityHint={hint}
    onPress={() => router.push(path as never)} style={({ pressed }) => [styles.statsShortcut, pressed && { opacity: 0.72 }]}>
    <View style={[styles.appearanceIcon, danger && { backgroundColor: withAlpha(colors.error, 0.1) }]}>
      <MaterialDesignIcons name={icon} size={22} color={danger ? colors.error : colors.brandPrimary} />
    </View>
    <View style={{ flex: 1 }}>
      <Text style={[styles.statsTitle, danger && { color: colors.error }]}>{title}</Text>
      <Text style={styles.statsDesc}>{hint}</Text>
    </View>
    <MaterialDesignIcons name="chevron-right" size={21} color={colors.onSurfaceTertiary} />
  </Pressable>;
}

function ThemeChoice({ theme, selected, onPress }: { theme: ThemePreference; selected: boolean; onPress: () => void }) {
  const palette = themePalettes[theme];
  const label = themeNames[theme];
  const art = themeArtwork[theme];
  return (
    <Pressable accessibilityRole="radio" accessibilityState={{ checked: selected }} accessibilityLabel={`Usar tema ${label}`} onPress={onPress} style={[styles.themeChoice, selected && styles.themeChoiceSelected]} testID={`theme-choice-${theme}`}>
      <View style={[styles.themePreview, { backgroundColor: palette.surface, borderColor: palette.borderStrong }]}>
        <View style={[styles.previewRail, { backgroundColor: palette.brandPrimary }]} />
        <View style={styles.previewContent}>
          <View style={[styles.previewHero, { backgroundColor: art.hero }]} />
          <View style={styles.previewRows}><View style={[styles.previewCard, { backgroundColor: art.lavender }]} /><View style={[styles.previewCard, { backgroundColor: art.aqua }]} /></View>
        </View>
      </View>
      <View style={styles.themeChoiceLabel}><MaterialDesignIcons name={isDarkTheme(theme) ? "weather-night" : "white-balance-sunny"} size={17} color={selected ? colors.brandPrimary : colors.onSurfaceTertiary} /><Text style={[styles.themeChoiceText, selected && styles.themeChoiceTextSelected]}>{label}</Text>{selected ? <MaterialDesignIcons name="check-circle" size={17} color={colors.brandPrimary} /> : null}</View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  header: {
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  section: { color: colors.onSurface, marginTop: spacing.lg, marginBottom: spacing.xs, fontSize: 17, fontWeight: "800" },
  back: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  eyebrow: { color: colors.brandPrimary, fontSize: 11, fontWeight: "800", letterSpacing: 1.5 },
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    marginTop: 2,
  },
  title: { color: colors.onSurface, fontSize: 20, fontWeight: "800" },
  newBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
    backgroundColor: colors.brandPrimary,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.pill,
  },
  newBtnText: { color: colors.onBrandPrimary, fontWeight: "700", fontSize: 13 },
  planCard: {
    backgroundColor: colors.surfaceSecondary,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.lg,
    padding: spacing.lg,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
  },
  planCardActive: { borderColor: colors.brandPrimary },
  planTitleRow: { flexDirection: "row", alignItems: "center", gap: spacing.sm, flexWrap: "wrap" },
  planName: { color: colors.onSurface, fontSize: 16, fontWeight: "700", flexShrink: 1 },
  planMeta: { color: colors.onSurfaceTertiary, fontSize: 12, marginTop: 4 },
  activeBadge: {
    backgroundColor: colors.brandPrimary,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
  },
  activeBadgeText: { color: colors.onBrandPrimary, fontWeight: "800", fontSize: 10 },
  archBadge: {
    backgroundColor: colors.surfaceTertiary,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
  },
  archBadgeText: { color: colors.onSurfaceTertiary, fontWeight: "700", fontSize: 10 },
  planActions: { flexDirection: "row", gap: spacing.xs, alignItems: "center" },
  statsShortcut: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    backgroundColor: colors.surfaceSecondary,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.lg,
    padding: spacing.lg,
  },
  statsIconWrap: {
    width: 44, height: 44, borderRadius: radius.md,
    backgroundColor: withAlpha(colors.brandPrimary, "22"),
    alignItems: "center", justifyContent: "center",
  },
  statsTitle: { color: colors.onSurface, fontSize: 16, fontWeight: "700" },
  statsDesc: { color: colors.onSurfaceTertiary, fontSize: 12, marginTop: 2 },
  appearance: { gap: spacing.md, padding: spacing.lg, borderRadius: radius.lg, backgroundColor: colors.surfaceSecondary, borderWidth: 1, borderColor: colors.border },
  appearanceHeader: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  appearanceIcon: { width: 44, height: 44, borderRadius: radius.md, alignItems: "center", justifyContent: "center", backgroundColor: withAlpha(colors.brandPrimary, 0.13) },
  themeGrid: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  themeChoice: { flexBasis: "47%", flexGrow: 1, minWidth: 0, gap: spacing.sm, padding: spacing.sm, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border },
  themeChoiceSelected: { borderColor: colors.brandPrimary, backgroundColor: withAlpha(colors.brandPrimary, 0.06) },
  themePreview: { height: 92, flexDirection: "row", overflow: "hidden", borderRadius: radius.sm, borderWidth: 1, padding: 7, gap: 6 },
  previewRail: { width: 15, borderRadius: 5 },
  previewContent: { flex: 1, gap: 6 },
  previewHero: { height: 25, borderRadius: 7 },
  previewRows: { flex: 1, flexDirection: "row", gap: 5 },
  previewCard: { flex: 1, borderRadius: 7 },
  themeChoiceLabel: { minHeight: 28, flexDirection: "row", alignItems: "center", gap: spacing.xs },
  themeChoiceText: { flex: 1, color: colors.onSurfaceSecondary, fontSize: 12, fontWeight: "800" },
  themeChoiceTextSelected: { color: colors.onSurface },
  themeSyncHint: { color: colors.onSurfaceTertiary, fontSize: 10, lineHeight: 15 },
  sectionLabel: {
    color: colors.onSurfaceTertiary,
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 1.5,
    marginTop: spacing.lg,
    marginBottom: spacing.xs,
  },
  iconBtn: {
    width: 36,
    height: 36,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceTertiary,
    alignItems: "center",
    justifyContent: "center",
  },
  modalWrap: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.6)",
    alignItems: "center",
    justifyContent: "center",
    padding: spacing.lg,
  },
  modalCard: {
    width: "100%",
    maxWidth: 400,
    backgroundColor: colors.surfaceSecondary,
    padding: spacing.lg,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    gap: spacing.md,
  },
  modalTitle: { color: colors.onSurface, fontSize: 18, fontWeight: "800" },
  modalDesc: { color: colors.onSurfaceTertiary, fontSize: 14 },
  input: {
    backgroundColor: colors.surfaceTertiary,
    color: colors.onSurface,
    padding: spacing.md,
    borderRadius: radius.md,
    fontSize: 15,
  },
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
