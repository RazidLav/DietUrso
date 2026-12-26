import type { FoodCatalogItem, Recipe, Plan } from "../types/plan";
import { listFoodCatalog, listRecipes, saveFoodCatalog } from "./nutritionStore";
import { listPlans, updatePlan } from "./planStore";
import { RECIPES_KEY } from "./storageKeys";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { markLocalChange } from "../cloud/cloudSync";

export async function importBimester(file: File) {
  const bytes = await file.arrayBuffer();
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  const hash = Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, "0")).join("");
  if (hash !== "3c50b0c8c233bf0cc19b096bef5217d792020356d50beac506fcbb5583a2fe86") {
    throw new Error("Selecione o arquivo convertido UrsoFit-2027.json sem alterações.");
  }
  const { plan, catalog, recipes }: { plan: Plan; catalog: FoodCatalogItem[]; recipes: Recipe[] } =
    JSON.parse(new TextDecoder().decode(bytes));
  if ((await listPlans()).some(p => p.id === plan.id)) return "Plano já cadastrado. Alterações preservadas.";
  if (!window.confirm(plan.description + "\n36 opções, 81 alimentos e 25 receitas. Adicionar sem trocar o plano ativo?")) return "";
  const foods = await listFoodCatalog(true);
  const saved = await listRecipes(true);
  // A retry after an interrupted import must preserve any existing edits.
  await saveFoodCatalog([...foods, ...catalog.filter(f => !foods.some(x => x.id === f.id))]);
  await AsyncStorage.setItem(RECIPES_KEY, JSON.stringify([...saved, ...recipes.filter(r => !saved.some(x => x.id === r.id))]));
  await markLocalChange();
  await updatePlan(plan);
  return "Plano adicionado. Use Ativar quando quiser iniciar o bimestre.";
}
