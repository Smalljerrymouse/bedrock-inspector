'use strict'
let recipeChoices=new Map(),auditHits=[],auditCount=0
function invalidatePlan(){
  if(payload)delete payload.plan
  $('planResult').replaceChildren()
  $('planError').textContent=''
}
let savedOrder=null,explicitStrategy=false
const goalTemplate=$('planRows').firstElementChild.cloneNode(true)
const goalRows=()=>[...$('planRows').children]
const goalFields=row=>[row.querySelector('.target'),row.querySelector('.count'),row.querySelector('.recipe')]
function updateRows(){
  const rows=goalRows()
  for(const [i,row] of rows.entries()){
    const [target,count,recipe]=goalFields(row)
    for(const [field,key] of [[target,'planTarget'],[count,'planCount'],[recipe,'planRecipe']]){
      if(i)field.removeAttribute('id')
      else field.id=key
    }
    const remove=row.querySelector('.remove')
    remove.hidden=rows.length===1
    remove.setAttribute('aria-label',t('移除目标 ')+(i+1))
  }
  $('goalCount').textContent=rows.length+t(' / 16 个目标')
  $('addGoal').disabled=rows.length>=16
  if(!explicitStrategy)$('optimize').value=rows.length>1?'materials':'default'
  invalidatePlan()
}
function showRecipeChoices(row,recipe=''){
  const [target,,select]=goalFields(row)
  const choices=recipeChoices.get(target.value.trim())
  select.replaceChildren(new Option(t('自动选择'),''))
  for(const name of choices||[])select.append(new Option(name,name))
  if(recipe&&choices?.has(recipe))select.value=recipe
}
function addGoal(id='',n='1',recipe=''){
  if(goalRows().length>=16)return
  const row=goalTemplate.cloneNode(true)
  localizeGoal(row)
  const [target,count]=goalFields(row)
  target.value=id
  count.value=n
  showRecipeChoices(row,recipe)
  row.querySelector('.remove').onclick=()=>{
    row.remove()
    updateRows()
  }
  $('planRows').append(row)
  updateRows()
  return row
}
function resetPlan(){
  for(const id of ['planStock','planBudget'])$(id).value=''
  explicitStrategy=false
  $('planRows').replaceChildren()
  addGoal()
}
function captureOrder(){
  if(!payload||$('batchPanel').hidden)return null
  return {goals:goalRows().map(row=>goalFields(row).map(field=>field.value)),
    stock:$('planStock').value,budget:$('planBudget').value,optimize:$('optimize').value,
    explicitStrategy,open:$('batchPanel').open,calculated:!!payload.plan}
}
function restoreOrder(draft){
  explicitStrategy=draft.explicitStrategy
  $('planRows').replaceChildren()
  for(const args of draft.goals)addGoal(...args)
  $('planStock').value=draft.stock
  $('planBudget').value=draft.budget
  $('optimize').value=draft.optimize
  $('batchPanel').open=draft.open
  if(draft.calculated)calculatePlan()
}
function clearProduction(){
  savedOrder=null
  recipeChoices=new Map()
  auditHits=[]
  auditCount=0
  resetPlan()
  $('batchPanel').hidden=$('auditPanel').hidden=true
  $('auditPanel').open=false
  $('planTargets').replaceChildren()
  $('auditList').replaceChildren()
  $('batchTitle').textContent=$('auditTitle').textContent=''
}
function showAuditHits(){
  const end=Math.min(auditCount+12,auditHits.length)
  while(auditCount<end){
    const [title,...lines]=auditDescription(auditHits[auditCount++])
    const card=element('section','')
    card.append(element('strong',title))
    for(const text of lines)card.append(element('code',text))
    $('auditList').append(card)
  }
  $('auditMore').hidden=auditCount>=auditHits.length
}
$('auditMore').onclick=showAuditHits
function showProduction(refresh=false){
  for(const side of [report,payload.before]){
    if(!side)continue
    for(const row of side.reachability.rules){
      if(row.batch===undefined||row.conditional)continue
      for(const id of row.outputs){
        if(!recipeChoices.has(id))recipeChoices.set(id,new Set())
        if(row.recipe)recipeChoices.get(id).add(row.recipe)
      }
    }
  }
  if(!recipeChoices.size)return
  $('batchPanel').hidden=false
  const {costs,gains,truncated}=report.production
  const notes=unitCount(gains.length,' 条疑似净增 · ')+unitCount(costs.length,' 组用料差异')
  $('batchTitle').textContent=t('生产计划与材料成本 · ')+unitCount(recipeChoices.size,' 种产出')
  if(costs.length+gains.length)$('batchTitle').append(element('span',notes,'auditLabel'))
  if(!refresh)populateOrder()
  $('auditList').replaceChildren()
  const previousCount=refresh?auditCount:0
  auditCount=0
  auditHits=[...gains,...costs]
  $('auditPanel').hidden=!auditHits.length&&!truncated
  $('auditTitle').textContent=(payload.kind?upgrading?t('新版复核 · '):t('预演后复核 · '):t('配方复核 · '))+notes
  $('auditNote').textContent=t('只比较同种原料、相同产量的用量。净增按明确数量推演，需在副本核对工作台、解锁和优先级。')+
    (truncated?t('部分组合达到上限，未能全部复核。'):'')
  do{showAuditHits()}while(auditCount<Math.min(previousCount,auditHits.length))
}
function populateOrder(){
  const options=document.createDocumentFragment()
  for(const id of [...recipeChoices.keys()].sort())options.append(new Option(id,id))
  $('planTargets').append(options)
  if(savedOrder){
    restoreOrder(savedOrder)
    savedOrder=null
  }else if(demoActive&&recipeChoices.has('garden:box')){
    $('planRows').replaceChildren()
    addGoal('garden:box','9')
    if(recipeChoices.has('garden:paper'))addGoal('garden:paper','3')
  }else if(recipeChoices.size===1){
    $('planTarget').value=recipeChoices.keys().next().value
    showRecipeChoices(goalRows()[0])
  }
}
function showOrder(parent,plan){
  const x=plan.current
  const headline=plan.request.targets?unitCount(plan.request.targets.length,' 个目标'):demandText(plan.request)
  parent.append(element('h3',headline+' · '+planSummary(x)))
  const comparison=routeComparison(x)
  if(comparison){
    const box=element('section','','choice')
    box.append(element('strong',comparison.summary),element('p',comparison.baseline))
    if(comparison.caution)box.append(element('p',comparison.caution,'warn'))
    for(const text of deliveryLines(x))box.append(element('code',text))
    if(comparison.alternatives.length){
      const panel=element('details','','alternatives')
      panel.append(element('summary',t('查看备选路线 · ')+comparison.alternatives.length))
      for(const [i,[title,...lines]] of comparison.alternatives.entries()){
        const alt=element('section','')
        alt.append(element('strong',title))
        for(const line of lines)alt.append(element('code',line))
        const steps=element('details','','altSteps')
        steps.append(element('summary',t('查看加工顺序')))
        for(const step of x.optimization.alternatives[i].steps){
          steps.append(element('code',describeStep(step).join('\n')))
        }
        alt.append(steps)
        panel.append(alt)
      }
      box.append(panel)
    }
    parent.append(box)
  }else for(const text of deliveryLines(x))parent.append(element('code',text))
  if(plan.before){
    const box=element('div',(upgrading?t('旧版'):t('预演前'))+' · '+planSummary(plan.before),'delta')
    if(plan.delta){
      box.append(element('code',t('备料变化　')+amounts(plan.delta.materials,true)+t('　· 批次变化 ')+(plan.delta.batches>0?'+':'')+plan.delta.batches))
    }else box.append(element('code',t('有一侧未能算齐，暂不比较总量。')))
    parent.append(box)
  }
  if(x.reason)parent.append(element('p',(x.target?x.target+' · ':'')+planReasons[x.reason],'warn'))
  for(const m of x.missing.slice(0,50))parent.append(element('p',amounts([m])+' · '+planReasons[m.reason],'warn'))
  if(x.missing.length>50||x.conditions.length>20)parent.append(element('p',t('其余缺口与条件见导出的 JSON。'),'hint'))
  if(x.missing.length)parent.append(element('p',t('尚有缺口。下方仅列可核算的部分，不能当作完整清单。'),'hint'))
  if(x.conditions.length)parent.append(element('p',t('条件来源需核对触发、次数限制与实际价格。'),'hint'))
  for(const row of x.conditions.slice(0,20))parent.append(element('code',row.id+' · '+row.at))
  if(x.batchCount===null)return
  const groups=element('div','','balances')
  for(const [title,rows] of [[t('需备材料'),x.materials],[t('动用库存'),x.used],[t('完成后余料'),x.surplus]]){
    const box=element('div','')
    box.append(element('strong',title))
    for(const row of rows.slice(0,60))box.append(element('code',amounts([row])))
    if(!rows.length)box.append(element('code',t('无')))
    if(rows.length>60)box.append(element('code',t('其余见 JSON')))
    groups.append(box)
  }
  parent.append(groups)
  if(x.steps.length)parent.append(element('strong',x.missing.length?t('待核对的加工顺序'):t('加工顺序')))
  let n=0
  const more=element('button',t('查看更多工序'))
  function batch(){
    const until=Math.min(n+30,x.steps.length)
    while(n<until){
      const [head,...lines]=describeStep(x.steps[n++])
      const row=element('section','','operation')
      row.append(element('strong',n+' · '+head))
      for(const line of lines)row.append(element('code',line))
      parent.insertBefore(row,more)
    }
    more.hidden=n===x.steps.length
  }
  more.onclick=batch
  parent.append(more)
  batch()
  parent.append(element('small',t(planCaution)+(report.reachability.incomplete?t(' 部分输入未分析，请核对范围。'):'')))
}
function calculatePlan(){
  invalidatePlan()
  if(!payload)return
  try{
    const value=$('planBudget').value
    const stock=batchPlanner.parseStock($('planStock').value)
    const targets=goalRows().map(row=>{
      const [target,count,recipe]=goalFields(row)
      return {target:target.value.trim(),count:Number(count.value),recipe:recipe.value}
    })
    const order=batchPlanner.planReport(payload,{targets,stock,optimize:$('optimize').value,budget:value?Number(value):null})
    showOrder($('planResult'),order)
    payload.plan=order
    if(lesson==='plan')drawLesson()
  }catch(err){
    invalidatePlan()
    message($('planError'),()=>diagnostic(err.message))
  }
}
$('calculate').onclick=calculatePlan
$('clearPlan').onclick=resetPlan
$('addGoal').onclick=()=>addGoal()?.querySelector('.target').focus()
$('planForm').oninput=e=>{
  invalidatePlan()
  if(e.target.matches('.target'))showRecipeChoices(e.target.closest('.planRow'))
  if(e.target===$('optimize'))explicitStrategy=true
}
$('planForm').onkeydown=e=>{
  if(e.target.matches('input')&&e.key==='Enter'&&!e.isComposing)calculatePlan()
}
function useTarget(id,recipe){
  $('batchPanel').open=true
  const rows=goalRows()
  const match=value=>rows.find(row=>goalFields(row)[0].value.trim()===value)
  const row=match(id)||match('')||addGoal()
  if(row){
    goalFields(row)[0].value=id
    showRecipeChoices(row,recipe)
    calculatePlan()
  }else message($('planError'),()=>t('已添加 16 个目标。请移除一项后再添加。'))
  $('batchPanel').scrollIntoView({block:'start'})
}
