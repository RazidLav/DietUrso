import { INITIAL_PLAN } from "./data/dietData";
import type { Food, Plan } from "./types/plan";
import { GLOBAL_EXERCISES } from "./training/catalog";
import type { ActivityType, TrainingPlan, WorkoutPrescription } from "./training/types";

// Adult Compendium 2024, https://pacompendium.com/
export const activities = [
  ["Caminhada moderada", "cardio", 3.8, "17190"],
  ["Corrida · trote", "running", 7.5, "12020"],
  ["Bike de lazer", "cycling", 4, "01010"],
  ["Musculação", "strength", 3.5, "02054"],
  ["Pilates", "pilates", 2.8, "02105"],
  ["Jiu-jítsu · prática leve", "jiu_jitsu", 5.3, "15425"],
  ["Muay Thai · prática leve", "muay_thai", 5.3, "15425"],
  ["Corrida e caminhada", "running", 6, "12010"],
] as const;
export const days = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
export type Slot = { activity: number; days: number[]; time: string; minutes: string };
export const validTime = (t: string) => /^([01]\d|2[0-3]):[0-5]\d$/.test(t);
const minute = (t: string) => Number(t.slice(0,2))*60 + Number(t.slice(3));
export const estimate = (slot: Slot, kg: number) => activities[slot.activity][2]*kg*Number(slot.minutes)/60;
export function scheduleError(slots: Slot[]) {
  if (!slots.length) return "Adicione pelo menos uma atividade.";
  for (const s of slots) {
    if (!activities[s.activity] || !s.days.length) return "Escolha os dias de cada atividade.";
    if (!validTime(s.time)) return "Use o formato 07:30 nos horários.";
    if (!/^\d{1,3}$/.test(s.minutes) || +s.minutes < 1 || minute(s.time)+Number(s.minutes)>1440)
      return "Informe minutos inteiros e termine a sessão até meia-noite.";
    if (s.activity === 7 && +s.minutes >= 40) return "Para esse modelo misto, use menos de 40 minutos ou separe trote e caminhada.";
    if (s.activity === 3 && +s.minutes < 15) return "Reserve ao menos 15 min para o modelo de musculação.";
  }
  for (const [day, label] of days.entries()) {
    const list = slots.filter(s=>s.days.includes(day)).sort((a,b)=>a.time.localeCompare(b.time));
    if (list.some((s,i)=>i>0 && minute(s.time)<minute(list[i-1].time)+Number(list[i-1].minutes)))
      return label + " tem atividades no mesmo horário. Ajuste o início ou a duração.";
  }
  return "";
}

export function prescription(s: Slot, id: string): WorkoutPrescription {
  const [name,activityType] = activities[s.activity];
  const mins = Number(s.minutes);
  const block = { id: id+"-b", phase: "work" as const, name, durationSeconds: mins*60, order: 0 };
  if (activityType === "running") return { activityType, running: { kind: s.activity === 7 ? "interval" : "easy", plannedDurationMinutes: mins,
    blocks: s.activity === 7 ? [
      { ...block, name:"Caminhada", durationSeconds:Math.ceil(mins*60*0.75) },
      { ...block, id:id+"-j", name:"Trote", durationSeconds:Math.floor(mins*60*0.25), order:1 },
    ] : [block] } };
  if (activityType === "cycling") return {activityType,cycling:{kind:"road",plannedDurationMinutes:mins,blocks:[block]}};
  if (activityType === "strength") {
    const exercises = GLOBAL_EXERCISES.filter(x=>x.activityType==="strength").slice(0,3);
    return {activityType,strength:{exercises:exercises.map((e,order)=>({
      id:id+"-e"+order, exerciseId:e.id, exerciseSnapshot:{id:e.id,name:e.name,primaryMuscle:e.primaryMuscle,equipment:e.equipment,laterality:e.laterality,instructions:e.instructions},
      order, sets:Array.from({length:mins>=30?2:1},(_,i)=>({id:id+"-s"+order+"-"+i,kind:"working" as const,
        plannedRepMin:8,plannedRepMax:12,loadUnit:"kg" as const,technique:"normal" as const,toFailure:false}))
    }))}};
  }
  return { activityType,custom:{fields:[{id:id+"-duration",label:"Duração planejada",value:mins+" min"}]}};
}

export function workout(slots: Slot[], id: string, now: string, start: string): TrainingPlan {
  const problem=scheduleError(slots);
  if(problem) throw Error(problem);
  return { id,name:"Minha semana · "+start.split("-").reverse().join("/"),createdAt:now,updatedAt:now,repeatWeekly:true,validFrom:start,
    days:days.map((_,weekday)=>({weekday,items:slots.filter(s=>s.days.includes(weekday)).sort((a,b)=>a.time.localeCompare(b.time)).map((s,order)=>{
      const key=id+"-"+weekday+"-"+order;
      const [name,activityType]=activities[s.activity];
      return {id:key,activityType:activityType as ActivityType,name,order,scheduledTime:s.time,estimatedDurationMinutes:Number(s.minutes),prescription:prescription(s,key)};
    })})) };
}

export const groups = [
  ["Bases", "Arroz cozido","Cuscuz cozido","Batata-doce","Macarrão SECO"],
  ["Proteínas", "Frango cozido","Ovo","Patinho moído PRONTO","Feijão"],
  ["Vegetais", "Verduras e legumes","Salada","Tomate e folhas"],
  ["Café e lanches", "Pão francês","Aveia","Goma de tapioca","Cuscuz cozido"],
  ["Complementos", "Iogurte natural desnatado","Ovo","Leite desnatado","Frango cozido"],
  ["Frutas", "Banana-prata","Mamão","Melancia","Abacate"],
  ["Extras opcionais","Azeite","Amendoim"],
];
const source = INITIAL_PLAN.meals.flatMap(m=>m.options.flatMap(o=>o.foods));
export const pantry: Record<string,Food> = {};
for (const food of source) {
  if (food.kcal && (!pantry[food.name] || food.quantity > pantry[food.name].quantity)) pantry[food.name]=food;
}
export const templates = [
  ["Café da manhã","cafe","07:30"],["Lanche da manhã","lanche","10:00"],["Almoço","almoco","12:30"],
  ["Lanche da tarde","lanche","16:00"],["Jantar","jantar","19:30"],["Ceia","ceia","21:30"]
];
export const menus:Record<number,number[]>={2:[2,4],3:[0,2,4],4:[0,2,3,4],5:[0,1,2,3,4],6:[0,1,2,3,4,5]};
export type Picks = string[][];
export type Portions = Record<string,string>;
export const quantity = (value:string) => Number(value.trim().replace(",","."));
export function menuError(count:number, times:string[], picks:Picks) {
  const slots=menus[count];
  if(!slots || slots.some((k,i)=>!validTime(times[k]) || (i>0 && times[k]<=times[slots[i-1]]))) return "Confira os horários das refeições em ordem crescente, no formato 07:30.";
  for(let i=0;i<(count===2?3:6);i++) {
    if (picks[i]?.length>(i<3?2:count-2)) return "Reduza as escolhas em "+groups[i][0]+" para caber nas refeições.";
    if (!picks[i]?.length || picks[i].some(n=>!pantry[n] || !groups[i].slice(1).includes(n))) return "Selecione pelo menos um item em "+groups[i][0]+".";
  }
  return "";
}
export function menu(count:number,times:string[],picks:Picks,portions:Portions,id:string,now:string):Plan {
  const error=menuError(count,times,picks);
  if(error) throw Error(error);
  const meals=menus[count].map((slot,order)=>{
    const [name,type]=templates[slot];
    const main=slot===2||slot===4;
    const turn=main?(slot===2?0:1):menus[count].filter(k=>k!==2&&k!==4).indexOf(slot);
    const names=(main?[0,1,2]:[3,4,5]).map(i=>picks[i][turn%picks[i].length]);
    const extra=main?"Azeite":"Amendoim";
    if(picks[6]?.includes(extra))names.push(extra);
    const key=id+"-m"+slot;
    const foods=names.map((n,i)=>{
      const f=pantry[n], foodId=key+"-"+i;
      const raw=portions[foodId]??String(f.quantity);
      const q=/^\d+([.,]\d+)?$/.test(raw.trim())?quantity(raw):NaN;
      if(!(q>0 && q<=5000) || (f.unit==="un"&&!Number.isInteger(q))) throw Error("Revise a quantidade de "+n+" em "+name+".");
      const scale=(v?:number|null)=>v==null?null:v*q/f.quantity;
      return {id:foodId,name:n,quantity:q,unit:f.unit,kcal:scale(f.kcal),protein:scale(f.protein),carbs:scale(f.carbs),fats:scale(f.fats),fiber:scale(f.fiber),sodium:scale(f.sodium),substitutions:[]};
    });
    return {id:key,name,type,order,suggestedTime:times[slot],daysOfWeek:[0,1,2,3,4,5,6],
      options:[{id:key+"-opt",name:names.join(" + "),foods}]};
  });
  return {id,name:"Meu cardápio · "+count+" refeições",description:"Modelo diário editável com os alimentos selecionados.",archived:false,createdAt:now,updatedAt:now,meals};
}
export const routineGoals = {
  loss: { label: "Emagrecer", detail: "Caminhadas e força na semana. Nas refeições principais, destaque para legumes e verduras." },
  muscle: { label: "Ganhar massa", detail: "Mais dias de musculação e refeições principais com porções maiores de proteína e base." },
  maintain: { label: "Manter o peso", detail: "Força e caminhada, com porções de referência do catálogo." },
  endurance: { label: "Melhorar o condicionamento", detail: "Mais sessões aeróbicas e dois dias de musculação." },
} as const;
export type RoutineGoal = keyof typeof routineGoals;

export function suggestedWeek(goal: RoutineGoal): Slot[] {
  const strength: Slot = { activity: 3, days: goal === "muscle" ? [1, 3, 5] : [1, 4], time: "07:00", minutes: goal === "muscle" ? "40" : "30" };
  const walking: Slot = { activity: 0, days: goal === "endurance" ? [2, 3, 5, 6, 0] : goal === "loss" ? [2, 3, 5] : [2, 6], time: "07:00", minutes: "30" };
  return [strength, walking];
}

export function suggestedIngredients(goal: RoutineGoal, count: number): Picks {
  const picks = [
    ["Arroz cozido", "Batata-doce"],
    goal === "muscle" ? ["Frango cozido", "Patinho moído PRONTO"] : ["Frango cozido", "Feijão"],
    ["Verduras e legumes", "Salada"],
    ["Aveia", "Cuscuz cozido", "Pão francês"],
    ["Iogurte natural desnatado", "Ovo", "Leite desnatado"],
    ["Banana-prata", "Mamão", "Melancia"],
    [],
  ];
  return picks.map((group, index) => index >= 3 && index < 6 ? group.slice(0, count - 2) : group);
}

export function suggestedPortions(plan: Plan, goal: RoutineGoal): Portions {
  const portions: Portions = {};
  for (const meal of plan.meals) {
    if (meal.type !== "almoco" && meal.type !== "jantar") continue;
    const [base, protein, vegetables] = meal.options[0].foods;
    if (goal === "loss") {
      portions[vegetables.id] = String(Math.round(vegetables.quantity * 1.25));
      portions[base.id] = String(Math.round(base.quantity * 0.85));
    }
    if (goal === "muscle") {
      for (const food of [base, protein]) {
        if (food.unit === "g") portions[food.id] = String(Math.round(food.quantity * 1.25));
      }
    }
  }
  return portions;
}
