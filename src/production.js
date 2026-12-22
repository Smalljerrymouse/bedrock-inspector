'use strict'
// Exact integer witnesses for a deliberately narrow, bounded class of recipe comparisons.
function gcd(a,b){
  while(b)[a,b]=[b,a%b]
  return a
}
function review(reach){
  const gains=[],costs=[],edges=new Map(),groups=new Map()
  let truncated=false,examined=0,search=60000,checks=30000,overflow=0
  const cap=200,maxLength=6
  function number(x){
    if(x>BigInt(Number.MAX_SAFE_INTEGER)){overflow++;return null}
    return Number(x)
  }
  const source=r=>({recipe:r.recipe,at:r.at,stations:r.stations})
  function step(r,batches){
    const scale=rows=>rows.map(x=>({id:x.id,count:number(BigInt(x.count)*batches)}))
    return {...source(r),batches:number(batches),needs:scale(r.batch.inputs),produces:scale(r.batch.outputs)}
  }
  function compare(a,b){
    const x=a.batch,y=b.batch
    const p=BigInt(x.outputs[0].count),q=BigInt(y.outputs[0].count)
    const common=p*q/gcd(p,q)
    const old=overflow
    const left=step(a,common/p),right=step(b,common/q)
    if(overflow!==old)return
    const other=new Map(right.needs.map(v=>[v.id,v.count]))
    const signs=new Set(left.needs.map(v=>Math.sign(v.count-other.get(v.id))))
    signs.delete(0)
    if(signs.size!==1)return
    const [higher,lower]=signs.has(1)?[left,right]:[right,left]
    costs.push({output:left.produces[0],higher,lower})
  }
  for(const r of reach.rules){
    if(!r.reviewable||!r.batch||!['shaped','shapeless'].includes(r.type))continue
    const {inputs,outputs}=r.batch
    if(!inputs.length||!outputs.length)continue
    examined++
    const balance=new Map(outputs.map(x=>[x.id,x.count]))
    for(const x of inputs)balance.set(x.id,(balance.get(x.id)||0)-x.count)
    if([...balance.values()].every(x=>x>=0)){
      const gain=[...balance].filter(([,n])=>n>0).map(([id,count])=>({id,count}))
      if(gain.length){
        if(gains.length<cap)gains.push({seed:inputs,gain,steps:[step(r,1n)]})
        else truncated=true
      }
      continue
    }
    if(outputs.length!==1||inputs.some(x=>x.id===outputs[0].id))continue
    const output=outputs[0]
    if(inputs.length===1){
      const from=inputs[0].id
      if(!edges.has(from))edges.set(from,[])
      edges.get(from).push({from,to:output.id,r})
    }
    if(inputs.length>32){truncated=true;continue}
    const key=JSON.stringify([output.id,inputs.map(x=>x.id).sort()])
    if(!groups.has(key))groups.set(key,[])
    const group=groups.get(key)
    for(const earlier of group){
      if(--checks<0||costs.length>=cap){truncated=true;break}
      compare(earlier,r)
    }
    group.push(r)
  }
  function witness(path){
    const batches=[1n]
    for(let i=1;i<path.length;i++){
      const produced=batches[i-1]*BigInt(path[i-1].r.batch.outputs[0].count)
      const need=BigInt(path[i].r.batch.inputs[0].count)
      const scale=need/gcd(need,produced)
      for(let j=0;j<i;j++)batches[j]*=scale
      batches.push(produced*scale/need)
    }
    const start=batches[0]*BigInt(path[0].r.batch.inputs[0].count)
    const finish=batches.at(-1)*BigInt(path.at(-1).r.batch.outputs[0].count)
    if(finish<=start)return
    const old=overflow,steps=path.map((x,i)=>step(x.r,batches[i]))
    if(overflow!==old)return
    const id=path[0].from
    gains.push({seed:[{id,count:Number(start)}],gain:[{id,count:Number(finish-start)}],steps})
  }
  // Start at the smallest identifier so rotations of the same cycle appear once.
  function walk(root,current,path,seen){
    for(const edge of edges.get(current)||[]){
      if(--search<0||gains.length>=cap){truncated=true;return}
      if(edge.to<root)continue
      if(edge.to===root)witness([...path,edge])
      else if(!seen.has(edge.to)&&edges.has(edge.to)){
        if(path.length+1>=maxLength){truncated=true;continue}
        seen.add(edge.to)
        walk(root,edge.to,[...path,edge],seen)
        seen.delete(edge.to)
      }
    }
  }
  for(const id of edges.keys()){
    walk(id,id,[],new Set([id]))
    if(search<0||gains.length>=cap)break
  }
  return {examined,gains,costs,truncated:truncated||overflow>0,maxLength}
}
module.exports={review}
