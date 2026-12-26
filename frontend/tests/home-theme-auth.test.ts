import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { sanitizeThemePreference } from "../src/store/themeStore";
import { themeKeys, themeNames, themeCssVariables, themePalettes, withAlpha } from "../src/theme";

const source = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

test("Todos os temas expõem o mesmo conjunto de tokens semânticos", () => {
  assert.deepEqual(Object.keys(themePalettes.emo).sort(), Object.keys(themePalettes.gratiluz).sort());
  assert.equal(themeKeys.length, 8);
  for (const theme of themeKeys) {
    assert.equal(sanitizeThemePreference(theme), theme);
    assert.ok(themeNames[theme]);
    assert.deepEqual(Object.keys(themePalettes[theme]).sort(), Object.keys(themePalettes.emo).sort());
    const variables = themeCssVariables(theme);
    assert.equal(variables["--uf-surface"], themePalettes[theme].surface);
    assert.equal(variables["--uf-brand-primary"], themePalettes[theme].brandPrimary);
    assert.ok(themePalettes[theme].focusRing);
  }
});

test("preferência inválida volta com segurança ao tema Emo", () => {
  assert.equal(sanitizeThemePreference("emo"), "emo");
  assert.equal(sanitizeThemePreference("gratiluz"), "gratiluz");
  assert.equal(sanitizeThemePreference("qualquer"), "emo");
  assert.equal(withAlpha("#B7FF2A", 0.5), "#B7FF2A80");
  assert.match(withAlpha("var(--uf-brand-primary)", 0.5), /color-mix/);
});

test("tema é aplicado antes da hidratação para evitar clarão", () => {
  const html = source("app/+html.tsx");
  const publicHtml = source("public/index.html");
  const css = source("public/global.css");
  assert.match(html, /localStorage\.getItem\('urso:themePreference'\)/);
  assert.match(html, /dataset\.ursoTheme/);
  assert.match(publicHtml, /localStorage\.getItem\("urso:themePreference"\)/);
  assert.match(publicHtml, /document\.documentElement\.dataset\.ursoTheme = theme/);
  assert.match(css, /data-urso-theme="emo"/);
  assert.match(css, /data-urso-theme="gratiluz"/);
});

test("tema usa o snapshot existente e não cria sistema paralelo de banco", () => {
  const sync = source("src/cloud/cloudSync.ts");
  assert.match(sync, /version: 9/);
  assert.match(sync, /themePreference/);
  assert.match(sync, /profileState/);
  assert.match(sync, /applyRemoteThemePreference/);
  assert.doesNotMatch(sync, /from\(["']user_theme/);
});

test("boas-vindas separa cadastro e login e mantém uso local", () => {
  const welcome = source("app/boas-vindas.tsx");
  assert.match(welcome, /welcome-signup-btn/);
  assert.match(welcome, /welcome-login-btn/);
  assert.match(welcome, /onboarding-skip-btn/);
  assert.match(welcome, /mascot-whey\.jpg/);
});

test("autenticação oferece senha visível, recuperação e reenvio", () => {
  const account = source("app/conta.tsx");
  assert.match(account, /account-password-toggle/);
  assert.match(account, /auth-forgot-link/);
  assert.match(account, /auth-resend-link/);
  assert.match(account, /submitLock/);
});

test("sessão autenticada é resolvida antes da tela de boas-vindas", () => {
  const index = source("app/index.tsx");
  assert.match(index, /status\.authenticated/);
  assert.match(index, /status\.phase === "initializing"/);
  assert.match(index, /subscribeCloudStatus/);
});

test("Home prioriza o dia atual sem calendário redundante e mantém falhas independentes por domínio", () => {
  const home = source("app/(tabs)/index.tsx");
  assert.doesNotMatch(home, /home-week-selector/);
  assert.match(home, /<AreaDashboardHeader/);
  assert.match(home, /title="UrsoFit"/);
  assert.match(home, /Promise\.allSettled/);
  assert.match(home, /SectionKey = "diet" \| "water" \| "training" \| "game"/);
  assert.match(home, /TrainingSummaryCard/);
  assert.match(home, /WaterCard/);
  assert.match(home, /GamificationSummaryCard/);
});

test("Dieta, Hidratação e Treino compartilham cabeçalho, ações superiores e histórico próprio", () => {
  const areaDashboard = source("src/components/AreaDashboard.tsx");
  assert.match(areaDashboard, /export function AreaDashboardHeader/);
  assert.match(areaDashboard, /export function DashboardTile/);
  assert.match(areaDashboard, /settingsIcon = "tune-variant"/);
  assert.match(areaDashboard, /testID="area-dashboard-add"/);
  for (const path of ["app/(tabs)/alimentacao.tsx", "app/hidratacao.tsx", "app/treinos.tsx"]) {
    const screen = source(path);
    assert.match(screen, /<AreaDashboardHeader/);
    assert.match(screen, /<DashboardTile/);
    assert.match(screen, /label="Histórico/);
  }
});

test("Home organiza o dia em destaques, progresso e linha do tempo acionável", () => {
  const home = source("app/(tabs)/index.tsx");
  assert.match(home, /PLANO DO DIA/);
  assert.match(home, /MOVIMENTO DO DIA/);
  assert.match(home, /O que temos pra hoje/);
  assert.match(home, /type TimelineItem/);
  assert.match(home, /TimelineRow/);
  assert.match(home, /dailyProgressCard/);
  assert.match(home, /item\.onToggle \?\? item\.onPress/);
  assert.match(home, /resolveCurrentTimelineId\(timelineItems, today, clockNow\)/);
  assert.match(home, /prioritizeCurrentTimelineItem\(timelineItems, currentTimelineId\)/);
  assert.match(home, /exercise\.exerciseSnapshot\.name/);
  assert.ok(home.includes("setTimeout(tick, 60_000 - now.getTime() % 60_000)"));
  assert.doesNotMatch(home, /Refeições do dia/);
});

test("Aparência oferece seleção acessível dos dois temas", () => {
  const settings = source("app/(tabs)/ajustes.tsx");
  assert.match(settings, /appearance-settings/);
  assert.match(settings, /theme-choice-\$\{theme\}/);
  assert.match(settings, /accessibilityRole="radio"/);
  assert.equal(themeNames.emo, "Emo");
  assert.equal(themeNames.gratiluz, "Gratiluz");
  assert.match(settings, /themeKeys.map/);
});

test("A primeira pintura usa as mesmas cores e temas do app", () => {
  const css = source("public/global.css");
  for (const key of themeKeys) {
    const block = css.split(':root[data-urso-theme="' + key + '"] {')[1].split("}")[0];
    for (const [name, value] of Object.entries(themeCssVariables(key))) {
      assert.ok(block.includes(name + ": " + value + ";"), key + " " + name);
    }
    for (const path of ["public/index.html", "app/+html.tsx"]) {
      assert.ok(source(path).includes(JSON.stringify(themeKeys)));
    }
  }
});

test("Texto e botões principais mantêm contraste nos oito temas", () => {
  const light = (hex: string) => {
    const rgb = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255)
      .map(n => n <= 0.04045 ? n / 12.92 : ((n + 0.055) / 1.055) ** 2.4);
    return 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2];
  };
  for (const key of themeKeys) {
    const p = themePalettes[key];
    for (const [bg, fg] of [[p.surface, p.onSurface], [p.surfaceSecondary, p.onSurfaceSecondary],
      [p.surface, p.onSurfaceTertiary], [p.brandPrimary, p.onBrandPrimary], [p.brandSecondary, p.onBrandSecondary],
      [p.brandTertiary, p.onBrandTertiary]]) {
      const a = light(bg), b = light(fg);
      assert.ok((Math.max(a,b)+0.05)/(Math.min(a,b)+0.05) >= 4.5, key + " " + bg + " " + fg);
    }
  }
});
