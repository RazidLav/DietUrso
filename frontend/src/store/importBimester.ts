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
