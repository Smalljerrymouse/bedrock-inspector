'use strict'
// Pure planning over an existing report, shared by the CLI and offline page.
const batchPlanner=(()=>{
  const idRE=/^[a-z0-9_.-]+:[a-z0-9_./-]+(?::-?\d+)?$/i
  const isID=id=>typeof id==='string'&&id.length<=256&&idRE.test(id)
  const valid=n=>Number.isSafeInteger(n)&&n>0&&n<=1000000
  const limit=Symbol('planning limit')
  const batchesFor=(n,amount)=>Number((BigInt(n)+BigInt(amount)-1n)/BigInt(amount))
  function safe(n){
    if(!Number.isSafeInteger(n)||n<0)throw limit
    return n
  }
  const add=(m,id,n)=>m.set(id,safe((m.get(id)||0)+n))
  const list=m=>[...m].filter(([,count])=>count).map(([id,count])=>({id,count}))
  function take(m,id,requested){
    const have=m.get(id)||0,taken=Math.min(have,requested)
    if(taken)m.set(id,have-taken)
    return taken
  }
  function parseStock(text){
    if(!text.trim())return []
    return text.split(/[,，、\n]/).map(part=>{
      const match=/^([^=]+)=(\d+)$/.exec(part.trim().replace(/\s*=\s*/g,'='))
      if(!match)throw Error('库存请写成 demo:seed=3，多种材料用逗号分隔。')
      return {id:match[1],count:Number(match[2])}
    })
  }
  function requestOf(options){
    const {stock=[],budget=null}=options
    if(options.targets!==undefined&&['target','count','recipe'].some(k=>Object.hasOwn(options,k)))
      throw Error('请只传一份目标清单。')
    const rows=options.targets===undefined?[options]:options.targets
    if(!Array.isArray(rows)||!rows.length||rows.length>16)throw Error('一次支持 1 至 16 个生产目标。')
    const ids=new Set(),targets=[]
    for(const row of rows){
      const {target,count=1,recipe=''}=row||{}
      if(!isID(target))throw Error('请填写完整的目标物品 ID。')
      if(ids.has(target))throw Error('目标重复，请合并 '+target+' 的数量。')
      if(!valid(count))throw Error('新做数量须为 1 至 1000000 的整数。')
      if(typeof recipe!=='string')throw Error('请选择目标配方。')
      ids.add(target)
      targets.push({target,count,recipe})
    }
    const {optimize=targets.length>1?'materials':'default'}=options
    if(!['default','materials','batches'].includes(optimize))throw Error('路线策略可选 default、materials 或 batches。')
    if(budget!==null&&(!Number.isSafeInteger(budget)||budget<=0))throw Error('材料预算须为正整数。')
    if(!Array.isArray(stock)||stock.length>256)throw Error('库存最多支持 256 项。')
    const seen=new Set()
    for(const row of stock){
      if(!isID(row?.id)||!valid(row.count)||seen.has(row.id))throw Error('请核对库存 ID 和数量，每项填写一次，数量限 1 至 1000000。')
      seen.add(row.id)
    }
    return {...(targets.length===1?targets[0]:{targets}),stock,budget,optimize}
  }
  function unavailable(reason,status='unavailable'){
    return {status,reason,materials:[],used:[],surplus:[],missing:[],conditions:[],steps:[],rawUnits:null,batchCount:null}
  }
  function calculate(report,request){
    const graph=report.reachability
    const items=new Map(graph.items.map(x=>[x.id,x]))
    // Inventory can establish a route through an unsolved loop or a tag. Mark those
    // item types only for provenance, then debit the actual units in the ledger below.
    if(request.stock.length){
      const stocked=new Set(request.stock.map(x=>x.id))
      const solveRoutes=typeof module==='undefined'?solve:require('./routes').solve
      const trial=solveRoutes(graph.rules.map(({inputs,outputs,type,conditional})=>({inputs,outputs,type,conditional})),id=>{
        const x=items.get(id)
        if(stocked.has(id)||x.reason==='manual'||x.reason==='common')return {status:'route'}
        if(['tag','missing','duplicate','egg'].includes(x.reason))return {status:'unknown',reason:x.reason}
        return {status:'unknown'}
      })
      for(const item of trial.items){
        if(item.via!==undefined&&items.get(item.id).via===undefined)items.set(item.id,item)
      }
    }
    const recipes=new Map(),members=new Map()
    for(const row of graph.rules)if(row.type==='tag'){
      const tag=row.outputs[0]
      if(!members.has(tag))members.set(tag,[])
      members.get(tag).push(row.inputs[0])
    }
    for(const rule of graph.rules)if(rule.batch!==undefined&&!rule.conditional){
      for(const id of rule.outputs){
        if(!recipes.has(id))recipes.set(id,[])
        recipes.get(id).push(rule)
      }
    }
    const targets=request.targets||[request],pins=new Map(),defaults=new Map()
    for(const {target,recipe} of targets){
      const rows=recipes.get(target)||[]
      const pin=recipe&&rows.find(x=>x.recipe===recipe)
      if(!rows.length||(recipe&&!pin))return {...unavailable(recipe?'recipe':'target'),target}
      if(pin)pins.set(target,pin)
    }
    const rank={route:0,conditional:1,unknown:2,cycle:3}
    function preferred(id){
      if(!defaults.has(id))defaults.set(id,select(id,recipes.get(id)||[]))
      return defaults.get(id)
    }
    function select(id,rows){
      const chosen=graph.rules[items.get(id)?.via]
      if(chosen&&rows.includes(chosen)&&chosen.batch)return chosen
      return rows.reduce((best,x)=>!best||(!best.batch&&x.batch)||
        (!!best.batch===!!x.batch&&rank[x.status]<rank[best.status])?x:best,null)
    }
    const context={graph,items,recipes,members,pins,preferred,request}
    function evaluate(order,choices,branch,charge){
      try{return simulate(context,order,choices,branch,charge)}
      catch(e){if(e===limit)return unavailable('capacity','limit');throw e}
    }
    if(request.optimize==='default')return evaluate(targets,new Map(),()=>{},()=>{})
    const search=typeof module==='undefined'?compareRoutes:require('./optimize').compareRoutes
    return search(targets,request.optimize,evaluate,directChoices(context,targets))
  }
  // A wide order can use up the queue on single substitutions. Try improving
  // all direct recipes together as well. This estimate never sets the total:
  // inventory, byproducts and the selected order are replayed by simulate.
  function directChoices({request,recipes,pins,items,preferred},targets){
    const combined=new Map()
    if(targets.length<2)return combined
    const byBatch=request.optimize==='batches'
    for(const {target,count} of targets){
      const rows=recipes.get(target)
      if(pins.has(target)||rows.length<2)continue
      let best
      for(const row of rows){
        if(row.batch?.outputs.length!==1)continue
        const {inputs,outputs}=row.batch
        if(!inputs.every(x=>x.id!==target&&['common','manual'].includes(items.get(x.id)?.reason)))continue
        const batches=batchesFor(count,outputs[0].count)
        const units=inputs.reduce((sum,x)=>sum+x.count,0)*batches
        if(!Number.isSafeInteger(units))continue
        const first=byBatch?batches:units,second=byBatch?units:batches
        if(!best||first<best.first||(first===best.first&&second<best.second))best={first,second,row}
      }
      if(best&&best.row!==preferred(target))combined.set(target,best.row)
    }
    return combined
  }
  // Move a repeated recipe forward only if no intervening step produced one of
  // its inputs. Keep original indexes even after moves, making the check conservative.
  function groupSteps(steps,producers){
    const result=[],previous=new Map(),lastOutput=new Map()
    function fits(a,b){
      return a.every((x,i)=>Number.isSafeInteger(x.count+b[i].count))
    }
    function join(a,b){
      for(const [i,x] of a.entries())x.count+=b[i].count
    }
    for(const [i,step] of steps.entries()){
      const producer=producers.get(step),prev=previous.get(producer)
      const merge=prev&&!step.needs.some(x=>lastOutput.get(x.id)>prev.index)&&
        fits(prev.step.needs,step.needs)&&fits(prev.step.produces,step.produces)
      if(merge){
        join(prev.step.needs,step.needs)
        join(prev.step.produces,step.produces)
        prev.step.batches+=step.batches
      }else{
        result.push(step)
        if(!step.returned.length&&!producer.conditional&&!producer.inputs.some(x=>x.startsWith('#')))
          previous.set(producer,{step,index:i})
      }
      for(const row of step.produces)lastOutput.set(row.id,i)
    }
    return result
  }
  function simulate(context,order,choices,branch,charge){
    const {graph,items,recipes,members,pins,preferred,request:{stock,budget}}=context
    const initial=new Map(stock.map(x=>[x.id,x.count])),used=new Map(),left=new Map(),materials=new Map()
    // fresh is the subset of left eligible for new deliveries. Returned tools
    // and coproducts of a different pinned recipe may still be used as inputs.
    const fresh=new Map(),targets=[]
    const steps=[],producers=new Map(),gaps=new Map(),conditions=new Map(),active=new Set()
    let batchCount=0,work=0
    function gap(id,n,reason){
      const row=gaps.get(id)
      if(row)row.count=safe(row.count+n)
      else gaps.set(id,{id,count:n,reason})
    }
    let visits=0
    function tick(count){
      charge(count)
      visits+=count
      if(visits>180000)throw limit
    }
    function tagChoice(id,needed){
      if(!id.startsWith('#'))return id
      if(choices.has(id))return choices.get(id)
      const member=pickMember(id,needed)
      branch(id,member,members.get(id)||[])
      return member
    }
    function pickMember(id,needed){
      for(const x of members.get(id)||[]){
        tick(1)
        if((left.get(x)||0)+(initial.get(x)||0)>=needed)return x
      }
      const tag=graph.rules[items.get(id)?.via]
      return tag?.type==='tag'?tag.inputs[0]:id
    }
    function route(id,root){
      if(pins.has(id))return pins.get(id)
      const selected=choices.get(id)||(!root&&graph.rules[items.get(id)?.via])||preferred(id)
      const other=recipes.get(id)
      if(other)branch(id,selected,other)
      return selected
    }
    const eligibleTarget=item=>item&&!['missing','duplicate','tag','egg'].includes(item.reason)
    function eligible(id,row){
      return !row.conditional&&(!pins.has(id)||pins.get(id)===row)
    }
    function expand(row,id,n,job){
      if(!row.batch){gap(id,n,'quantity');return}
      tick(row.batch.inputs.length+row.batch.outputs.length)
      const inputs=new Map(),outputs=new Map(row.batch.outputs.map(x=>[x.id,x.count]))
      const amount=outputs.get(id)
      const batches=batchesFor(n,amount)
      for(const part of row.batch.inputs)add(inputs,tagChoice(part.id,part.count*batches),part.count)
      if(inputs.has(id)){gap(id,n,'self');return}
      const needs=new Map(),made=new Map(),returned=[]
      // Only explicit same-ID outputs are available again after each batch.
      for(const [part,q] of inputs){
        const reused=Math.min(q,outputs.get(part)||0)
        if(reused)returned.push({id:part,count:reused})
        needs.set(part,safe(q+(q-reused)*(batches-1)))
      }
      for(const [part,q] of outputs){
        const reused=Math.min(q,inputs.get(part)||0)
        made.set(part,safe(q+(q-reused)*(batches-1)))
      }
      const step={recipe:row.recipe||'',at:row.at,type:row.type,stations:row.stations||[],
        batches,needs:list(needs),produces:list(made),returned}
      active.add(id)
      const refunds=new Map(returned.map(x=>[x.id,x.count])),retained=new Map()
      tasks.push({step,id,n,row,refunds,retained,demand:job})
      // Prefer steps whose explicit coproduct can meet another input in this batch.
      const first=[],rest=[]
      for(const part of step.needs){
        const out=(pins.get(part.id)||choices.get(part.id)||graph.rules[items.get(part.id)?.via])?.outputs||[]
        tick(out.length)
        const useful=out.some(other=>other!==part.id&&needs.has(other))
        if(useful)first.push(part)
        else rest.push(part)
      }
      const order=first.concat(rest)
      for(let i=order.length-1;i>=0;i--){
        const part=order[i]
        tasks.push({id:part.id,n:part.count,refund:refunds.get(part.id)||0,retained})
      }
    }
    // Returned units retain credit only if the tool we used was newly made.
    function returnCredit(job,amount){
      if(!job.refund||!amount)return
      const credit=Math.min(job.refund,amount)
      add(job.retained,job.id,credit)
      job.refund-=credit
    }
    const tasks=order.map(root=>({id:root.target,n:root.count,root})).reverse()
    while(tasks.length){
      charge(1)
      if(++work>60000)throw limit
      const job=tasks.pop(),{id,step}=job
      let n=job.n
      if(step){
        if(steps.length>=5000)throw limit
        for(const part of step.produces){
          add(left,part.id,part.count)
          const made=part.count-(job.refunds.get(part.id)||0)-(part.id===id?n:0)
          const credit=eligible(part.id,job.row)?made:0
          add(fresh,part.id,credit+(job.retained.get(part.id)||0))
        }
        if(take(left,id,n)!==n)throw limit
        if(eligible(id,job.row))returnCredit(job.demand,n)
        batchCount=safe(batchCount+step.batches)
        if(order.length>1)producers.set(step,job.row)
        steps.push(step)
        active.delete(id)
        continue
      }
      const item=items.get(id)
      if(job.root){
        const shared=eligibleTarget(item)?take(fresh,id,n):0
        if(take(left,id,shared)!==shared)throw limit
        n-=shared
        targets.push({target:id,count:job.n,shared,recipe:''})
        if(!n)continue
      }else{
        n-=take(left,id,n)
        const spent=Math.max(0,(fresh.get(id)||0)-(left.get(id)||0))
        take(fresh,id,spent)
        returnCredit(job,spent)
        const fromStock=take(initial,id,n)
        if(fromStock)add(used,id,fromStock)
        n-=fromStock
        if(!n)continue
      }
      if(active.has(id)){gap(id,n,'cycle');continue}
      if(!eligibleTarget(item)){
        gap(id,n,item?.reason||'missing');continue
      }
      if(job.root){
        const root=route(id,true)
        targets.at(-1).recipe=root.recipe
        expand(root,id,n,job)
        continue
      }
      if(item.reason==='common'&&!pins.has(id)&&!choices.has(id))branch(id,null,recipes.get(id)||[])
      if((item.reason==='common'&&!pins.has(id)&&!choices.has(id))||item.reason==='manual'){add(materials,id,n);continue}
      const via=route(id,false)
      if(via?.conditional){
        if(!conditions.has(via))conditions.set(via,{id,type:via.type,at:via.at,source:via.source})
        if(!via.batch){gap(id,n,via.type);continue}
      }
      if(!via||item.status==='cycle'){gap(id,n,item.status==='cycle'?'cycle':item.reason||'source');continue}
      expand(via,id,n,job)
    }
    const missing=[...gaps.values()]
    const rawUnits=missing.length?null:[...materials.values()].reduce((s,q)=>safe(s+q),0)
    const status=missing.length?'blocked':conditions.size?'conditional':'ready'
    const operations=order.length>1?groupSteps(steps,producers):steps
    return {status,targets,...(targets.length===1?{recipe:targets[0].recipe}:{}),materials:list(materials),used:list(used),surplus:list(left),missing,
      conditions:[...conditions.values()],steps:operations,batchCount,rawUnits,overBudget:rawUnits!==null&&budget!==null&&rawUnits>budget}
  }
  function planReport(report,options){
    const request=requestOf(options)
    const run=r=>calculate(r,request)
    const result={request,current:run(report.after||report)}
    if(report.before){
      result.before=run(report.before)
      const a=result.before,b=result.current
      if(a.rawUnits!==null&&b.rawUnits!==null){
        const changes=new Map()
        for(const x of a.materials)changes.set(x.id,-x.count)
        for(const x of b.materials)changes.set(x.id,(changes.get(x.id)||0)+x.count)
        result.delta={rawUnits:b.rawUnits-a.rawUnits,batches:b.batchCount-a.batchCount,materials:list(changes)}
      }
    }
    return result
  }
  return {planReport,parseStock}
})()
if(typeof module!=='undefined')module.exports=batchPlanner
