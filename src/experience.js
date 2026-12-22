'use strict'
// Capture only the authored shell before importing any user data. No mutation observers.
function bindCopy(root){
  const changes=[]
  function bind(item,property){
    const original=item[property],key=original.trim()
    if(Object.hasOwn(englishText,key))changes.push(()=>{item[property]=original.replace(key,()=>t(key))})
  }
  const walker=document.createTreeWalker(root,NodeFilter.SHOW_TEXT)
  for(let n=walker.nextNode();n;n=walker.nextNode()){
    if(n.parentElement.tagName!=='SCRIPT'&&n.data.trim())bind(n,'data')
  }
  for(const el of root.querySelectorAll('[placeholder],[title],[aria-label]')){
    for(const key of ['placeholder','title','aria-label']){
      const attr=el.getAttributeNode(key)
      if(attr)bind(attr,'value')
    }
  }
  return ()=>{for(const change of changes)change()}
}
const staticCopy=bindCopy(document.body)
const baseTitle=document.title
const rowCopy=new WeakMap()
function localizeGoal(row){
  if(!rowCopy.has(row))rowCopy.set(row,bindCopy(row))
  rowCopy.get(row)()
}
const notices=new WeakMap()
function message(el,writer){
  notices.set(el,writer)
  el.textContent=writer()
}
function labelPage(){
  document.documentElement.lang=english?'en':'zh-CN'
  document.title=t(baseTitle)
  staticCopy()
  const lang=$('language')
  lang.lang=english?'zh-CN':'en'
  lang.textContent=english?'简体中文':'English'
  $('runMode').textContent=t(location.protocol==='file:'?'离线运行':'本机检查')
}
function switchLanguage(){
  english=!english
  try{localStorage.setItem(languageKey,english?'en':'zh')}catch{}
  labelPage()
  toggleTour(!$('learn').hidden)
  drawLesson()
  if(upgrading)sideLabels()
  for(const id of ['pathValidation','planError','status']){
    const el=$(id)
    if(el.textContent&&notices.has(el))el.textContent=notices.get(el)()
  }
  if(report){
    const opened=new Map([...document.querySelectorAll('#results details,#impact details')].map((e,i)=>[e.id||i,e.open]))
    show(report,demoActive,true)
    if(!upgrading)showSimulation(payload)
    if(payload.kind){
      $('reportHeading').textContent=upgrading?t('新版检查结果'):t('预演后检查结果')
      showImpact(payload)
    }
    showPaths(report.reachability,true)
    showProduction(true)
    if(payload.plan){
      $('planResult').replaceChildren()
      showOrder($('planResult'),payload.plan)
    }
    for(const [i,e] of document.querySelectorAll('#results details,#impact details').entries()){
      if(opened.has(e.id||i))e.open=opened.get(e.id||i)
    }
  }
  for(const [index,row] of goalRows().entries()){
    if(rowCopy.has(row))localizeGoal(row)
    row.querySelector('.remove').setAttribute('aria-label',t('移除目标 ')+(index+1))
    const option=row.querySelector('.recipe option[value=""]')
    if(option)option.textContent=t('自动选择')
  }
  $('goalCount').textContent=goalRows().length+t(' / 16 个目标')
}
$('language').onclick=switchLanguage
try{english=localStorage.getItem(languageKey)==='en'}catch{}

// Tours use the regular sample, parser and controls. Never exchange a real input
// for the sample. A new tab receives only a known task and a language code.
const tasks=['preview','recipe','plan']
let lesson='',guideDone=false
function occupied(){
  return !!(groups.length||sides.old.length||sides.new.length||payload||worker)
}
function toggleTour(show){
  $('learn').hidden=!show
  $('guide').setAttribute('aria-expanded',String(show))
  $('learnHint').textContent=occupied()?t('将在新标签页演示，不改变当前工作。'):t('不用准备文件，使用虚构的茶园和小镇。')
}
function finishTour(){
  lesson=''
  guideDone=false
  $('lesson').hidden=true
  $('newSample').hidden=true
}
function openExample(task){
  const link=$('newSample')
  link.href='#'+task+'-'+(english?'en':'zh')
  link.hidden=false
  link.click()
}
function beginTour(task){
  if(occupied()){openExample(task);return}
  if(task==='upgrade')mode(true)
  else if(upgrading)mode(false)
  scan(true)
  lesson=tasks.includes(task)?task:''
}
function drawLesson(){
  if(!lesson||!demoActive||!report)return
  if(lesson==='preview'){
    if(payload.disabled?.some(id=>id!==2))return finishTour()
    guideDone=!!payload.disabled?.includes(2)
    $('simulation').open=true
  }
  if(lesson==='recipe'&&payload.kind)return finishTour()
  if(lesson==='plan'){
    if(payload.kind)return finishTour()
    guideDone=!!payload.plan
    $('batchPanel').open=true
  }
  const [hint,action,result,jump]={
    preview:['在下方的卸载预演中找到「小镇」。试着停用它，看看茶园还有什么引用。','预演停用小镇','茶园的汤仍引用小镇的碗 town:bowl。查看新增提示，然后点「全部恢复」。真实存档请先备份。','查看新增提示'],
    recipe:['在检查结果里筛选「配方」，看看两个包如何使用同样的三根竹子。','筛选配方','茶园和小镇都有 recipes/cup.json。相同输入却产出不同物品，实际结果还要在游戏里验证。','查看两份配方'],
    plan:['目标和数量已经填好。点「核算成本」比较备料方案，也可以先改数量。','核算成本','看看需备材料和加工顺序。默认示例用 4 根甘蔗，共 7 批。改选「优先少做几批」再算一次试试。','查看备料清单']
  }[lesson]
  $('stepLabel').textContent=guideDone?t('示例 · 第二步'):t('示例 · 第一步')
  $('instruction').textContent=t(guideDone?result:hint)
  $('guideNext').textContent=t(guideDone?jump:action)
  $('lesson').hidden=false
  $('guideNext').disabled=false
}
$('guideNext').onclick=()=>{
  if(!lesson||!report||!demoActive)return
  if(guideDone){
    const id={preview:'added',recipe:'list',plan:'planResult'}[lesson]
    const destination=$(id)
    if(!destination)return
    if(destination.tagName==='DETAILS')destination.open=true
    destination.tabIndex=-1
    destination.focus({preventScroll:true})
    destination.scrollIntoView({block:'center'})
    return
  }
  if(lesson==='preview'){
    $('guideNext').disabled=true
    simulate([2])
    return
  }
  if(lesson==='recipe'){
    resetFilters()
    $('topic').value='recipes'
    render()
    guideDone=true
  }else calculatePlan()
  drawLesson()
}
$('guide').onclick=()=>{
  toggleTour(true)
  $('learnPreview').focus({preventScroll:true})
  $('learn').scrollIntoView({block:'nearest'})
}
$('hideGuide').onclick=()=>toggleTour(false)
$('exitGuide').onclick=finishTour
for(const btn of document.querySelectorAll('[data-task]'))btn.onclick=()=>beginTour(btn.dataset.task)
const tourLink=/^#(preview|recipe|plan|sample|upgrade)-(en|zh)$/.exec(location.hash)
if(tourLink)english=tourLink[2]==='en'
else if(['#en','#zh'].includes(location.hash))english=location.hash==='#en'
$('saveApp').hidden=location.protocol==='file:'
$('saveApp').download='Bedrock-Inspector-'+$('version').textContent.slice(1)+'.html'
labelPage()
if(tourLink)beginTour(tourLink[1])
