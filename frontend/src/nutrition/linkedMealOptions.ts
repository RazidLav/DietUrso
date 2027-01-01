import type { Food, MealOption } from "../types/plan";

const prefix = "junior_jan_fev_2027_revisado_proteinas_v3-";
const proteins = ["chicken", "beef", "fish", "pork_raw", "egg", "R03", "R13"];
const cheese = ["req", "mozz"];
const families = [
  { ids: ["A1","A2","A3","A5","A6","A7","A8"], anchor: proteins },
  { ids: ["J1","J2","J3","J5","J6","J7","J8"], anchor: proteins },
  { ids: ["C2","C2P","C2M","C2PM"], anchor: ["chicken", "beef"], second: cheese },
  { ids: ["J-CUSCUZ","J2P","J2M","J2PM"], anchor: ["chicken", "beef"], second: cheese },
  { ids: ["L1","L2"], anchor: ["whey_s","milkpowder"] },
];

const ingredientKey = (food: Food) => (food.foodId ?? food.recipeId ?? "").replace(prefix, "");

export function linkedMealOptions(options: MealOption[], current?: MealOption) {
  const available = families.filter(family => options.some(option => option.id === prefix + family.ids[0]));
  const family = available.find(group => group.ids.some(id => prefix + id === current?.id));
  const topLevel = options.filter(option => !available.some(group => group.ids.slice(1).some(id => prefix + id === option.id)));

  function alternatives(food: Food) {
    if (!current || !family) return [];
    const match = (option: MealOption, keys: string[]) => option.foods.find(item => keys.includes(ingredientKey(item)));
    const anchor = match(current, family.anchor);
    const second = family.second && match(current, family.second);
    // Show the combined recipe as two independent controls, keeping the other choice fixed.
    if (food.id === second?.id && family.second && anchor) {
      return options.filter(option => option.id !== current.id && family.ids.some(id => option.id === prefix + id)
        && ingredientKey(match(option, family.anchor) ?? anchor) === ingredientKey(anchor));
    }
    if (food.id !== anchor?.id) return [];
    return options.filter(option => option.id !== current.id && family.ids.some(id => option.id === prefix + id)
      && (!second || !family.second || ingredientKey(match(option, family.second) ?? second) === ingredientKey(second)));
  }

  return { topLevel, alternatives, selectedTopLevelId: family ? prefix + family.ids[0] : current?.id };
}
