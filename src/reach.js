'use strict'
const {solve}=require('./routes')
const {since}=require('./recipes')
const {sourceIndex}=require('./sources')

// A short, inspectable assumption list, not a vanilla registry or a survival guarantee.
const commonIDs=new Set(('stick bamboo oak_log oak_planks cobblestone stone dirt sand gravel coal charcoal '+
  'iron_ingot gold_ingot copper_ingot diamond emerald redstone string leather feather flint paper sugar_cane '+
  'sugar wheat wheat_seeds carrot potato apple egg bowl glass water_bucket milk_bucket bone bone_meal').split(' ').map(s=>'minecraft:'+s))
const identifier=/^[a-z0-9_.-]+:[a-z0-9_./-]+(?::-?\d+)?$/i
function material(x,legacy=false){
  if(typeof x==='string')return identifier.test(x)?x:null
  if(!x||typeof x!=='object'||Array.isArray(x))return null
  if(x.count!=null&&(!Number.isSafeInteger(x.count)||x.count<=0))return null
  if(typeof x.tag==='string'&&x.tag.trim()&&!x.item)return '#'+x.tag
  if(typeof x.item!=='string'||!identifier.test(x.item))return null
  if(legacy&&x.data!=null&&x.data!==0)return Number.isSafeInteger(x.data)?x.item+':'+x.data:null
  return x.item
}
function batchParts(parts,legacy,shape){
  const sums=new Map()
  for(const part of parts){
    const id=material(part,legacy),amount=part?.count??1
    if(!id||!Number.isSafeInteger(amount)||amount<=0||(shape&&amount!==1))return null
    const sum=(sums.get(id)||0)+amount
    if(!Number.isSafeInteger(sum))return null
    sums.set(id,sum)
  }
  return [...sums].map(([id,count])=>({id,count}))
}
function reachIndex({starts=[],common=true}={}){
  if(!Array.isArray(starts)||starts.length>256||starts.some(s=>typeof s!=='string'||!identifier.test(s)||s.length>256))
    throw Error('起点请填写命名空间和物品 ID，例如 demo:seed。最多 256 个。')
  const manual=new Set(starts),definitions=new Map(),rules=[],hints=[],skips=[]
  const members=new Map(),recipeCounts=new Map()
  let skipped=0,links=0,truncated=false
  function skip(at,reason){
    skipped++
    if(skips.length<100)skips.push({at,reason})
  }
  function rule(entry){
    const {at,inputs,outputs}=entry
    if(!outputs.length||outputs.some(x=>!x||(x.startsWith('#')&&entry.type!=='tag'))||inputs.some(x=>!x)){
      skip(at,'材料或产出 ID 无法确认');return
    }
    if(rules.length>=12000||links+inputs.length+outputs.length>60000){truncated=true;return}
    links+=inputs.length+outputs.length
    rules.push({...entry,inputs:[...new Set(inputs)],outputs:[...new Set(outputs)]})
  }
  function tradeBatch(wants,gives){
    function fixed(x){
      const count=x.quantity===undefined?1:x.quantity
      if(!Number.isSafeInteger(count)||count<=0||x.count!==undefined||x.functions?.length||x.filters)return null
      return {item:x.item,count}
    }
    const inputs=batchParts(wants.map(fixed)),outputs=batchParts(gives.map(fixed))
    return inputs&&outputs?{inputs,outputs}:null
  }
  const sources=sourceIndex({material,tradeBatch,rule,skip,hint:x=>{if(hints.length<2000)hints.push(x);else truncated=true}})
  function observe(j,path,at,usable){
    sources.observe(j,path,at,usable)
    if(!usable)return
    for(const field of ['minecraft:item','minecraft:block']){
      const id=j[field]?.description?.identifier
      const folder=field==='minecraft:item'?'items/':'blocks/'
      if(typeof id!=='string'||!path.startsWith(folder)||!path.endsWith('.json'))continue
      definitions.set(id,(definitions.get(id)||0)+1)
      const tags=j[field].components?.['minecraft:tags']?.tags
      if(field!=='minecraft:item'||!Array.isArray(tags)||typeof j.format_version!=='string'||!since(j.format_version,20,50))continue
      for(const tag of new Set(tags)){
        if(typeof tag!=='string'||!tag.trim())continue
        const key='#'+tag
        if(!members.has(key))members.set(key,[])
        members.get(key).push({id,at})
      }
    }
  }
  function recipe(key,r,parsed,path,at,usable){
    if(!usable||!/^recipes\/.+\.json$/i.test(path)){skip(at,'需要明确的行为包配方文件');return}
    const type=key.slice('minecraft:recipe_'.length)
    const name=r.description?.identifier
    if(typeof name==='string'&&name)recipeCounts.set(name,(recipeCounts.get(name)||0)+1)
    if(type==='smithing_transform'&&r.template&&r.base&&r.addition&&r.result){
      parsed={inputs:[r.template,r.base,r.addition],out:[r.result]}
    }
    if(!parsed){skip(at,'配方类型暂不支持或格式不完整');return}
    const inputs=batchParts(parsed.slots||parsed.inputs,parsed.legacy,!!parsed.slots)
    const outputs=batchParts(parsed.out,parsed.legacy,false)
    const batch=inputs&&outputs?{inputs,outputs}:null
    const reviewable=[...parsed.inputs,...parsed.out].every(v=>typeof v==='string'||
      (v&&typeof v==='object'&&Object.keys(v).every(k=>['item','count'].includes(k))))
    rule({type,at,batch,reviewable,recipe:typeof name==='string'?name:'',stations:Array.isArray(r.tags)?r.tags.filter(x=>typeof x==='string'):[],
      inputs:parsed.inputs.map(v=>material(v,parsed.legacy)),outputs:parsed.out.map(v=>material(v,parsed.legacy))})
  }
  function report(partial,spawnable){
    const active=rules.filter(r=>{
      if(!(recipeCounts.get(r.recipe)>1))return true
      skip(r.at,'配方 ID 重复，无法确定生效来源')
      return false
    })
    rules.length=0
    for(const r of active)rules.push(r)
    const usedTags=new Set()
    for(const r of rules)for(const id of r.inputs)if(id.startsWith('#'))usedTags.add(id)
    for(const tag of usedTags)for(const {id,at} of members.get(tag)||[]){
      rule({type:'tag',at,inputs:[id],outputs:[tag]})
    }
    sources.finish()
    const assumed=new Set()
    function initial(id){
      if(manual.has(id))return {status:'route',reason:'manual'}
      if(common&&commonIDs.has(id)){assumed.add(id);return {status:'route',reason:'common'}}
      if(id.startsWith('#'))return members.has(id)?{status:'unknown'}:{status:'unknown',reason:'tag'}
      const count=definitions.get(id.replace(/^([^:]+:[^:]+):-?\d+$/,'$1'))
      if(spawnable?.has(id))return {status:'unknown',reason:'egg'}
      if(!id.startsWith('minecraft:')&&!count)return {status:'unknown',reason:'missing'}
      if(count>1)return {status:'unknown',reason:'duplicate'}
      return {status:'unknown'}
    }
    for(const r of rules)if(r.reviewable){
      r.reviewable=r.inputs.concat(r.outputs).every(id=>!id.startsWith('#')&&id.split(':').length===2&&
        (id.startsWith('minecraft:')||definitions.get(id)===1))
    }
    const graph=solve(rules,initial)
    return {...graph,common,assumed:[...assumed],starts:[...manual],hints,skips,skipped,truncated,
      incomplete:!!(partial||skipped||truncated)}
  }
  return {recipe,observe,report}
}
module.exports={reachIndex}
