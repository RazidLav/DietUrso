import type { FoodCatalogItem, Recipe, Plan } from "../types/plan";
import { listFoodCatalog, listRecipes, saveFoodCatalog } from "./nutritionStore";
import { listPlans, setActivePlanId, updatePlan } from "./planStore";
import { RECIPES_KEY } from "./storageKeys";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { markLocalChange } from "../cloud/cloudSync";

export async function importBimester(file: File) {
  const bytes = await file.arrayBuffer();
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  const hash = Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, "0")).join("");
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
