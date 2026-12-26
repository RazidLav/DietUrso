import MaterialDesignIcons from "@react-native-vector-icons/material-design-icons";
import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useAppTheme } from "./ThemeProvider";
import { isDarkTheme, withAlpha } from "../theme";
import { addDays, localDate } from "../training/calculations";
import type { TrainingState } from "../training/types";
import type { GamificationSummary } from "../gamification/types";
import type { HydrationSummary } from "../hydration/types";

export type WidgetKey = "diet" | "water" | "training" | "game";
type Props = {
  date: string;
  kcal: number;
  goal?: number;
  water: HydrationSummary | null;
  training: TrainingState | null;
  game: GamificationSummary | null;
  errors: Record<WidgetKey, string | null | undefined>;
  selected: WidgetKey | null;
  select: (key: WidgetKey | null) => void;
  addWater: () => void;
  saving: boolean;
};

const number = (n: number) => Math.round(n).toLocaleString("pt-BR");

function Ring({ fraction, color }: { fraction: number; color: string }) {
  const amount = Math.max(0, Math.min(1, fraction));
  return <View style={styles.ring}>
    <View style={[styles.track, { borderColor: withAlpha(color, 0.16) }]} />
    {[0, 1].map(side => {
      const half = Math.min(1, Math.max(0, amount * 2 - side));
      if (!half) return null;
      return <View key={side} style={[styles.clip, { left: side ? 0 : 22 }]}>
        <View style={[styles.track, {
          left: side ? 0 : -22, borderTopColor: color, borderRightColor: color,
          transform: [{ rotate: (side * 180 - 135 + half * 180) + "deg" }],
        }]} />
      </View>;
    })}
    {amount > 0 && [0, amount].map((point, i) =>
      <View key={i} style={[styles.capAxis, { transform: [{ rotate: (point * 360) + "deg" }] }]}>
        <View style={[styles.cap, { backgroundColor: color }]} />
      </View>)}
  </View>;
}

function WeekChart({ values, color, line }: { values: number[]; color: string; line: boolean }) {
  const low = line ? Math.min(...values) : 0;
  const range = Math.max(1, Math.max(...values) - low);
  const heights = values.map(v => 3 + 30 * (v - low) / range);
  if (!line) return <View style={styles.bars}>{heights.map((height, i) =>
    <View key={i} style={{ height, width: 4, borderRadius: 2, backgroundColor: color, opacity: !values[i] ? 0.2 : i === 6 ? 1 : 0.48 }} />)}
  </View>;
  return <View style={styles.bars}>
    {heights.slice(1).map((h, i) => {
      const delta = h - heights[i];
      const length = Math.hypot(7, delta) + 1;
      return <View key={i} style={{ position: "absolute", height: 2.5, width: length, borderRadius: 2,
        left: 7 * i + 4.5 - length / 2, bottom: h - delta / 2 - 1.25, backgroundColor: color,
        transform: [{ rotate: Math.atan2(-delta, 7) + "rad" }] }} />;
    })}
    <View style={{ position: "absolute", right: -1, bottom: heights[6] - 3, backgroundColor: color, width: 6, height: 6, borderRadius: 3 }} />
  </View>;
}

export default function HomeWidgets(props: Props) {
  const { palette, preference } = useAppTheme();
  const dark = isDarkTheme(preference);
  const { date, training, water, game, goal } = props;
  const { minutes, trophies } = React.useMemo(() => {
    const dates = Array.from({ length: 7 }, (_, i) => addDays(date, i - 6));
    const minutes = dates.map(() => 0);
    for (const session of training?.sessions ?? []) {
      const i = dates.indexOf(session.date);
      if (i >= 0 && (session.status === "completed" || session.status === "partial")) minutes[i] += session.durationMinutes ?? 0;
    }
    const earned = Object.values(game?.state.unlockedAt ?? {}).map(stamp => localDate(new Date(stamp)));
    const trophies = dates.map(day => earned.filter(when => when <= day).length);
    return { minutes, trophies };
  }, [training, game, date]);

  function tile(key: WidgetKey, title: string, icon: React.ComponentProps<typeof MaterialDesignIcons>["name"],
    value: string, unit: string, hint: string, color: string, chart: React.ReactNode) {
    const active = props.selected === key;
    const failed = !!props.errors[key];
    return <View style={[styles.tile, { backgroundColor: withAlpha(color, dark ? 0.115 : preference === "pastel" ? 0.12 : 0.075),
      borderColor: active ? color : "transparent" }]}>
      <Pressable accessibilityRole="button" accessibilityState={{ expanded: active }}
        accessibilityLabel={failed ? title + " indisponível" : [title, value, unit, hint].join(" ")}
        accessibilityHint="Mostrar ou ocultar detalhes" onPress={() => props.select(active ? null : key)}
        style={({ pressed }) => [styles.body, pressed && { opacity: 0.72 }]}>
        <View style={styles.heading}>
          <MaterialDesignIcons name={icon} size={20} color={color} />
          <Text style={[styles.title, { color: palette.onSurface }]}>{title}</Text>
        </View>
        <View style={styles.measure}>
          <View style={styles.copy}>
            <Text numberOfLines={1} adjustsFontSizeToFit style={[styles.value, { color: palette.onSurface }]}>{failed ? "—" : value}</Text>
            <Text style={[styles.unit, { color: palette.onSurfaceSecondary }]}>{failed ? "Indisponível" : unit}</Text>
          </View>
          {!failed && chart}
        </View>
        {key !== "water" || failed ? <Text style={[styles.hint, { color: palette.onSurfaceSecondary }]}>{failed ? "Toque para ver detalhes" : hint}</Text> : null}
      </Pressable>
      {key === "water" && !failed && <Pressable accessibilityRole="button" accessibilityLabel="Adicionar 250 ml"
        disabled={props.saving || !water} onPress={props.addWater} testID="widget-water-add"
        style={({ pressed }) => [styles.quick, { opacity: pressed || props.saving ? 0.6 : 1 }]}>
        <Text style={[styles.quickText, { color, backgroundColor: withAlpha(color, 0.1) }]}>{props.saving ? "Salvando…" : "+ 250 ml"}</Text>
      </Pressable>}
    </View>;
  }

  const accents = {
    emo: ["#FF8658","#48C8FA","#FFC354","#78D898"],
    gratiluz: ["#C44716","#0079AC","#A85E00","#218149"],
    colorido: ["#DA4028","#0072AC","#7D38C6","#08745F"],
    nebulosa: ["#F0A2EB","#80C8FF","#C4A3FF","#9EADFF"],
    neon: ["#C3FA5B","#4DEDD6","#39FF79","#A0EDB8"],
    pastel: ["#AC4559","#4468AC","#88609E","#287867"],
    oceano: ["#FFAD82","#69CCFF","#4CE0DE","#82E6BE"],
    terracota: ["#A83C24","#346A65","#975516","#646A28"],
  };
  const [fire, blue, amber, green] = accents[preference];
  return <View style={styles.grid} testID="home-widgets">
    <View style={styles.row}>
      {tile("diet", "Calorias", "fire", number(props.kcal), "kcal", goal ? "Meta de " + number(goal) + " kcal" : "Sem meta", fire,
        goal ? <Ring color={fire} fraction={props.kcal / goal} /> : null)}
      {tile("water", "Água", "water", water ? number(water.consumedMl) : "—",
        water ? "de " + number(water.goalMl) + " ml" : "ml", "", blue,
        water && <Ring color={blue} fraction={water.percentage / 100} />)}
    </View>
    <View style={styles.row}>
      {tile("training", "Treino", "dumbbell", training ? number(minutes[6]) : "—", "min hoje", "Últimos 7 dias", amber,
        <WeekChart values={minutes} color={amber} line={false} />)}
      {tile("game", "Conquistas", "trophy-outline", game ? number(game.unlockedCount) : "—",
        game ? "de " + number(game.totalAchievements) : "troféus", "Evolução em 7 dias", green,
        <WeekChart values={trophies} color={green} line />)}
    </View>
  </View>;
}

const styles = StyleSheet.create({
  grid: { gap: 12 },
  row: { flexDirection: "row", gap: 12 },
  tile: { minWidth: 0, flex: 1, borderRadius: 24, borderWidth: 1.5, overflow: "hidden" },
  body: { flexGrow: 1, minHeight: 112, paddingHorizontal: 12, paddingTop: 14, gap: 15, justifyContent: "space-between" },
  heading: { flexDirection: "row", alignItems: "center", gap: 5 },
  title: { fontSize: 15, fontWeight: "600", letterSpacing: -0.4, flexShrink: 1 },
  measure: { flexDirection: "row", alignItems: "center", gap: 4 },
  copy: { flex: 1, minWidth: 0 },
  value: { fontWeight: "700", fontSize: 24, letterSpacing: -0.8 },
  unit: { fontSize: 12, marginTop: 1 },
  hint: { fontSize: 11, lineHeight: 15, paddingBottom: 14 },
  quick: { minHeight: 44, justifyContent: "center", alignItems: "flex-start", paddingHorizontal: 12 },
  quickText: { fontSize: 12, fontWeight: "700", paddingHorizontal: 10, paddingVertical: 5, borderRadius: 15 },
  ring: { width: 44, height: 44, alignItems: "center" },
  clip: { position: "absolute", width: 22, height: 44, overflow: "hidden" },
  track: { position: "absolute", width: 44, height: 44, borderRadius: 22, borderWidth: 5, borderColor: "transparent" },
  capAxis: { position: "absolute", height: 44, width: 5 },
  cap: { width: 5, height: 5, borderRadius: 3 },
  bars: { width: 44, height: 40, flexDirection: "row", justifyContent: "space-between", alignItems: "flex-end" },
});

