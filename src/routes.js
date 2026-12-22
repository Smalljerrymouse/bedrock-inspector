'use strict'
// Edges are AND rules. An item may have several alternative producers.
// Traverse the remaining bipartite graph without recursion or material × result expansion.
function markLoops(items,rules,byID){
  const n=items.length+rules.length
  const outgoing=Array.from({length:n},()=>[]),back=Array.from({length:n},()=>[])
  function link(x,y){outgoing[x].push(y);back[y].push(x)}
  for(const [i,r] of rules.entries()){
    if(r.status!=='unknown')continue
    const node=items.length+i
    for(const id of r.inputs){
      const item=byID.get(id)
      if(item.status==='unknown')link(item.index,node)
    }
    for(const id of r.outputs){
      const item=byID.get(id)
      if(item.status==='unknown'&&!item.reason)link(node,item.index)
    }
  }
  const visited=new Uint8Array(n),order=[],loops=[]
  for(let root=0;root<n;root++){
    if(visited[root])continue
    const work=[root]
    while(work.length){
      const v=work.pop()
      if(v<0){order.push(~v);continue}
      if(visited[v])continue
      visited[v]=1
      work.push(~v)
      for(const w of outgoing[v])if(!visited[w])work.push(w)
    }
  }
  visited.fill(0)
  while(order.length){
    const root=order.pop()
    if(visited[root])continue
    const work=[root],group=[]
    while(work.length){
      const v=work.pop()
      if(visited[v])continue
      visited[v]=1
      group.push(v)
      for(const w of back[v])if(!visited[w])work.push(w)
    }
    if(group.length<2)continue
    const loop=[]
    for(const v of group){
      const entry=v<items.length?items[v]:rules[v-items.length]
      entry.status='cycle'
      entry.loop=loops.length
      if(v<items.length)loop.push(entry.id)
    }
    loops.push(loop.sort())
  }
  return loops
}

function solve(rules,initial){
  const byID=new Map(),items=[],waiting=new Map()
  function item(id){
    if(!byID.has(id)){
      const entry={index:items.length,id,...initial(id)}
      byID.set(id,entry)
      items.push(entry)
    }
    return byID.get(id)
  }
  for(const [i,r] of rules.entries()){
    r.status='unknown'
    for(const id of r.inputs){
      item(id)
      if(!waiting.has(id))waiting.set(id,[])
      waiting.get(id).push(i)
    }
    for(const id of r.outputs){
      const output=item(id)
      if(!r.conditional&&r.type!=='tag')output.target=true
    }
  }
  // Exhaust recipe-only proofs first so a conditional source cannot hide a direct route.
  for(const phase of ['route','conditional']){
    const queue=items.filter(x=>x.status!=='unknown')
    const left=rules.map(r=>r.inputs.length)
    function supply(i){
      const r=rules[i]
      if(r.status!=='unknown'||(phase==='route'&&r.conditional))return
      if(r.outputs.every(id=>['missing','duplicate'].includes(byID.get(id).reason)))return
      r.status=phase
      for(const id of r.outputs){
        const out=byID.get(id)
        if(out.status!=='unknown'||out.reason)continue
        out.status=phase
        out.via=i
        queue.push(out)
      }
    }
    for(const [i,r] of rules.entries())if(!left[i])supply(i)
    for(let at=0;at<queue.length;at++){
      for(const i of waiting.get(queue[at].id)||[])if(--left[i]===0)supply(i)
    }
  }
  const loops=markLoops(items,rules,byID)
  const counts={route:0,conditional:0,cycle:0,unknown:0}
  for(const entry of items){
    if(entry.target)counts[entry.status]++
    if(!entry.reason&&entry.status==='unknown')entry.reason='source'
    delete entry.index
  }
  return {items,counts,loops,rules}
}
if(typeof module!=='undefined')module.exports={solve}
