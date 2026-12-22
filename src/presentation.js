'use strict'
const groupsOfChanges={
  added:'新增发现',routes:'配方可达性变化',lost:'未再识别的定义与贴图',retained:'仍有来源的定义与贴图',
  introduced:'新增定义与贴图',modified:'同一 ID 的定义有变',files:'有变化的文件',unchecked:'内容未核实的文件',
  detached:'随整包移出的发现',gone:'其他不再出现的发现'
}
const statusLabels={onlyBefore:'仅旧版',onlyAfter:'仅新版',uncertain:'无法配对，请核对 UUID 与包类型',
  same:'同版本',upgrade:'升级',downgrade:'降级',different:'版本标记不同',unknown:'版本待核对'}
function describePair(r,p){
  const rows=(side,caption)=>p[side].map(i=>{
    const pack=r[side].packs[i-1]
    return caption+' ['+i+'] '+pack.name+' '+(pack.version||'?')+' · '+pack.types.join('/')+' · '+pack.source+pack.root+'manifest.json'
  })
  const lines=[p.uuid,...rows('before','旧'),...rows('after','新')]
  if(p.status!=='matched')return [statusLabels[p.status],...lines]
  const old=r.before.packs[p.before[0]-1],next=r.after.packs[p.after[0]-1]
  const status=p.sameVersionChanged?'版本号未变，内容有变':statusLabels[p.version]
  const summary=next.name+' · '+status+' · '+(old.version||'?')+' → '+(next.version||'?')+
    ' · 变化 '+p.files+(p.unchecked?' · 未核实 '+p.unchecked:'')
  return [summary,...lines,...p.dependencies.added.map(s=>'+ 依赖 '+s),...p.dependencies.removed.map(s=>'− 依赖 '+s)]
}
function describeChange(x){
  if(x.from)return [x.id+' · '+routeLabels[x.from]+' → '+routeLabels[x.to]]
  if(x.code)return [x.code+' · '+x.title,...x.where,x.fix]
  if(x.path){
    const label={modified:'修改',added:'新增',removed:'移出',unchecked:'未核实'}[x.change]
    return [label+' · '+x.name+' · '+x.path,x.uuid]
  }
  return [x.kind+' · '+x.id,...(x.before||[]).map(s=>'原来源  '+s),...x.where.map(s=>'现来源  '+s),
    ...(x.users||[]).map(s=>'仍在引用  '+s)]
}
const routeLabels={route:'有材料路径',conditional:'依赖条件',cycle:'循环待解',unknown:'起点待查',none:'未列为配方产出'}
const sourceLabels={egg:'可能由实体注册的刷怪蛋，需在游戏内确认',common:'假设常用原版材料可得',manual:'手动指定为已有材料',tag:'未找到支持的物品标签成员',
  missing:'未识别到行为包物品或方块定义',duplicate:'多份定义，需核对实际来源',source:'还没找到可用起点'}
const typeLabels={shaped:'有序合成',shapeless:'无序合成',furnace:'熔炉加工',smithing_transform:'锻造转化',trade:'交易',loot:'掉落',tag:'物品标签'}
function routeSummary(r){
  const c=r.counts
  return Object.keys(c).map(k=>routeLabels[k]+' '+c[k]).join(' · ')
}
const routeCaution='只追踪材料种类。原版起点是假设，掉落和交易还要核对触发条件。未验证数量、工作台、解锁、脚本和世界生成。'
function routeView(r){
  const items=new Map(r.items.map(x=>[x.id,x])),producers=new Map(),clues=new Map()
  const targets=r.items.filter(x=>x.target),recipes=r.rules.filter(x=>!x.conditional&&x.type!=='tag')
  function push(m,id,x){
    if(!m.has(id))m.set(id,[])
    m.get(id).push(x)
  }
  for(const h of r.hints)push(clues,h.id,h)
  for(const row of r.rules)for(const id of row.outputs)push(producers,id,row)
  function explain(id,selected){
    const queue=[id],seen=new Set(),lines=[],loops=new Set()
    for(let i=0;i<queue.length&&lines.length<70;i++){
      const current=queue[i],node=items.get(current)
      if(!node||seen.has(current))continue
      seen.add(current)
      const override=i===0?selected:null
      if(node.reason&&(!override||['missing','duplicate'].includes(node.reason)))lines.push(current+' · '+sourceLabels[node.reason])
      if(node.loop!=null&&!loops.has(node.loop)){
        loops.add(node.loop)
        const members=r.loops[node.loop]
        lines.push('循环涉及 '+members.slice(0,10).join('、')+(members.length>10?' 等 '+members.length+' 项':'')+'。请核对第一份材料的来源。')
      }
      const choices=producers.get(current)||[]
      const proof=override||r.rules[node.via]
      const show=proof?[proof]:node.reason&&node.reason!=='source'?[]:choices.slice(0,4)
      for(const row of show){
        const amount=row.inputs.length
        const inputs=amount?row.inputs.slice(0,15).join(' + ')+(amount>15?' …':''):typeLabels[row.type]
        lines.push(current+' ← '+inputs+'　· '+typeLabels[row.type]+(row.recipe?' '+row.recipe:''))
        lines.push(row.at)
        if(row.source)lines.push('触发线索  '+row.source.join(' → '))
        for(const x of row.inputs.slice(0,15))queue.push(x)
      }
      if(choices.length>show.length)lines.push(current+' 另有 '+(choices.length-show.length)+' 条候选，详见逐张配方或 JSON。')
      const hints=clues.get(current)||[]
      for(const h of hints.slice(0,2))lines.push('未找到触发来源 · '+typeLabels[h.type]+' · '+h.at)
    }
    if(lines.length>=70)lines.push('仅展示部分步骤，请结合 JSON 核对其余材料。')
    return lines
  }
  return {targets,recipes,producers,clues,explain}
}
const planStatuses={ready:'已列出备料',conditional:'依赖条件',blocked:'仍缺来源或数量',limit:'超过核算上限',unavailable:'未找到目标配方'}
const planReasons={...sourceLabels,cycle:'循环缺少起点',quantity:'无法确认单批数量',trade:'交易价格或数量未定',
  loot:'掉落次数与产量不确定',self:'目标本身也是原料，需另核起始数量',capacity:'数量或工序超过安全上限',recipe:'未找到所选配方',target:'目标未列为可制作的产出'}
const planCaution='按外部备料件数或加工批数比较，未计稀有度，也不保证全局最优。只复用明确返还的同 ID 物品。燃料、耐久、脚本与实际加载顺序未计入。'
function amounts(rows,signed=false){
  return rows.map(x=>x.id+' × '+(signed&&x.count>0?'+':'')+x.count).join('、')||'无'
}
function planSummary(x){
  return planStatuses[x.status]+(x.rawUnits===null?'':' · 需备 '+x.rawUnits+' 件 · '+x.batchCount+' 批')+
    (x.overBudget?' · 超出材料预算':'')
}
function demandText(request){
  return (request.targets||[request]).map(x=>x.target+' × '+x.count).join('、')
}
function deliveryLines(x){
  if(x.rawUnits===null||x.targets.length<2)return []
  return x.targets.map(t=>t.target+' × '+t.count+(t.shared?' · 共用产出 '+t.shared:'')+
    (t.count>t.shared?' · 配方 '+(t.recipe||'未命名配方'):''))
}
function routeComparison(x){
  const search=x.optimization
  if(!search)return null
  const base=search.baseline
  const mode=search.mode==='materials'?'优先省材料':'优先少做几批'
  const summary=mode+' · 核算 '+search.examined+' 个方案'
  const differences=[]
  if(base.rawUnits!==null&&x.rawUnits!==null){
    const units=base.rawUnits-x.rawUnits,batches=base.batchCount-x.batchCount
    if(units)differences.push((units>0?'少备 ':'多备 ')+Math.abs(units)+' 件')
    if(batches)differences.push((batches>0?'少做 ':'多做 ')+Math.abs(batches)+' 批')
  }
  const change=differences.length?'本方案'+differences.join('，')+'。':x.rawUnits!==null&&base.rawUnits!==null?'件数和批数与默认路线相同。':''
  const baseline=change?change+' 默认路线需备 '+base.rawUnits+' 件，共 '+base.batchCount+' 批。':'默认路线 · '+planSummary(base)
  const alternatives=search.alternatives.map(alt=>[
    planSummary(alt),'备料　'+amounts(alt.materials),...(alt.used.length?['库存　'+amounts(alt.used)]:[]),
    '配方　'+alt.recipes.join('、'),
    ...(alt.order.length>1?['目标顺序　'+alt.order.join(' → ')]:[]),
    ...(alt.partial?['备选仅列各项前 12 条，请核对完整配方。']:[])
  ])
  return {summary,baseline,alternatives,caution:search.truncated?'达到搜索或数量上限，仅比较了部分路线。':''}
}
function describeStep(s){
  return [(s.recipe||typeLabels[s.type]||'配方')+' · '+s.batches+' 批',
    amounts(s.needs)+' → '+amounts(s.produces),
    ...(s.returned?.length?['每批复用 '+amounts(s.returned)]:[]),
    (s.stations?.length?s.stations.join(' / ')+' · ':'')+s.at]
}
function auditDescription(hit){
  if(hit.seed)return ['疑似净增 · '+amounts(hit.gain),'起始需要 '+amounts(hit.seed),...hit.steps.flatMap(describeStep)]
  return ['同产量用料差异 · '+amounts([hit.output]),'用料较多',...describeStep(hit.higher),'用料较少',...describeStep(hit.lower)]
}
if(typeof module!=='undefined')module.exports={groupsOfChanges,describePair,describeChange,routeLabels,routeSummary,routeView,routeCaution,
  planSummary,planReasons,planCaution,amounts,describeStep,auditDescription,demandText,deliveryLines,routeComparison}
