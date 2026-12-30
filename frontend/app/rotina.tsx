import React, { useEffect, useRef, useState } from "react";
import { Linking, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { useRouter, useLocalSearchParams } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { colors, withAlpha } from "../src/theme";
import { getProfileState } from "../src/profile/store";
import { getCloudStatus, subscribeCloudStatus } from "../src/cloud/cloudSync";
import { localDate, uid } from "../src/training/calculations";
import { saveGeneratedWorkout } from "../src/store/trainingStore";
import { updatePlan } from "../src/store/planStore";
import { activities, days, estimate, groups, menu, menuError, menus, pantry, prescription, quantity, scheduleError, templates, workout, type Slot, type Portions, routineGoals, suggestedWeek, suggestedIngredients, suggestedPortions, type RoutineGoal } from "../src/routine";
import type { Plan } from "../src/types/plan";

function Button({label,press,primary=false,active,disabled=false}:{label:string;press:()=>void;primary?:boolean;active?:boolean;disabled?:boolean}){
  const filled=primary||active;
  return <Pressable accessibilityRole={active===undefined?"button":"checkbox"} accessibilityState={{checked:active,disabled}} disabled={disabled} onPress={press}
    style={({pressed})=>[s.button,filled&&s.filled,(pressed||disabled)&&{opacity:0.6}]}>
    <Text style={[s.btnText,filled&&{color:colors.onBrandPrimary}]}>{active?"✓ ":""}{label}</Text>
  </Pressable>;
}
function Field({label,value,change,clock=false}:{label:string;value:string;change:(v:string)=>void;clock?:boolean}){
  return <View style={s.field}><Text style={s.label}>{label}</Text><TextInput accessibilityLabel={label} style={s.input}
    keyboardType={clock?"default":"decimal-pad"} value={value} placeholder={clock?"07:30":"—"} placeholderTextColor={colors.onSurfaceTertiary}
    onChangeText={change} onBlur={()=>{if(clock&&/^\d{3,4}$/.test(value))change(value.padStart(4,"0").replace(/^(\d\d)/,"$1:"));}} /></View>;
}
function Card({title,children}:{title:string;children:React.ReactNode}){
  return <View style={s.card}><Text accessibilityRole="header" style={s.heading}>{title}</Text>{children}</View>;
}
const toggle=<T,>(xs:T[],v:T)=>xs.includes(v)?xs.filter(x=>x!==v):[...xs,v];
const blank=():Slot=>({activity:0,days:[],minutes:"30",time:"07:00"});
export default function Routine(){
  const router=useRouter(),insets=useSafeAreaInsets(),scroll=useRef<ScrollView>(null);
  const {mode}=useLocalSearchParams<{mode?:string}>();
  const [train,setTrain]=useState(mode!=="diet"),[diet,setDiet]=useState(mode!=="training");
  const [step,go]=useState(0),[weight,setWeight]=useState(""),[slots,setSlots]=useState<Slot[]>([blank()]);
  const [count,setCount]=useState(4),[times,setTimes]=useState(templates.map(t=>t[2]));
  const [picks,setPicks]=useState<string[][]>(groups.map(()=>[])),[portions,setPortions]=useState<Portions>({});
  const [automatic,setAutomatic]=useState(false);
  const [goal,setGoal]=useState<RoutineGoal>("maintain");
  const [sourcesOpen,setSourcesOpen]=useState(false);
  const [calorieReference,setCalorieReference]=useState("");
  const [reviewed,review]=useState(false);
  const [note,setNote]=useState(""),[error,setError]=useState(""),[busy,setBusy]=useState(false);
  const [ready,setReady]=useState(getCloudStatus().readyForData),[loaded,setLoaded]=useState(false);
  const [ids]=useState(()=>({diet:uid("menu"),train:uid("week"),now:new Date().toISOString()}));
  const [saved,setSaved]=useState({train:false,diet:false});
  const saving=useRef(false);
  useEffect(()=>subscribeCloudStatus(status=>setReady(status.readyForData)),[]);
  useEffect(()=>{
    if(!ready||loaded)return;
    let live=true;
    void getProfileState().then(({wellness:w})=>{
      if(!live)return;
      if(w.currentWeightKg)setWeight(String(w.currentWeightKg));
      if(w.mealsPerDay&&menus[w.mealsPerDay])setCount(w.mealsPerDay);
      if(w.sessionMinutes)setSlots([{...blank(),minutes:String(w.sessionMinutes)}]);
      setNote([w.physicalConsiderations,w.dietaryPreferences].filter(Boolean).join(" · "));
    }).catch(()=>{}).finally(()=>{if(live)setLoaded(true)});
    return ()=>{live=false};
  },[ready,loaded]);
  const kg=quantity(weight);
  const trainingSteps = slots.flatMap((_, index) => [100 + index * 3, 101 + index * 3, 102 + index * 3]);
  const foodSteps = groups.flatMap((_, index) => count === 2 && index >= 3 && index < 6 ? [] : [30 + index]);
  const steps = [0, ...(automatic ? [5] : []), ...(train ? [1, ...trainingSteps] : []), ...(diet ? [2, 20, ...foodSteps] : []), 3];
  const slotIndex = Math.floor((step - 100) / 3);
  const slotStage = (step - 100) % 3;
  const foodIndex = step - 30;
  const currentSlot = slots[slotIndex];
  const title = currentSlot ? [
    "Qual atividade você quer fazer?", "Em quais dias?", "Qual horário funciona para você?"
  ][slotStage] : foodSteps.includes(step) ? groups[foodIndex][0] :
    step === 5 ? "Qual é seu objetivo?" : step === 20 ? "A que horas você come?" : ["Monte sua rotina", "Quer estimar seu gasto?", "Quantas refeições por dia?", "Confira os planos", "Tudo pronto"][step];
  const progress = step === 4 ? 100 : 100 * (steps.indexOf(step) + 1) / steps.length;
  const change=(n:number)=>{review(false);setError("");go(n);scroll.current?.scrollTo({y:0,animated:false})};
  const patch=(i:number,p:Partial<Slot>)=>setSlots(xs=>xs.map((x,k)=>k===i?{...x,...p}:x));
  const issue =
    step === 0 && !train && !diet ? "Escolha treino, alimentação ou os dois." :
    step === 1 && weight.trim() && (!/^\d+([.,]\d+)?$/.test(weight.trim()) || !Number.isFinite(kg) || kg <= 0 || kg > 600) ? "Confira o peso em kg ou deixe em branco." :
    currentSlot && slotStage === 1 && !currentSlot.days.length ? "Escolha pelo menos um dia." :
    currentSlot && slotStage === 2 ? scheduleError(slots.slice(0, slotIndex + 1)) :
    step === 20 && menus[count].some((slot, index, all) => !/^([01]\d|2[0-3]):[0-5]\d$/.test(times[slot]) || (index > 0 && times[slot] <= times[all[index - 1]])) ? "Use horários no formato 07:30, em ordem crescente." :
    foodSteps.includes(step) && foodIndex < 6 && !picks[foodIndex].length ? "Marque pelo menos um ingrediente." :
    foodSteps.includes(step) && foodIndex === 6 ? menuError(count, times, picks) : "";
  let base:Plan|undefined, draft:Plan|undefined, portionError="";
  if(step===3&&diet){
    base=menu(count,times,picks,{},ids.diet,ids.now);
    const defaults = automatic ? suggestedPortions(base, goal) : {};
    if (automatic) base = menu(count,times,picks,defaults,ids.diet,ids.now);
    try{draft=menu(count,times,picks,{...defaults,...portions},ids.diet,ids.now)}catch(e){portionError=(e as Error).message}
  }
  const week=step===3&&train?workout(slots,ids.train,ids.now,localDate()):undefined;
  const save=async()=>{
    if(saving.current||!ready||portionError||(diet&&!reviewed))return;
    saving.current=true;setBusy(true);setError("");
    try{
      if(week&&!saved.train){await saveGeneratedWorkout(week);setSaved(v=>({...v,train:true}))}
      if(draft&&!saved.diet){await updatePlan(draft);setSaved(v=>({...v,diet:true}))}
      change(4);
    }catch{setError("Não foi possível concluir. Confira a conexão e tente de novo. Os planos já salvos serão mantidos.")}
    finally{saving.current=false;setBusy(false)}
  };
  const done=saved.train||saved.diet;
  const leave=()=>step!==4&&router.canGoBack()?router.back():router.replace("/(tabs)");
  return <ScrollView ref={scroll} style={{backgroundColor:colors.surface}} keyboardShouldPersistTaps="handled"
    contentContainerStyle={[s.content,{paddingTop:insets.top+18,paddingBottom:insets.bottom+110}]}>
    <View style={[s.row,{justifyContent:"space-between"}]}>
      <Text style={s.eyebrow}>{step===4?"ROTINA SALVA":"MINHA ROTINA  ·  "+(steps.indexOf(step)+1)+" DE "+steps.length}</Text>
      <Button label={step===4?"Início":"Sair"} press={leave} disabled={busy}/>
    </View>
    <View accessibilityRole="progressbar" accessibilityLabel="Progresso do questionário"
      accessibilityValue={{min:0,max:100,now:Math.round(progress)}} style={s.progress}>
      <View style={[s.progressFill,{width:`${progress}%`}]}/>
    </View>
    <Text accessibilityRole="header" style={s.title}>{title}</Text>
    {!loaded||!ready?<Text style={s.text}>Preparando sua conta…</Text>:<>
    {step===0&&<>
      <Card title="Como você quer montar?">
        <Button label="Gerar sugestões para meu objetivo" active={automatic} press={()=>{setAutomatic(true);setPortions({})}}/>
        <Button label="Montar manualmente" active={!automatic} press={()=>{setAutomatic(false);setPortions({})}}/>
        <View style={s.row}>
          <Button label="Planos e importação de dieta" press={()=>router.push("/planos-alimentares" as never)}/>
          <Button label="Planos e importação de treino" press={()=>router.push("/treinos-planos" as never)}/>
        </View>
      </Card>
      <Card title="O que você quer montar?">
        <Text style={s.text}>Selecione uma ou duas opções. Você pode revisar tudo antes de salvar.</Text>
        <Button label="Treino semanal" active={train} press={()=>setTrain(!train)}/>
        <Button label="Alimentação diária" active={diet} press={()=>setDiet(!diet)}/>
      </Card>
      {note?<Card title="Suas observações"><Text style={s.text}>{note}</Text></Card>:null}
      <Text style={s.text}>Os modelos não interpretam lesões, alergias ou restrições anotadas no perfil. Escolha só atividades e alimentos adequados para você. Mantenha as orientações do seu profissional.</Text>
    </>}
    {step===5&&<Card title="Sugestões para adultos">
      {(Object.keys(routineGoals) as RoutineGoal[]).map(key=><View key={key} style={s.choices}>
        <Button label={routineGoals[key].label} active={goal===key} press={()=>setGoal(key)}/>
        <Text style={s.text}>{routineGoals[key].detail}</Text>
      </View>)}
      <Text style={s.text}>Revise atividades e ingredientes antes de usar. A seleção do objetivo ajusta o modelo inicial. Para emagrecer ou ganhar massa, as necessidades de energia dependem de cada pessoa.</Text>
      <Button label={sourcesOpen?"Ocultar referências":"Ver referências"} press={()=>setSourcesOpen(!sourcesOpen)}/>
      {sourcesOpen && <View style={s.choices}>
        <Button label="Guia Alimentar brasileiro" press={()=>void Linking.openURL("https://bvsms.saude.gov.br/bvs/publicacoes/guia_alimentar_populacao_brasileira_2ed.pdf")}/>
        <Button label="Atividade física para adultos · CDC" press={()=>void Linking.openURL("https://www.cdc.gov/physical-activity-basics/guidelines/adults.html")}/>
        {train && <Button label="Compendium · estimativas de gasto" press={()=>void Linking.openURL("https://pacompendium.com/")}/>}
      </View>}
      {diet&&<View style={s.row}><Field label="Meta que você já usa (kcal/dia, opcional)" value={calorieReference} change={setCalorieReference}/></View>}
    </Card>}
    {step===1&&<>
      <Card title="Estimativa de energia">
        <View style={s.row}><Field label="Peso em kg (opcional)" value={weight} change={setWeight}/></View>
        <Text style={s.text}>Estimativa bruta da sessão para adultos de 19 a 59 anos. Inclui o repouso e varia com a intensidade. Deixe em branco para montar só a agenda.</Text>
      </Card>
    </>}
    {currentSlot && <Card title={activities[currentSlot.activity][0]}>
      {slotStage === 0 && <View style={s.choices}>{activities.map(([name], index) =>
        <Button key={name} label={name} active={currentSlot.activity === index} press={() => patch(slotIndex,{activity:index})}/>
      )}</View>}
      {slotStage === 1 && <View style={s.row}>{[1,2,3,4,5,6,0].map(day =>
        <Button key={day} label={days[day]} active={currentSlot.days.includes(day)} press={() => patch(slotIndex,{days:toggle(currentSlot.days,day)})}/>
      )}</View>}
      {slotStage === 2 && <>
        <View style={s.row}>
          <Field clock label="Início (HH:MM)" value={currentSlot.time} change={time=>patch(slotIndex,{time})}/>
          <Field label="Minutos" value={currentSlot.minutes} change={minutes=>patch(slotIndex,{minutes})}/>
        </View>
        {kg>0&&!issue&&<Text style={s.metric}>≈ {Math.round(estimate(currentSlot,kg))} kcal por sessão</Text>}
        {slotIndex === slots.length-1 && <Button label="+ Adicionar outra atividade" press={()=>{
          if(issue){setError(issue);return}
          setSlots([...slots,blank()]);
          change(100 + slots.length * 3);
        }}/>}
      </>}
      {slotIndex > 0 && <Button label="Remover esta atividade" press={()=>{
        setSlots(slots.filter((_,index)=>index!==slotIndex));
        change(102 + (slotIndex-1)*3);
      }}/>}
    </Card>}
    {step===2&&<View style={s.choices}>{[2,3,4,5,6].map(n=>
      <Button key={n} label={n+" refeições"} active={n===count} press={()=>{
        setCount(n);setPortions({});setPicks(automatic ? suggestedIngredients(goal,n) : picks.map((p,i)=>i===6?p.filter(x=>n>2||x!=="Amendoim"):p.slice(0,i<3?2:n-2)));
      }}/>
    )}</View>}
    {step===20&&<Card title="Horários das refeições">
      <View style={s.choices}>{menus[count].map(i=><Field key={i} clock label={templates[i][0]} value={times[i]} change={v=>setTimes(times.map((t,k)=>k===i?v:t))}/>)}</View>
    </Card>}
    {foodSteps.includes(step)&&<>
      <Text style={s.text}>Toque para escolher ou trocar ingredientes. Use apenas alimentos adequados para você.</Text>
      {groups.map(([title,...foods],i)=>i!==foodIndex?null:<View style={s.choices} key={title}>
        {i<6&&<Text style={s.text}>Escolha até {i<3?2:count-2} · {picks[i].length} selecionado(s)</Text>}
        <View style={s.row}>{foods.filter(n=>pantry[n]&&(count!==2||n!=="Amendoim")).map(n=><Button key={n} label={n} active={picks[i].includes(n)} disabled={i<6&&!picks[i].includes(n)&&picks[i].length>=(i<3?2:count-2)}
          press={()=>{setPortions({});setPicks(picks.map((p,k)=>k===i?toggle(p,n):p))}}/>)}</View>
      </View>)}
    </>}
    {week&&<Card title="Semana de treino">
      {kg>0&&<Text style={s.metric}>≈ {Math.round(slots.reduce((sum,x)=>sum+estimate(x,kg)*x.days.length,0))} kcal na semana</Text>}
      {slots.map((x,i)=>{
        const p=prescription(x,String(i));
        return <View key={i} style={s.group}>
          <Text style={s.label}>{activities[x.activity][0]} · {x.time} · {x.minutes} min</Text>
          <Text style={s.text}>{[1,2,3,4,5,6,0].filter(d=>x.days.includes(d)).map(d=>days[d]).join(" · ")}</Text>
          {kg>0&&<Text style={s.text}>{activities[x.activity][2]} MET · ≈ {Math.round(estimate(x,kg))} kcal por sessão</Text>}
          {p.strength?.exercises.map(e=><Text key={e.id} style={s.text}>{e.exerciseSnapshot.name} · {e.sets.length} × 8–12 · {e.exerciseSnapshot.equipment}</Text>)}
          {p.running?.blocks.map(b=><Text key={b.id} style={s.text}>{b.name} · {Math.round((b.durationSeconds??0)/60*10)/10} min</Text>)}
        </View>
      })}
      <Text style={s.text}>Modelo semanal editável. Ajuste cargas, movimentos e intensidade com um profissional. Para aulas e lutas, o plano reserva o horário.</Text>
      {kg>0&&<Text style={s.text}>Compendium of Physical Activities 2024 · MET × peso em kg × horas. Não representa seu gasto diário total.</Text>}
    </Card>}
    {base&&<Card title="Modelo para um dia">
      {automatic && +calorieReference>0 && <Text style={s.text}>Meta informada: {+calorieReference} kcal/dia. Compare com a soma abaixo e ajuste as porções se precisar.</Text>}
      <Text style={s.text}>Porções de exemplo do catálogo UrsoFit. Ajuste abaixo. A soma não é uma meta calórica nem garante todas as suas necessidades.</Text>
      {base.meals.map((m,i)=><View key={m.id} style={s.group}>
        <Text style={s.label}>{m.suggestedTime} · {m.name}</Text>
        <View style={s.row}>{m.options[0].foods.map(food=><Text key={food.id} style={s.ingredient}>{food.name}</Text>)}</View>
        <View style={s.row}>{m.options[0].foods.map(f=><Field key={f.id} label={f.name+" ("+f.unit+")"} value={portions[f.id]??String(f.quantity)}
          change={v=>{review(false);setPortions(prev=>({...prev,[f.id]:v}))}}/>)}</View>
        {draft&&<Text style={s.text}>≈ {Math.round(draft.meals[i].options[0].foods.reduce((n,f)=>n+(f.kcal??0),0))} kcal</Text>}
      </View>)}
      {draft&&<Text style={s.metric}>≈ {Math.round(draft.meals.flatMap(m=>m.options[0].foods).reduce((n,f)=>n+(f.kcal??0),0))} kcal nos itens listados</Text>}
    </Card>}
    {step===3&&diet&&<Button active={reviewed} disabled={busy||!!portionError} label="Revisei os ingredientes, as restrições e as porções" press={()=>review(!reviewed)}/>}
    {step===3&&<Text style={s.text}>Os planos atuais serão mantidos. Se for o primeiro treino, ele ficará ativo. Você pode trocar o plano nas listas de treino e alimentação.</Text>}
    {step===4?<Card title="Planos salvos">
      <Text style={s.text}>Abra a lista para editar ou ativar o plano que quiser usar.</Text>
      {saved.train&&<Button primary label="Ver planos de treino" press={()=>router.replace("/treinos-planos" as never)}/>}
      {saved.diet&&<Button primary label="Ver planos alimentares" press={()=>router.replace("/planos-alimentares" as never)}/>}
    </Card>:<>
      {saved.train&&<Text style={s.text}>Treino salvo.</Text>}
      {!!(error||portionError)&&<Text accessibilityRole="alert" style={s.error}>{error||portionError}</Text>}
      <Button primary disabled={busy||!!portionError||(step===3&&diet&&!reviewed)} label={busy?"Salvando…":step===3?"Salvar minha rotina":steps[steps.indexOf(step)+1]===3?"Gerar prévia":"Continuar"}
        press={()=>{
          if(issue){setError(issue);return}
          if(step===5){
            if(train)setSlots(suggestedWeek(goal));
            if(diet)setPicks(suggestedIngredients(goal,count));
            setPortions({});
          }
          if(step===3)void save();else change(steps[steps.indexOf(step)+1])}}/>
      {step>0&&!done&&<Button disabled={busy} label="Voltar e editar" press={()=>change(steps[steps.indexOf(step)-1])}/>}
    </>}
    </>}
  </ScrollView>
}
const s=StyleSheet.create({
  content:{width:"100%",maxWidth:720,alignSelf:"center",paddingHorizontal:16,gap:16},
  title:{fontSize:29,fontWeight:"900",letterSpacing:-0.9,color:colors.onSurface},
  heading:{fontSize:19,fontWeight:"800",color:colors.onSurface},
  eyebrow:{fontSize:12,fontWeight:"800",letterSpacing:1,color:colors.brandPrimary},
  card:{backgroundColor:colors.surfaceSecondary,padding:16,borderRadius:24,gap:14},
  row:{flexDirection:"row",flexWrap:"wrap",gap:8,alignItems:"center"},
  choices:{gap:10},
  progress:{height:14,borderRadius:10,overflow:"hidden",backgroundColor:colors.surfaceTertiary},
  progressFill:{height:"100%",borderRadius:10,backgroundColor:colors.brandPrimary},
  group:{borderTopWidth:1,borderColor:colors.borderStrong,paddingTop:12,gap:8},
  field:{flexGrow:1,minWidth:120,gap:6},
  input:{paddingHorizontal:12,minHeight:48,borderWidth:1,borderColor:colors.borderStrong,borderRadius:14,fontSize:17,color:colors.onSurface,backgroundColor:colors.surface},
  ingredient:{backgroundColor:colors.surfaceTertiary,color:colors.onSurfaceSecondary,borderRadius:16,paddingHorizontal:11,paddingVertical:6},
  label:{fontSize:15,fontWeight:"700",color:colors.onSurface},
  text:{fontSize:15,lineHeight:22,color:colors.onSurfaceSecondary},
  metric:{fontSize:18,fontWeight:"800",color:colors.brandPrimary},
  error:{fontSize:15,color:colors.error,lineHeight:21},
  button:{minHeight:52,minWidth:44,justifyContent:"center",alignItems:"center",paddingVertical:10,paddingHorizontal:13,borderRadius:17,borderWidth:1,borderBottomWidth:4,borderColor:colors.borderStrong,backgroundColor:colors.surfaceTertiary},
  filled:{backgroundColor:colors.brandPrimary,borderColor:withAlpha(colors.onBrandPrimary,0.35)},
  btnText:{fontSize:15,fontWeight:"700",color:colors.onSurface,textAlign:"center"},
});
