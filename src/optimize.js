'use strict'
// Try whole plans. Only branch at decisions that the current ledger actually uses.
// Each queued state owns a fixed target order and overrides for a subset of IDs.
function compareRoutes(targets,mode,evaluate,combined){
  const maxPlans=96,maxWork=450000
  const rank={ready:0,conditional:1,blocked:2,limit:3,unavailable:4}
  const [first,second]=mode==='batches'?['batchCount','rawUnits']:['rawUnits','batchCount']
  function compare(x,y){
    return rank[x.status]-rank[y.status]||(x.rawUnits===null?0:x[first]-y[first]||x[second]-y[second])
  }
  const queue=[],seen=new Set(),numbers=new Map()
  function number(value){
    if(!numbers.has(value))numbers.set(value,numbers.size)
    return numbers.get(value)
  }
  let truncated=false,work=0,best,baseline,examined=0
  function enqueue(order,overrides){
    const key=order.map(number).join(',')+'|'+[...overrides].map(([id,row])=>number(id)+':'+number(row)).sort().join(',')
    if(seen.has(key))return
    if(queue.length===maxPlans){truncated=true;return}
    seen.add(key)
    queue.push({order,overrides})
  }
  enqueue(targets,new Map())
  if(combined.size)enqueue(targets,combined)
  // Rotate each target to the front to expose shared outputs, without factorial growth.
  for(let i=1;i<targets.length;i++)enqueue([...targets.slice(i),...targets.slice(0,i)],new Map())
  if(targets.length>2)enqueue([...targets].reverse(),new Map())
  const shortlist=[]
  function summary(x){
    const recipes=[...new Set(x.steps.map(s=>s.recipe||s.at))]
    const steps=x.steps.slice(0,12).map(s=>({...s,needs:s.needs.slice(0,12),produces:s.produces.slice(0,12),
      returned:s.returned.slice(0,12),stations:s.stations.slice(0,12)}))
    const partial=x.steps.length>12||x.materials.length>12||x.used.length>12||
      x.steps.some(s=>s.needs.length>12||s.produces.length>12||s.returned.length>12||s.stations.length>12)
    return {status:x.status,rawUnits:x.rawUnits,batchCount:x.batchCount,order:x.targets?.map(g=>g.target)||[],
      recipes:recipes.slice(0,12),materials:x.materials.slice(0,12),used:x.used.slice(0,12),steps,partial}
  }
  for(const {order,overrides} of queue){
    if(work>=maxWork){truncated=true;break}
    const branched=new Set()
    function branch(id,selected,others){
      if(queue.length===maxPlans&&truncated||overrides.has(id)||branched.has(id))return
      branched.add(id)
      for(const row of others){
        if(row===selected)continue
        enqueue(order,new Map(overrides).set(id,row))
        if(queue.length===maxPlans&&truncated)break
      }
    }
    const x=evaluate(order,overrides,branch,n=>{work+=n})
    examined++
    if(x.status==='limit')truncated=true
    if(!best){best=x;baseline=summary(x)}
    else if(compare(x,best)<0)best=x
    if(x.rawUnits===null)continue
    const brief=summary(x)
    // Ignore cosmetic reorderings with the same routes and bill of materials.
    const key=[x.status,x.rawUnits,x.batchCount,...brief.recipes.map(number).sort(),'/',
      ...brief.materials.map(y=>number(y.id)+':'+y.count).sort(),'/',
      ...brief.used.map(y=>number(y.id)+':'+y.count).sort()].join(',')
    if(shortlist.some(row=>row.key===key))continue
    shortlist.push({key,brief})
    shortlist.sort((a,b)=>compare(a.brief,b.brief))
    if(shortlist.length>4)shortlist.pop()
  }
  best.optimization={mode,examined,truncated,baseline,alternatives:shortlist.slice(1).map(x=>x.brief)}
  return best
}
if(typeof module!=='undefined')module.exports={compareRoutes}
