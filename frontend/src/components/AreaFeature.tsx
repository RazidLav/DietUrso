import MaterialDesignIcons from "@react-native-vector-icons/material-design-icons";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { colors, withAlpha } from "../theme";

export function AreaFeature({ icon, label, title, detail, action, onPress, accent }: {
  icon: React.ComponentProps<typeof MaterialDesignIcons>["name"];
  label: string; title: string; detail: string; action: string; accent: string; onPress: () => void;
}) {
  return <Pressable accessibilityRole="button" accessibilityLabel={action + ": " + title} onPress={onPress}
    style={({ pressed }) => [styles.feature, pressed && { opacity: 0.8 }]}>
    <View style={[styles.icon, { backgroundColor: withAlpha(accent, 0.24) }]}>
      <MaterialDesignIcons name={icon} color={colors.onSurface} size={31} />
    </View>
    <View style={styles.copy}>
      <Text style={styles.label}>{label}</Text>
      <Text accessibilityRole="header" style={styles.title}>{title}</Text>
      <Text style={styles.detail}>{detail}</Text>
      <View style={styles.action}><Text style={styles.actionText}>{action}  →</Text></View>
    </View>
  </Pressable>;
}

const styles = StyleSheet.create({
  feature: { flexDirection: "row", gap: 16, backgroundColor: colors.surfaceSecondary, padding: 18, borderRadius: 24, borderWidth: 1, borderColor: colors.borderStrong },
  icon: { width: 60, height: 60, borderRadius: 20, alignItems: "center", justifyContent: "center", backgroundColor: colors.surfaceTertiary },
  copy: { flex: 1, minWidth: 0, gap: 6 },
  label: { fontSize: 12, fontWeight: "800", color: colors.brandPrimary },
  title: { fontSize: 24, lineHeight: 29, fontWeight: "800", color: colors.onSurface },
  detail: { fontSize: 14, lineHeight: 20, color: colors.onSurfaceSecondary },
  action: { minHeight: 44, paddingHorizontal: 12, justifyContent: "center", alignSelf: "flex-start", marginTop: 4, backgroundColor: colors.brandPrimary, borderRadius: 14 },
  actionText: { color: colors.onBrandPrimary, fontWeight: "800" },
});
