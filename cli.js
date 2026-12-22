#!/usr/bin/env node
'use strict'
const fs=require('node:fs/promises'),path=require('node:path')
const {collect,archiveRE,maxFiles}=require('./src/read')
const {snapshot,preview,compare}=require('./src/changes')
const {planReport,parseStock}=require('./src/plan')
const {planSummary,planReasons,planCaution,amounts,describeStep,auditDescription,demandText,deliveryLines,routeComparison}=require('./src/presentation')
const {groupsOfChanges,describePair,describeChange,routeLabels,routeSummary,routeView,routeCaution}=require('./src/presentation')
const {worldKind}=require('./src/worlds')
async function group(arg,remaining){
  const list=[]
  async function walk(p,name){
    const stat=await fs.lstat(p)
    if(stat.isSymbolicLink())throw Error('请移除符号链接后重试')
    if(stat.isDirectory()){
      for(const f of (await fs.readdir(p)).sort())await walk(path.join(p,f),name+'/'+f)
    }else if(stat.isFile()){
      if(list.length>=remaining)throw Error('输入超过 '+maxFiles+' 个文件，请按模组和依赖分批检查')
      list.push({path:name,size:stat.size,read:()=>fs.readFile(p)})
    }
  }
  const p=path.resolve(arg)
  if(!(await fs.lstat(p)).isDirectory()&&!archiveRE.test(p)&&!worldKind(path.basename(p)))throw Error('请提供文件夹、模组压缩包、world_behavior_packs.json 或 world_resource_packs.json')
  await walk(p,path.basename(p)||'root')
  return list
}
const help=[
  '材料计划  --plan shop:box [--count 9] [--recipe shop:make] [--stock shop:paper=2] [--budget 10]',
  '多目标  --plan shop:box --count 9 --plan shop:paper --count 3 [--optimize materials|batches|default]',
  '每个 --plan 后可跟数量和配方，共用库存及预算。多目标默认省材料，单目标默认使用原路线。',
  '可选配方参数  --start demo:seed,minecraft:stick 指定已有材料，--no-common 关闭常用原版起点',
  'node cli.js [--json] <目录或压缩包> [world_behavior_packs.json] [world_resource_packs.json] [...]',
  'node cli.js [--json] --preview 2,3 <与首次检查相同的输入，顺序不变>',
  'node cli.js [--json] --compare <旧版输入...> --to <新版输入...>'
].join('\n')
async function scan(files,reachOptions,upgrade=false){
  if(!files.length||files.some(f=>f.startsWith('--')))throw Error(help)
  const groups=[]
  let remaining=maxFiles
  for(const f of files){
    const rows=await group(f,remaining)
    remaining-=rows.length
    groups.push(rows)
  }
  const input=await collect(groups,{compareImages:upgrade})
  return snapshot({...input,reachOptions},{upgrade})
}
async function run(tokens){
  const reachOptions={starts:[],common:true},args=[]
  for(let i=0;i<tokens.length;i++){
    if(tokens[i]==='--no-common')reachOptions.common=false
    else if(tokens[i]==='--start'){
      if(!tokens[i+1]||tokens[i+1].startsWith('--'))throw Error(help)
      reachOptions.starts.push(...tokens[++i].split(',').map(s=>s.trim()))
    }else args.push(tokens[i])
  }
  const load=(files,upgrade)=>scan(files,reachOptions,upgrade)
  if(args[0]==='--preview'){
    if(!/^[1-9]\d*(,[1-9]\d*)*$/.test(args[1]||''))throw Error(help)
    return preview(await load(args.slice(2)),args[1].split(',').map(Number))
  }
  if(args[0]==='--compare'){
    const split=args.indexOf('--to')
    if(split<=1||split===args.length-1)throw Error(help)
    return compare(await load(args.slice(1,split),true),await load(args.slice(split+1),true))
  }
  return (await load(args)).report
}
function printChanges(r){
  const previewing=r.kind==='preview'
  console.log(previewing?'卸载预演 · 临时停用 '+r.disabled.map(i=>'['+i+'] '+r.before.packs[i-1].name).join('、'):'升级差异')
  console.log(r.caution)
  if(r.incomplete)console.log('部分内容未核实，结果可能不完整。')
  if(r.before.truncated||r.after.truncated||r.changes.truncated)console.log('明细已截断，请分批检查。')
  const c=r.changes
  console.log('发现 '+r.before.total+' → '+r.after.total+'，延续 '+c.unchanged)
  for(const p of r.pairs||[])console.log(describePair(r,p).join('\n  '))
  for(const [group,label] of Object.entries(groupsOfChanges)){
    if(!c.counts[group])continue
    console.log('\n'+label+' · '+c.counts[group])
    for(const x of c[group])console.log('  '+describeChange(x).join('\n    '))
  }
  console.log(previewing?'\n预演后检查':'\n新版检查')
}
function printPaths(r){
  const view=routeView(r)
  if(!view.targets.length&&!r.skipped&&!r.truncated)return
  console.log('\n配方可达性 · '+routeSummary(r))
  console.log(routeCaution)
  if(r.assumed.length)console.log('本次假设可得  '+r.assumed.join('、'))
  if(r.starts.length)console.log('手动起点  '+r.starts.join('、'))
  if(r.incomplete)console.log('分析可能不完整 · 跳过 '+r.skipped+' 项'+(r.truncated?' · 已达到分析上限':''))
  for(const row of r.skips.slice(0,10))console.log('  '+row.reason+' · '+row.at)
  for(const x of view.targets.slice(0,100)){
    console.log('['+routeLabels[x.status]+'] '+x.id)
    for(const line of view.explain(x.id))console.log('  '+line)
  }
  if(view.targets.length>100)console.log('仅展示前 100 个目标，完整索引见 --json。')
}
function planOptions(args){
  const input=[],options={},targets=[]
  const keys=new Map([['--plan','target'],['--count','count'],['--recipe','recipe'],
    ['--stock','stock'],['--budget','budget'],['--optimize','optimize']])
  let row={}
  for(let i=0;i<args.length;i++){
    const key=keys.get(args[i])
    if(!key){input.push(args[i]);continue}
    const v=args[++i]
    if(key==='target'){
      if(row.target)row={}
      targets.push(row)
    }
    const dest=['target','count','recipe'].includes(key)?row:options
    if(!v||v.startsWith('--')||Object.hasOwn(dest,key))throw Error(help)
    if(key==='budget'||key==='count'){
      if(!/^\d+$/.test(v))throw Error('数量和预算应为正整数。')
      dest[key]=Number(v)
    }else dest[key]=key==='stock'?parseStock(v):v
  }
  if(targets.length)options.targets=targets
  else if(Object.keys(options).length||Object.keys(row).length)throw Error(help)
  return {input,options}
}
function printProduction(review,plan){
  for(const x of [...review.gains,...review.costs].slice(0,60))console.log('\n'+auditDescription(x).join('\n  '))
  if(review.gains.length||review.costs.length)console.log('仅供静态复核，请核对工作台、优先级和实际加载情况。')
  if(review.truncated||review.gains.length+review.costs.length>60)console.log('审查或展示达到上限，请分批检查。')
  if(!plan)return
  const {request,current:x,before,delta}=plan
  console.log('\n生产计划 · '+demandText(request)+'\n'+planSummary(x)+'\n'+planCaution)
  if(before)console.log('原计划 · '+planSummary(before))
  if(delta)console.log('备料变化 · '+amounts(delta.materials,true))
  if(x.reason)console.log((x.target?x.target+' · ':'')+planReasons[x.reason])
  for(const line of deliveryLines(x))console.log('目标 · '+line)
  const search=routeComparison(x)
  if(search){
    console.log(search.summary+'\n'+search.baseline)
    if(search.caution)console.log(search.caution)
    for(const lines of search.alternatives)console.log('备选 · '+lines.join('\n  '))
  }
  for(const row of x.missing)console.log('[待核对] '+amounts([row])+' · '+planReasons[row.reason])
  if(x.batchCount===null)return
  console.log('需备材料 · '+amounts(x.materials)+'\n动用库存 · '+amounts(x.used)+'\n余料 · '+amounts(x.surplus))
  for(const s of x.steps)console.log(describeStep(s).join('\n  '))
}
async function main(){
  const args=process.argv.slice(2),json=args.includes('--json')
  if(args.includes('--help')){console.log(help);return}
  const {input,options}=planOptions(args.filter(s=>s!=='--json'))
  const result=await run(input)
  if(options.targets)result.plan=planReport(result,options)
  const r=result.after||result
  if(json)console.log(JSON.stringify(result,null,2))
  else{
    if(result.kind)printChanges(result)
    if(!result.kind)r.packs.forEach((p,i)=>console.log('['+(i+1)+'] '+p.name+' '+p.version+' · '+p.source+p.root+'manifest.json'))
    const c=r.coverage,labels={error:'错误',warn:'需核对',note:'提示'}
    console.log('Bedrock Inspector '+r.version+' · '+r.packs.length+' 个包，'+r.total+' 项发现')
    console.log('JSON '+r.json+'（宽松解析 '+c.relaxed+'），失败 '+c.invalid+'，未归包 '+c.unassigned+'，读取异常 '+c.readErrors)
    console.log('贴图 '+c.images+'，已比对摘要 '+c.compared+'，语言文件 '+c.languages+'，材质文件 '+c.materials+'，脚本入口 '+c.scriptEntries+'，未读取脚本正文 '+c.scripts+'，其他 '+c.other)
    console.log('附着物 '+c.attachables+'，渲染控制器 '+c.renderControllers+'，原版样例同名引用 '+c.vanilla.reduce((n,x)=>n+x.count,0)+' 处。明细见 JSON。')
    for(const w of r.worldLists)console.log('[世界清单] '+w.source+' · '+(w.invalid?'格式不正确':w.entries.length+' 个条目，匹配 '+w.entries.filter(e=>e.status==='matched').length))
    for(const path of c.relaxedFiles)console.log('[宽松解析] '+path)
    for(const x of r.issues)console.log('['+labels[x.level]+' · '+x.code+'] '+x.title+'\n  '+x.where.join('\n  ')+'\n  '+x.fix)
    if(r.truncated)console.log('仅显示 2000 项，优先保留错误和警告')
    printPaths(r.reachability)
    printProduction(r.production,result.plan)
  }
  if(r.counts.error||result.before?.counts.error)process.exitCode=1
}
main().catch(e=>{console.error(e.message);process.exitCode=2})
