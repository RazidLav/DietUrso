import test from "node:test";
import assert from "node:assert/strict";
import { activities, estimate, groups, menu, menuError, pantry, scheduleError, templates, workout, type Slot } from "../src/routine";
import { createInitialTrainingState, materializePlans, upsertTrainingPlanState } from "../src/training/calculations";
import { authErrorMessage } from "../src/cloud/authFlow";

const slot:Slot = {activity:0,days:[1,3],time:"07:00",minutes:"30"};
const now="2027-01-04T12:00:00Z";
const times=templates.map(t=>t[2]);
const picks=groups.map(g=>g.slice(1,3));

test("Estimativa por tempo e peso, dias ordenados e agenda sem duplicatas",()=>{
  assert.equal(estimate(slot,80),152);
  const plan=workout([{...slot,activity:3,time:"08:00"},slot],"test",now,"2027-01-04");
  assert.equal(plan.days[1].items[0].name,activities[0][0]);
  assert.equal(plan.days[1].items[1].prescription.strength?.exercises.length,3);
  const state=upsertTrainingPlanState(createInitialTrainingState(),plan);
  const week=materializePlans(state,"2027-01-04","2027-01-10");
  assert.equal(materializePlans(week,"2027-01-04","2027-01-10").plannedSessions.length,4);
  assert.equal(upsertTrainingPlanState(week,{...plan,id:"other"}).activePlanId,plan.id);
});
test("Evita horários e durações inválidos",()=>{
  for(const data of [{time:"25:30"},{time:"23:59"},{minutes:"0"},{minutes:"-1"},{days:[]}]){
    assert.ok(scheduleError([{...slot,...data}]));
  }
  assert.ok(scheduleError([slot,{...slot,time:"07:29"}]));
  assert.equal(scheduleError([slot,{...slot,time:"07:30"}]),"");
});
test("Gera agendas para todas as modalidades",()=>{
  activities.forEach((_,activity)=>{
    const item=workout([{...slot,activity}],"t",now,"2027-01-04").days[1].items[0];
    assert.equal(item.activityType,item.prescription.activityType);
    assert.equal(item.estimatedDurationMinutes,30);
  });
});
test("Cardápio respeita os ingredientes e recalcula as porções",()=>{
  for(const g of groups)for(const n of g.slice(1))assert.ok(pantry[n],n);
  for(const count of [2,3,4,5,6]){
    const selected=picks.map((p,i)=>i>=3&&i<6?p.slice(0,count-2):p);
    const draft=menu(count,times,selected,{},"diet",now);
    assert.equal(draft.meals.length,count);
    const foods=draft.meals.flatMap(m=>m.options[0].foods);
    for (const name of selected.slice(0,6).flat()) assert.ok(foods.some(f=>f.name===name),name);
    assert.ok(foods.every(f=>picks.flat().includes(f.name)));
    assert.equal(new Set(foods.map(f=>f.id)).size,foods.length);
    const first=foods[0];
    const changed=menu(count,times,selected,{[first.id]:String(2*first.quantity)},"diet",now);
    assert.equal(changed.meals[0].options[0].foods[0].kcal,2*first.kcal!);
    assert.throws(()=>menu(count,times,selected,{[first.id]:""},"diet",now));
  }
  assert.ok(menuError(4,times.map(()=>"10:00"),picks));
  assert.ok(menuError(3,times,groups.map(()=>[])));
});
test("Cadastro distingue falhas do serviço de e-mail",()=>{
  assert.match(authErrorMessage({code:"email_address_not_authorized"}),/administrador/);
  assert.match(authErrorMessage({code:"over_email_send_rate_limit"}),/limite/);
});
