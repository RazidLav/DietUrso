import type { FoodCatalogItem, Recipe, Plan, MealOption, Food } from "../types/plan";
import { listFoodCatalog, listRecipes, saveFoodCatalog } from "./nutritionStore";
import { listPlans, setActivePlanId, updatePlan } from "./planStore";
import { RECIPES_KEY } from "./storageKeys";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { getCloudStatus, markLocalChange, syncCloudNow } from "../cloud/cloudSync";

export async function importBimester(file: File) {
  const bytes = await file.arrayBuffer();
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  const hash = Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, "0")).join("");
  if (hash === "38437c30c9c3e5ab73be91db67b5d534e1ee29f374d991c11d29ce65f7c10ac7") {
    return mergeBimesterSnacks(JSON.parse(new TextDecoder().decode(bytes)));
  }
  if (hash === "c285d4dd8fa455881e1050d5b6ea3b7dbac0ef2f2aedda6f0d643ce4ed8687f3") {
    return addBimesterCuscuz(JSON.parse(new TextDecoder().decode(bytes)));
  }
  if (hash === "0f132f93018caef60d42d293c7da23e3192e70c0386fb257b27d9e1ef4bbeaa0") {
    return importBimesterDinners(JSON.parse(new TextDecoder().decode(bytes)));
  }
  const v3 = hash === "ba8c1d32def80a089366720e1a4d67b7870aa72392496a8d93825cec28d8a36c";
  if (!v3 && hash !== "3c50b0c8c233bf0cc19b096bef5217d792020356d50beac506fcbb5583a2fe86") {
    throw new Error("Selecione o arquivo convertido do UrsoFit sem alterações.");
  }
  const { plan, catalog, recipes }: { plan: Plan; catalog: FoodCatalogItem[]; recipes: Recipe[] } =
    JSON.parse(new TextDecoder().decode(bytes));
  const exists = (await listPlans()).some(p => p.id === plan.id);
  if (v3 && exists) { await setActivePlanId(plan.id); return "Plano v3 ativado."; }
  if (exists) return "Plano já cadastrado. Alterações preservadas.";
  if (!window.confirm(plan.description + (v3 ? "\n46 opções, 81 alimentos, 25 receitas e 59 dias. Importar e ativar a revisão v3?" : "\n36 opções, 81 alimentos e 25 receitas. Adicionar sem trocar o plano ativo?")) ) return "";
  const foods = await listFoodCatalog(true);
  const saved = await listRecipes(true);
  // A retry after an interrupted import must preserve any existing edits.
  await saveFoodCatalog([...foods, ...catalog.filter(f => !foods.some(x => x.id === f.id))]);
  await AsyncStorage.setItem(RECIPES_KEY, JSON.stringify([...saved, ...recipes.filter(r => !saved.some(x => x.id === r.id))]));
  await markLocalChange();
  await updatePlan(plan);
  if (v3) { await setActivePlanId(plan.id); return "Plano v3 importado e ativado."; }
  return "Plano adicionado. Use Ativar quando quiser iniciar o bimestre.";
}

const v3Id = "junior_jan_fev_2027_revisado_proteinas_v3";

const gramsPerEggUnit = (id?: string) =>
  id === v3Id + "-egg" ? 50 : id === v3Id + "-yolk" ? 18 : undefined;

function eggUnits<T extends { foodId?: string; quantity: number; unit: string }>(item: T): T {
  const grams = gramsPerEggUnit(item.foodId);
  if (!grams || item.unit !== "g" || item.quantity % grams !== 0) return item;
  return { ...item, quantity: item.quantity / grams, unit: "un" };
}

export async function adjustBimesterEggUnits() {
  const plan = (await listPlans()).find(item => item.id === v3Id);
  if (!plan) throw Error("Plano v3 não encontrado.");
  const recipes = await listRecipes(true);
  const revised = recipes.map(recipe => !recipe.id.startsWith(v3Id + "-") ? recipe : {
    ...recipe,
    ingredients: recipe.ingredients.map(ingredient => {
      const next = eggUnits(ingredient);
      if (next === ingredient) return ingredient;
      const food = ingredient.foodSnapshot;
      const factor = gramsPerEggUnit(ingredient.foodId)! / food.referenceQuantity;
      const nutrients = { ...food.nutrients };
      for (const key of Object.keys(nutrients) as (keyof typeof nutrients)[]) {
        const value = nutrients[key];
        if (value != null) nutrients[key] = value * factor;
      }
      return { ...next, foodSnapshot: {
        ...food, referenceUnit: "un" as const, referenceQuantity: 1,
        nutrients,
      } };
    }),
  });
  await AsyncStorage.setItem(RECIPES_KEY, JSON.stringify(revised));
  await updatePlan({ ...plan, meals: plan.meals.map(meal => ({
    ...meal, options: meal.options.map(option => {
      const foods = option.foods.map(eggUnits);
      const name = option.name.replace(/(ovos?) \(100 g\)/g, "$1");
      const notes = option.notes?.replace(/(ovos?) \(100 g\)/g, "$1")
        .replace(" e os ovos sem casca antes de cozinhar", "");
      return { ...option, name, notes, foods };
    }),
  })) });
  return "Ovos e gemas atualizados para unidades no plano v3.";
}

async function mergeBimesterSnacks({ options, extras }: { options: MealOption[]; extras: { id: string; foods: Food[] }[] }) {
  const plan = (await listPlans()).find(item => item.id === v3Id);
  if (!plan) throw Error("Plano v3 não encontrado.");
  const snackId = v3Id + "-afternoon_snack";
  if (!plan.meals.some(meal => meal.id === snackId)) throw Error("Lanche da tarde do v3 não encontrado.");
  if (!window.confirm("Acrescentar os dois lanches e o YoBem opcional ao plano v3?")) return "";
  await updatePlan({ ...plan, updatedAt: new Date().toISOString(), meals: plan.meals.map(meal => {
    if (meal.id !== snackId) return meal;
    const existing = meal.options.map(option => {
      const extra = extras.find(item => item.id === option.id);
      if (!extra) return option;
      const optionalFoods = option.optionalFoods ?? [];
      return { ...option, optionalFoods: [...optionalFoods, ...extra.foods.filter(food => !optionalFoods.some(saved => saved.id === food.id))] };
    });
    return { ...meal, options: [...existing, ...options.filter(option => !existing.some(saved => saved.id === option.id))] };
  }) });
  return "Dois novos lanches e YoBem opcional atualizados no v3.";
}

async function addBimesterCuscuz(additions: { slot: string; option: MealOption }[]) {
  const plan = (await listPlans()).find(item => item.id === v3Id);
  if (!plan || !additions.every(({ slot }) => plan.meals.some(meal => meal.id === v3Id + "-" + slot))) {
    throw Error("Refeições do plano v3 não encontradas.");
  }
  if (!window.confirm("Acrescentar as sete opções de cuscuz ao plano v3?")) return "";
  await updatePlan({ ...plan, updatedAt: new Date().toISOString(), meals: plan.meals.map(meal => {
    const missing = additions.filter(({ slot, option }) =>
      meal.id === v3Id + "-" + slot && !meal.options.some(existing => existing.id === option.id));
    return missing.length ? { ...meal, options: [...meal.options, ...missing.map(item => item.option)] } : meal;
  }) });
  return "Opções de cuscuz adicionadas ao v3.";
}

async function importBimesterDinners({ additions, recipe, catalog }: {
  additions: { slot: string; option: MealOption }[]; recipe: Recipe; catalog: FoodCatalogItem[];
}) {
  const plan = (await listPlans()).find(item => item.id === v3Id);
  if (!plan || !additions.every(({ slot }) => plan.meals.some(meal => meal.id === v3Id + "-" + slot))) {
    throw Error("Refeições do plano v3 não encontradas.");
  }
  if (!window.confirm("Acrescentar os três jantares novos, a receita de hambúrguer e as opções de cuscuz que estiverem faltando?")) return "";

  const savedFoods = await listFoodCatalog(true);
  const missingFoods = catalog.filter(food => !savedFoods.some(saved => saved.id === food.id));
  if (missingFoods.length) await saveFoodCatalog([...savedFoods, ...missingFoods]);
  const recipes = await listRecipes(true);
  if (!recipes.some(saved => saved.id === recipe.id)) {
    await AsyncStorage.setItem(RECIPES_KEY, JSON.stringify([...recipes, recipe]));
  }
  const meals = plan.meals.map(meal => {
    const missing = additions.filter(({ slot, option }) =>
      meal.id === v3Id + "-" + slot && !meal.options.some(existing => existing.id === option.id));
    return missing.length ? { ...meal, options: [...meal.options, ...missing.map(item => item.option)] } : meal;
  });
  await updatePlan({ ...plan, updatedAt: new Date().toISOString(), meals });
  if (getCloudStatus().authenticated) {
    try { await syncCloudNow(); } catch { return "Jantares e cuscuz salvos neste aparelho. Sincronização pendente."; }
    if (getCloudStatus().phase !== "synced") return "Jantares e cuscuz salvos neste aparelho. Sincronização pendente.";
  }
  return "Jantares e cuscuz atualizados no v3.";
}
