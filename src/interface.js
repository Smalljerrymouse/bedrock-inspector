'use strict'
const $=id=>document.getElementById(id)
const label=uiLabels({error:'错误',warn:'需核对',note:'提示'})
const depState=uiLabels({native:'脚本模块，未验证运行环境',matched:'版本一致',mismatch:'版本不同',missing:'本次未找到',ambiguous:'多个候选包',self:'指向自身',unknown:'版本待核对'})
const element=(tag,text,cls='')=>{const e=document.createElement(tag);e.textContent=text;e.className=cls;return e}
let groups=[],report,worker,limit=50,payload,upgrading=false
const sides={old:[],new:[]}
function render(){
  if(!report)return
  const q=$('query').value.trim().toLowerCase(),level=$('level').value,topic=$('topic').value
  const packs=q?report.packs.filter(p=>p.name.toLowerCase().includes(q)||p.uuid.includes(q)):[]
  const rank={error:0,warn:1,note:2}
  const results=report.issues.filter(x=>(!level||level===x.level)&&(!topic||topic===x.topic)&&
    (!q||JSON.stringify(x).toLowerCase().includes(q)||(english&&diagnostic(x.title).toLowerCase().includes(q))||packs.some(p=>x.where.some(s=>s.startsWith(p.source+p.root)))))
    .sort((a,b)=>rank[a.level]-rank[b.level])
  for(const btn of $('stats').children)btn.setAttribute('aria-pressed',String(btn.dataset.level===(level||'all')))
  const groups=new Map()
  for(const row of results){
    const key=['EXTERNAL','RECIPE_LAYOUT','GROUP','ANIMATION_ALIAS'].includes(row.code)?row.code+'|'+row.title:row
    if(!groups.has(key))groups.set(key,[])
    groups.get(key).push(row)
  }
  const cards=[...groups.values()].flatMap(rows=>rows.length<4?rows.map(row=>[row]):[rows])
  $('matched').textContent=unitCount(results.length,' 项')+(cards.length===results.length?'':t(' · 合并为 ')+unitCount(cards.length,' 组'))+(report.truncated?t('（仅在已列出项中筛选）'):'')
  $('list').replaceChildren()
  for(const rows of cards.slice(0,limit)){
    const x=issueText(rows[0])
    const a=document.createElement('article')
    a.append(element('span',label[x.level]+' · '+x.code,x.level),element('strong',x.title))
    function showRow(parent,item){
      for(const loc of item.where.slice(0,12))parent.append(element('code',loc))
      if(item.where.length>12)parent.append(element('code',t('共 ')+item.where.length+t(' 个位置，其余见 JSON')))
      parent.append(element('p',item.fix))
    }
    if(rows.length===1)showRow(a,x)
    else{
      const panel=element('details','','sameIssue')
      panel.append(element('summary',rows.length+t(' 处 · 展开核对路径')))
      panel.ontoggle=()=>{
        if(!panel.open||panel.childElementCount>1)return
        for(const row of rows)showRow(panel,issueText(row))
      }
      a.append(panel)
    }
    a.append(feedbackButtons(x.code))
    $('list').append(a)
  }
  if(!results.length){
    const counts=report.reachability.counts
    const text=report.total?t('没有匹配的结果。'):report.production.gains.length||report.production.costs.length?
      t('常规检查未发现异常。请展开生产计划与材料成本，核对配方用量与净增线索。'):!report.packs.length?t('全部包已临时停用。请检查上方的定义变化和存档风险。'):
      counts.unknown||counts.cycle||counts.conditional||report.reachability.incomplete?t('常规检查未发现异常。请展开上方的配方可达性，核对起点、条件和分析范围。'):
      t('本轮规则未发现异常。仍建议在独立测试世界中验证。')
    $('list').append(element('div',text,'blank'))
  }
  $('more').hidden=cards.length<=limit
}
function showPack(p){
  const card=element('section','')
  card.append(element('strong',p.name+'  '+(p.version||t('版本未知'))+' · '+p.types.join(' / ')),
    element('code',p.source+p.root+'manifest.json · '+p.uuid))
  for(const dep of p.dependencies){
    const want=dep.version||t('未注明版本')
    const actual=dep.actual?t('　实际 ')+dep.actual:''
    card.append(element('p','↳ '+(dep.module_name||dep.name||dep.uuid)+t('　声明 ')+want+actual+'　· '+depState[dep.status]))
  }
  return card
}
function showWorld(w){
  const card=element('section','')
  const type=w.kind==='behavior'?t('行为包'):t('资源包')
  const states={...depState,wrongType:t('类型不符'),invalid:t('条目格式不正确')}
  const matched=w.entries.filter(e=>e.status==='matched').length
  const summary=w.invalid?t('格式不正确'):w.entries.length?t('匹配 ')+matched+' / '+w.entries.length:t('空清单')
  card.append(element('strong',type+t('清单 · ')+summary),element('code',w.source))
  for(const e of w.entries.slice(0,100)){
    const wanted=e.version?t('　清单 ')+e.version:''
    const actual=e.actual?t('　所选 ')+e.actual:''
    const title=e.name||e.uuid||t('未知条目')
    card.append(element('p',title+wanted+actual+' · '+states[e.status],e.status==='matched'?'':'mismatch'))
  }
  if(w.entries.length>100)card.append(element('p',t('其余条目请看导出的 JSON 清单。')))
  return card
}
function resetFilters(){
  limit=50
  for(const id of ['query','level','topic'])$(id).value=''
}
function show(r,demo=false,refresh=false){
  report=r
  if(!refresh)resetFilters()
  $('coverage').replaceChildren()
  const c=r.coverage
  $('results').hidden=false
  $('status').textContent=(demo?t('示例报告 · 虚构模组　'):'')+unitCount(r.packs.length,' 个包 · ')+unitCount(r.files,' 个文件 · ')+r.json+t(' 个 JSON 已解析')+
    (c.readErrors||c.invalid||c.unassigned?t('　部分文件未分析'):'')+(r.truncated?t('　仅列 2000 项，优先保留错误和警告，请分批检查。'):'')
  if(!refresh)$('details').open=false
  $('summary').textContent=t('检查范围与依赖 · ')+unitCount(r.packs.length,' 个包')+(r.worldLists.length?' · '+unitCount(r.worldLists.length,' 份世界清单'):'')
  $('worlds').replaceChildren(...r.worldLists.map(showWorld))
  $('coverage').textContent=t('标准 JSON ')+c.strict+t('，宽松解析 ')+c.relaxed+t('，解析失败 ')+c.invalid+t('，未归包 ')+c.unassigned+t('，读取异常 ')+c.readErrors+
    t('。贴图 ')+c.images+t('，已计算内容摘要 ')+c.compared+t('，语言文件 ')+c.languages+t('，材质文件 ')+c.materials+t('，脚本入口 ')+c.scriptEntries+t('。')+
    t('未读取正文的脚本 ')+c.scripts+t('，其他文件 ')+c.other+t('。')
  $('coverage').append(element('p',t('附着物 ')+c.attachables+t(' 份，渲染控制器 ')+c.renderControllers+t(' 个。')))
  if(c.vanilla.length){
    const info=element('details','','vanilla')
    info.append(element('summary',t('原版样例中有同名资源 · ')+c.vanilla.reduce((n,x)=>n+x.count,0)+t(' 处引用')))
    info.append(element('p',t('按有限的原版名称清单识别。请核对实际游戏版本和覆盖顺序。')))
    for(const x of c.vanilla)info.append(element('code',t(x.type)+' · '+x.id+' × '+x.count+t('　例如 ')+x.example))
    $('coverage').append(info)
  }
  if(c.relaxedFiles.length){
    const info=element('details','')
    info.append(element('summary',t('使用宽松解析的文件 · ')+c.relaxed))
    for(const path of c.relaxedFiles.slice(0,100))info.append(element('code',path))
    if(c.relaxed>100)info.append(element('p',t('其余路径见导出报告。')))
    $('coverage').append(info)
  }
  $('packs').replaceChildren(...r.packs.map(showPack))
  $('stats').replaceChildren()
  for(const [k,l] of Object.entries({all:t('发现总数'),...label})){
    const box=element('button',l)
    box.dataset.level=k
    box.append(element('b',k==='all'?r.total:r.counts[k],k))
    box.onclick=()=>{if(k==='all')resetFilters();else $('level').value=k;limit=50;render()}
    $('stats').append(box)
  }
  render()
}
function addSection(id,title,rows,format,open=false){
  const section=element('details','')
  section.id=id
  section.open=open
  section.append(element('summary',title))
  let index=0
  const more=element('button',t('查看更多'))
  function batch(){
    more.remove()
    const end=Math.min(index+30,rows.length)
    for(;index<end;index++){
      const card=element('section','')
      const [head,...lines]=format(rows[index])
      card.append(element('strong',head))
      for(const text of lines.slice(0,20))card.append(element('code',text))
      if(lines.length>20)card.append(element('code',t('其余位置见导出报告')))
      if(rows[index].code)card.append(feedbackButtons(rows[index].code))
      section.append(card)
    }
    if(index<rows.length)section.append(more)
  }
  more.onclick=batch
  batch()
  $('impact').append(section)
}
function showImpact(r){
  const changes=r.changes,c=changes.counts,upgrade=r.kind==='upgrade',panel=$('impact')
  panel.hidden=false
  panel.replaceChildren()
  const pending=r.before.truncated||r.after.truncated||changes.truncated
  const caption=upgrade?t('升级差异'):t('预演停用 ')+unitCount(r.disabled.length,' 个包')
  panel.append(element('h2',caption+(c.routes?' · '+unitCount(c.routes,' 项配方可达性变化'):'')+t(' · 新增 ')+c.added+t(' 项发现')),
    element('p',(upgrade?t('旧版 ')+unitCount(r.before.packs.length,' 个包 → 新版 ')+unitCount(r.after.packs.length,' 个包。'):'')+t('发现总数 ')+r.before.total+' → '+r.after.total+t('，其中延续 ')+changes.unchanged+t(' 项。未再识别的定义与贴图 ')+unitCount(c.lost,' 项。')),
    element('p',t(r.caution)))
  if(r.incomplete)panel.append(element('p',pending?t('明细已截断，差异可能不全，请分批检查。'):
    upgrade?t('部分内容未核实。请检查两侧的输入、文件读取情况与配对结果。'):t('部分内容未核实。请检查输入和文件读取情况。'),'warn'))
  if(r.pairs)addSection('pairs',t('包版本与依赖 · ')+r.pairs.length,r.pairs,p=>describePair(r,p),r.pairs.length<=6)
  for(const [key,label] of Object.entries(groupsOfChanges)){
    if(!c[key])continue
    const title=key==='unchecked'?label+t('（含未读取正文的脚本等）'):label
    addSection(key==='files'?'filesChanged':key,title+' · '+c[key],changes[key],describeChange,key==='added'||(key==='routes'&&c[key]<=6))
  }
}

let paths,pathLimit=12,demoActive=false
function resetPathPanel(close=false){
  paths=null
  pathLimit=12
  $('pathPanel').hidden=true
  if(close)$('pathPanel').open=false
  $('useCommon').checked=true
  $('pathKind').value='item'
  for(const id of ['pathQuery','startMaterials','pathStatus'])$(id).value=''
  for(const id of ['pathTitle','pathNote','pathValidation','startReport','skipReport','pathList','pathCount'])$(id).replaceChildren()
}
function showPaths(r,refresh=false){
  $('skipReport').replaceChildren()
  paths=routeView(r)
  if(!paths.targets.length&&!r.incomplete&&!r.starts.length)return
  $('pathPanel').hidden=false
  $('pathTitle').textContent=t('配方可达性 · ')+routeSummary(r)
  $('pathNote').textContent=t(routeCaution)+t(' 以下按不同产出 ID 统计，循环也可能有其他入口。')
  if(!refresh){
    $('startMaterials').value=r.starts.join(', ')
    $('useCommon').checked=r.common
  }
  $('startReport').textContent=t('本次采用的原版起点　')+(r.assumed.join(t('、'))||t('无'))+
    (r.starts.length?t('　手动起点　')+r.starts.join(t('、')):'')+(upgrading?t('　设置同时用于新旧两侧。'):'')
  if(r.incomplete){
    const warn=element('details','')
    warn.append(element('summary',t('分析范围有限 · 跳过 ')+unitCount(r.skipped,' 项')+(r.truncated?t(' · 达到分析上限'):'')))
    warn.append(element('p',t('请核对未读取、未归包或含歧义的文件。输入不全时，来源可能未被识别。')))
    for(const x of r.skips)warn.append(element('code',diagnostic(x.reason)+' · '+x.at))
    $('skipReport').append(warn)
  }
  renderPaths()
}
function renderPaths(){
  if(!paths)return
  const q=$('pathQuery').value.trim().toLowerCase(),status=$('pathStatus').value
  const byRecipe=$('pathKind').value==='recipe'
  const data=byRecipe?paths.recipes:paths.targets
  const rows=data.filter(x=>(!status||x.status===status)&&(!q||(byRecipe?[x.recipe,...x.outputs,...x.inputs]:
    [x.id,...(paths.producers.get(x.id)||[]).map(r=>r.recipe||'')]).some(key=>key.toLowerCase().includes(q))))
  $('pathCount').textContent=(byRecipe?t('逐张核对材料与产出，其他配方可能提供相同物品。'):t('展开查看来源与上游材料。'))+t(' 匹配 ')+rows.length+' / '+data.length
  $('pathList').replaceChildren()
  const style={route:'route',conditional:'note',unknown:'warn',cycle:'warn'}
  for(const [i,x] of rows.slice(0,pathLimit).entries()){
    const id=byRecipe?x.outputs[0]:x.id
    const card=element('details','','pathCard'),summary=element('summary','')
    summary.append(element('span',routeLabels[x.status],style[x.status]),
      byRecipe?(x.recipe||t('未命名配方'))+' → '+x.outputs.join(t('、')):x.id)
    card.append(summary)
    function fill(){
      if(card.childElementCount>1)return
      for(const line of paths.explain(id,byRecipe?x:null)){
        card.append(element('code',line,line.includes(' ← ')?'flow':''))
      }
      const planButton=element('button',t('核算材料'))
      planButton.onclick=()=>useTarget(id,byRecipe?x.recipe:null)
      card.append(planButton)
    }
    card.ontoggle=()=>{if(card.open)fill()}
    if(i===0){card.open=true;fill()}
    $('pathList').append(card)
  }
  $('morePaths').hidden=rows.length<=pathLimit
}
$('pathKind').onchange=$('pathStatus').onchange=$('pathQuery').oninput=()=>{pathLimit=12;renderPaths()}
$('morePaths').onclick=()=>{pathLimit+=12;renderPaths()}
function applyPaths(reset){
  if(!payload)return
  const starts=reset?[]:$('startMaterials').value.split(/[,，、\s]+/).filter(Boolean)
  if(starts.length>256||starts.some(id=>id.length>256||!/^[a-z0-9_.-]+:[a-z0-9_./-]+(?::-?\d+)?$/i.test(id))){
    message($('pathValidation'),()=>t('请填写完整物品 ID，例如 garden:seed。最多 256 个。原分析结果已保留。'))
    return
  }
  const options={common:reset||$('useCommon').checked,starts}
  if(upgrading)scan(demoActive,options)
  else simulate(payload.disabled||[],options)
}
$('applyPaths').onclick=()=>applyPaths(false)
$('resetPaths').onclick=()=>applyPaths(true)
$('startMaterials').onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing)applyPaths(false)}
$('startMaterials').oninput=$('useCommon').onchange=()=>{
  message($('pathValidation'),()=>t('设置已改动，点「重新分析」后生效。'))
}
function clearReport(){
  clearProduction()
  resetPathPanel()
  report=payload=null
  $('results').hidden=$('impact').hidden=true
  for(const id of ['list','packs','worlds','stats','coverage','summary','matched','impact','reportHeading'])$(id).replaceChildren()
  resetFilters()
}
function stop(){
  finishTour()
  worker?.terminate();worker=null
  clearReport()
  $('pathPanel').open=$('batchPanel').open=false
  $('simulation').hidden=true
  $('simulation').open=false
  $('choices').replaceChildren()
  $('selected').textContent=''
}
function simulate(ids,reachOptions){
  const draft=captureOrder()
  clearReport()
  savedOrder=draft
  message($('status'),()=>t('正在重新检查所选包…'))
  for(const b of $('choices').querySelectorAll('button'))b.disabled=true
  $('restore').disabled=true
  worker.postMessage({action:'preview',disabled:ids,reachOptions})
}
function showSimulation(r){
  const packs=(r.before||r).packs
  if(!packs.length)return
  const ids=new Set(r.disabled||[])
  $('simulation').hidden=false
  $('simTitle').textContent=t('卸载预演 · ')+(ids.size?t('已停用 ')+ids.size+' / '+unitCount(packs.length,' 个包'):t('选择要临时停用的包（')+packs.length+t('）'))
  $('selected').textContent=t('预演范围内保留 ')+unitCount((packs.length-ids.size),' 个包')
  $('restore').disabled=false
  $('restore').hidden=!ids.size
  $('choices').replaceChildren()
  packs.forEach((p,i)=>{
    const id=i+1,off=ids.has(id)
    const card=element('section','',off?'row off':'row')
    const info=element('div','')
    info.append(element('strong',id+' · '+p.name+'　'+(p.version||'?')+' · '+p.types.join(' / ')),
      element('code',p.source+p.root+'manifest.json'))
    const btn=element('button',off?t('恢复'):t('停用'),off?'primary':'')
    btn.dataset.index=id
    btn.setAttribute('aria-label',btn.textContent+' '+id+' '+p.name)
    btn.onclick=()=>{if(off)ids.delete(id);else ids.add(id);simulate([...ids])}
    card.append(info,btn)
    $('choices').append(card)
  })
}
$('restore').onclick=()=>simulate([])
function scan(demo=false,reachOptions){
  const draft=reachOptions?captureOrder():null
  demoActive=demo
  stop()
  toggleTour(false)
  savedOrder=draft
  $('clear').hidden=false;message($('status'),()=>t('正在本地检查…'))
  const failure=()=>{stop();message($('status'),()=>t('检查中断，请使用新版 Edge 或 Chrome，或减少文件数量。'))}
  const url=URL.createObjectURL(new Blob([$('engine').textContent],{type:'text/javascript'}))
  try{
    const active=worker=new Worker(url)
    active.onmessage=({data})=>{
      if(active!==worker)return
      if(data.error){stop();message($('status'),()=>diagnostic(data.error));return}
      if(upgrading){active.terminate();worker=null}
      else showSimulation(data)
      payload=data
      $('reportHeading').hidden=!data.kind
      $('reportHeading').textContent=upgrading?t('新版检查结果'):t('预演后检查结果')
      if(data.kind)showImpact(data)
      show(data.after||data,demo)
      if(upgrading&&reachOptions)$('pathPanel').open=true
      showProduction()
      showPaths(report.reachability)
      drawLesson()
    }
    active.onerror=()=>{if(active===worker)failure()}
    active.postMessage(upgrading?{action:'upgrade',...sides,demo,reachOptions}:{groups,demo})
  }catch{failure()}finally{URL.revokeObjectURL(url)}
}
function sideLabels(){
  for(const [id,list] of Object.entries(sides)){
    $(id+'Reset').disabled=!list.length
    const names=list.slice(0,8).map(([f])=>f.webkitRelativePath.split('/')[0]||f.name)
    $(id+'Names').textContent=list.length?names.join(t('、'))+(list.length>8?t(' 等 ')+list.length+t(' 项'):''):t('拖入压缩包或世界清单')
  }
  $('compare').disabled=!sides.old.length||!sides.new.length
  $('swap').disabled=$('clear').hidden=!sides.old.length&&!sides.new.length
}
function refreshSides(){
  stop()
  sideLabels()
  message($('status'),()=>$('compare').disabled?t('两侧都需要可识别的模组。'):t('准备好后开始对比，两侧独立检查。'))
}
function add(files,folder=false,worldOnly=false,side){
  if(!files.length)return
  const isWorld=name=>/^world_(behavior|resource)_packs\.json$/i.test(name)
  if(!folder&&files.some(f=>!isWorld(f.name)&&(worldOnly||!/\.(mcpack|mcaddon|zip)$/i.test(f.name)))){
    message($('status'),()=>t('本次未添加文件。')+(worldOnly?'':t('请选择模组压缩包，或添加世界清单。'))+
      t('世界清单仅支持 world_behavior_packs.json 和 world_resource_packs.json。'));return
  }
  const dest=side?sides[side]:groups
  if(folder)dest.push(files)
  else for(const f of files)dest.push([f])
  toggleTour(false)
  if(side)refreshSides()
  else scan()
}
function bindInput(id,btn,folder=false,worldOnly=false,side){
  $(btn).onclick=()=>$(id).click()
  $(id).onchange=()=>{add([...$(id).files],folder,worldOnly,side);$(id).value=''}
}
bindInput('files','pick')
bindInput('dirs','folder',true)
bindInput('worldfiles','world',false,true)
for(const id of ['old','new']){
  bindInput(id+'Files',id+'Pick',false,false,id)
  bindInput(id+'Dirs',id+'Folder',true,false,id)
  $(id+'Reset').onclick=()=>{sides[id]=[];refreshSides()}
}
function highlight(target){
  for(const el of [$('drop'),$('oldSide'),$('newSide')])el.classList.toggle('over',target===el)
}
window.ondragover=e=>{e.preventDefault();if($('feedbackBox').open)return;highlight(upgrading?e.target.closest('.side'):$('drop'))}
window.ondragleave=()=>highlight(null)
window.ondrop=e=>{
  e.preventDefault();highlight(null)
  if($('feedbackBox').open)return
  const side=upgrading?e.target.closest('.side')?.id.slice(0,3):undefined
  if(upgrading&&!side){message($('status'),()=>t('请把文件拖到旧版或新版区域。'));return}
  add([...e.dataTransfer.files],false,false,side)
}
function mode(value){
  if(upgrading===value)return
  stop()
  upgrading=value
  $('scanMode').setAttribute('aria-pressed',String(!value))
  $('upgradeMode').setAttribute('aria-pressed',String(value))
  $('drop').hidden=value
  $('comparePanel').hidden=!value
  toggleTour(false)
  if(value)refreshSides()
  else if(groups.length)scan()
  else{$('clear').hidden=true;message($('status'),()=>t('仅在本机读取文件，不修改原包。'))}
}
$('scanMode').onclick=()=>mode(false)
$('upgradeMode').onclick=()=>mode(true)
$('swap').onclick=()=>{[sides.old,sides.new]=[sides.new,sides.old];refreshSides()}
$('compare').onclick=()=>scan()
$('compareDemo').onclick=()=>sides.old.length||sides.new.length?openExample('upgrade'):scan(true)
$('demo').onclick=()=>groups.length?openExample('sample'):scan(true)
$('clear').onclick=()=>{
  if(upgrading){sides.old=[];sides.new=[];refreshSides()}
  else{stop();groups=[]}
  toggleTour(true)
  $('clear').hidden=true;message($('status'),()=>t('已清空当前页，可重新添加模组。'))
}
$('topic').onchange=$('level').onchange=$('query').oninput=()=>{limit=50;render()}
$('more').onclick=()=>{limit+=50;render()}
$('export').onclick=()=>{
  if(!payload)return
  const a=element('a','');a.href=URL.createObjectURL(new Blob([JSON.stringify(payload,null,2)],{type:'application/json'}))
  a.download='bedrock-'+(payload.kind||'inspection')+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),3000)
}
