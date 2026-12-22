'use strict'
const list=x=>Array.isArray(x)?x:[]
const text=x=>typeof x==='string'&&x.length>0
function positive(x){
  if(x===undefined)return true
  const max=typeof x==='object'?x?.max:x
  return Number.isFinite(max)&&max>0
}
function enabled(x){
  return positive(x?.count)&&positive(x?.quantity)&&list(x?.conditions).every(c=>c?.condition!=='random_chance'||positive(c.chance))&&
    list(x?.functions).every(f=>f?.function!=='set_count'||positive(f.count))
}

// Only use recognized component references as conditional roots. An orphan table may
// be activated elsewhere, so expose it as a clue without propagating it as supply.
function sourceIndex({material,tradeBatch,rule,skip,hint}){
  const tables=new Map(),roots=new Map()
  function bind(path,at,prefix){
    if(text(path)&&path.startsWith(prefix+'/')&&!roots.has(path))roots.set(path,at)
  }
  function components(obj,at,block){
    const loot=obj?.['minecraft:loot']
    bind(block?loot:loot?.table,at,'loot_tables')
    if(!block)for(const k of ['minecraft:trade_table','minecraft:economy_trade_table']){
      bind(obj?.[k]?.table,at,'trading')
    }
  }
  function observe(j,path,at,usable){
    if(/^(?:trading|loot_tables)\/.+\.json$/i.test(path)){
      if(!usable||tables.has(path)){
        tables.set(path,null)
        skip(at,'来源表读取不完整或同路径有多个候选')
      }else tables.set(path,{j,at})
      return
    }
    if(!usable)return
    const entity=path.startsWith('entities/')&&j?.['minecraft:entity']
    if(entity?.description?.identifier){
      components(entity.components,at,false)
      for(const [k,v] of Object.entries(entity.component_groups||{}))components(v,at+' · '+k,false)
    }
    const block=path.startsWith('blocks/')&&j?.['minecraft:block']
    if(block?.description?.identifier){
      components(block.components,at,true)
      for(const [i,p] of list(block.permutations).entries())components(p?.components,at+' · permutations['+i+']',true)
    }
  }
  function readLoot(j,at,emit,follow){
    const todo=[{pools:j?.pools,at}]
    while(todo.length){
      const row=todo.pop()
      if(!Array.isArray(row.pools)){skip(row.at,'掉落表缺少 pools');continue}
      for(const [i,p] of row.pools.entries()){
        if(!positive(p?.rolls)||!enabled(p))continue
        if(!Array.isArray(p?.entries)){skip(row.at,'掉落池缺少 entries');continue}
        for(const [k,e] of p.entries.entries()){
          if(!enabled(e)||!positive(e?.weight)||e?.type==='empty')continue
          const loc=row.at+' · pools['+i+'].entries['+k+']'
          if(e?.type==='item'&&text(e.name))emit({at:loc,type:'loot',inputs:[],outputs:[material(e.name)]})
          else if(e?.type==='loot_table'&&Array.isArray(e.pools))todo.push({pools:e.pools,at:loc})
          else if(e?.type==='loot_table'&&text(e.name)&&e.name.startsWith('loot_tables/'))follow(e.name,loc)
          else skip(loc,'无法识别的掉落条目')
        }
      }
    }
  }
  function readTrades(j,at,emit){
    if(!Array.isArray(j?.tiers)){skip(at,'交易表缺少 tiers');return}
    for(const [i,tier] of j.tiers.entries()){
      for(const [g,group] of [tier,...list(tier?.groups)].entries()){
        if(!positive(group?.num_to_select))continue
        for(const [k,t] of list(group?.trades).entries()){
          const loc=at+' · tiers['+i+']'+(g?'.groups['+(g-1)+']':'')+'.trades['+k+']'
          if(!positive(t?.max_uses))continue
          const wants=list(t?.wants),gives=list(t?.gives)
          if(!wants.length||!gives.length||[...wants,...gives].some(x=>!text(x?.item)||!enabled(x)||x.choice)){
            skip(loc,'交易材料、备选项或产出未能核实');continue
          }
          emit({at:loc,type:'trade',batch:tradeBatch(wants,gives),inputs:wants.map(x=>material(x.item)),outputs:gives.map(x=>material(x.item))})
        }
      }
    }
  }
  function finish(){
    const queue=[],seen=new Set()
    function enqueue(path,source){
      if(seen.has(path))return
      seen.add(path)
      if(tables.get(path))queue.push({path,source})
      else if(!tables.has(path))skip(source.at,'未找到来源表 '+path)
    }
    for(const [path,at] of roots)enqueue(path,{at})
    // Keep parent links to avoid copying a chain per nested table.
    for(let i=0;i<queue.length;i++){
      const {path,source}=queue[i],{at,j}=tables.get(path)
      const trace=[]
      let cur=source
      while(cur&&trace.length<12){trace.push(cur.at);cur=cur.parent}
      if(cur)trace.push('…')
      trace.reverse()
      const emit=r=>rule({...r,conditional:true,source:trace})
      if(path.startsWith('trading/'))readTrades(j,at,emit)
      else readLoot(j,at,emit,(name,loc)=>enqueue(name,{at:loc,parent:source}))
    }
    for(const [path,t] of tables){
      if(!t||seen.has(path))continue
      const emit=r=>{for(const id of r.outputs)if(id)hint({id,type:r.type,at:r.at})}
      if(path.startsWith('trading/'))readTrades(t.j,t.at,emit)
      else readLoot(t.j,t.at,emit,()=>{})
    }
  }
  return {observe,finish}
}
module.exports={sourceIndex}
