'use strict'
const test=require('node:test'),assert=require('node:assert/strict')
const {snapshot,preview,compare}=require('../src/changes')
const {a,b,c,d,e,wood,paper,units,recipe,shape,raw,scan,plan,totals,bag}=require('./workshop')
const {planReport}=require('../src/plan')
const goal=(target,count=1,recipe='')=>({target,count,recipe})
const order=(r,targets,options={})=>planReport(r,{targets,...options}).current
const optimize='materials'
test('M01 share one rounded batch across different products and guard the snapshot',()=>{
 const r=scan([recipe([units(wood,2)],units(a,4)),recipe([a],b),recipe([units(a,3)],c)])
 const original=JSON.stringify(r)
 const x=order(r,[goal(b),goal(c)])
 assert.equal(x.rawUnits,2)
 assert.equal(x.batchCount,3)
 assert.deepEqual(x.surplus,[])
 assert.equal(x.optimization.mode,'materials')
 assert.equal(JSON.stringify(r),original)
})
test('M02 deliver a coproduct once, even when the player already owns it',()=>{
 const r=scan([recipe([wood],[a,units(b,3)])])
 const x=order(r,[goal(a),goal(b,3)],{stock:[bag(b,3)]})
 assert.equal(x.rawUnits,1)
 assert.equal(x.targets[1].shared,3)
 assert.deepEqual(x.used,[])
 assert.deepEqual(x.surplus,[])
})
test('M03 initial stock only offsets ingredients and cannot pay twice',()=>{
 const r=scan([recipe([wood],a),recipe([a],b),recipe([a],c)])
 const x=order(r,[goal(a,2),goal(b,2),goal(c,2)],{stock:[bag(a,3),bag(wood,1)]})
 assert.equal(x.rawUnits,2)
 assert.deepEqual(totals(x.used),{[a]:3,[wood]:1})
 assert.equal(x.batchCount,7)
})
test('M04 an explicitly returned tool from stock never counts as new production',()=>{
 const r=scan([recipe([paper],a),recipe([a,wood],[a,b])])
 const x=order(r,[goal(b,3),goal(a)],{stock:[bag(a,1)],optimize:'default'})
 assert.deepEqual(totals(x.materials),{[wood]:3,[paper]:1})
 assert.equal(x.targets[1].shared,0)
 assert.deepEqual(x.surplus,[bag(a,1)])
})
test('M05 a pinned output cannot silently use a different coproduct',()=>{
 const r=scan([recipe([wood],[a,b]),recipe([units(paper,2)],b)])
 const x=order(r,[goal(a),goal(b,1,'shop:r1')])
 assert.equal(x.rawUnits,3)
 assert.equal(x.targets[1].recipe,'shop:r1')
 assert.deepEqual(x.surplus,[bag(b,1)])
 assert.equal(order(r,[goal(a),goal(b,2,'absent')]).status,'unavailable')
})
test('M06 an optimized order uses a coproduct before charging a raw material',()=>{
 const r=scan([recipe([paper],a),recipe([wood],[b,paper])])
 const x=order(r,[goal(a),goal(b)])
 assert.deepEqual(x.materials,[bag(wood,1)])
 assert.deepEqual(x.targets.map(x=>x.target),[b,a])
 assert.equal(x.optimization.baseline.rawUnits,2)
 assert.equal(order(r,[goal(a),goal(b)],{optimize:'default'}).rawUnits,2)
})
test('M07 compare whole batches, not unit prices, and report the alternative',()=>{
 const r=scan([recipe([units(wood,4)],units(a,10)),recipe([paper],a)])
 const x=plan(r,a,3,{optimize})
 assert.equal(x.rawUnits,3)
 assert.equal(x.recipe,'shop:r1')
 assert.equal(x.optimization.baseline.rawUnits,4)
 assert.equal(x.optimization.alternatives[0].rawUnits,4)
 assert.equal(plan(r,a,10,{optimize}).recipe,'shop:r0')
 assert.equal(plan(r,a,3).recipe,'shop:r0')
})
test('M08 optimize intermediate recipes with actual finite stock',()=>{
 const r=scan([recipe([wood],a),recipe([units(paper,3)],a),recipe([a],b)])
 const x=plan(r,b,3,{optimize,stock:[bag(paper,8)]})
 assert.equal(x.rawUnits,1)
 assert.deepEqual(x.used,[bag(paper,8)])
 assert.equal(x.steps[0].recipe,'shop:r1')
 assert.equal(x.optimization.baseline.rawUnits,3)
 assert.equal(plan(r,b,3,{optimize}).rawUnits,3)
})
test('M09 fewer batches and fewer materials can recommend different recipes',()=>{
 const r=scan([recipe([units(wood,4)],a),recipe([paper],b),recipe([b],a)])
 const x=plan(r,a,4,{optimize:'batches',budget:10})
 assert.equal(x.batchCount,4)
 assert.equal(x.rawUnits,16)
 assert.equal(x.overBudget,true)
 assert.equal(plan(r,a,4,{optimize}).rawUnits,4)
})
test('M10 try explicitly declared tag substitutes, never invent a tag item',()=>{
 const item=identifier=>({format_version:'1.21.0','minecraft:item':{description:{identifier},components:{
  'minecraft:tags':{tags:['shop:fiber']}}}})
 const r=scan([recipe([units(wood,3)],a),recipe([paper],b),recipe([{tag:'shop:fiber'}],c)],
   {'items/a.json':item(a),'items/b.json':item(b)})
 const x=plan(r,c,3,{optimize})
 assert.equal(x.rawUnits,3)
 assert.deepEqual(x.steps.at(-1).needs,[bag(b,3)])
})
test('M11 do not reward loops, unknown quantities, broken IDs, or unsafe arithmetic',()=>{
 const r=scan([recipe([a],a),recipe([b],a),recipe([a],b),recipe(['ext:missing'],a),
   shape(['X'],{X:units(wood,2)},a),recipe([units(wood,Number.MAX_SAFE_INTEGER)],a),recipe([units(paper,4)],a)])
 const x=plan(r,a,2,{optimize})
 assert.equal(x.rawUnits,8)
 assert.equal(x.status,'ready')
 assert.ok(x.optimization.examined>=6)
 assert.ok(x.optimization.alternatives.every(s=>s.rawUnits!==null))
})
test('M12 compare multiple goals independently and never subtract a missing plan',()=>{
 const old=snapshot(raw([recipe([wood],a),recipe([paper],b)]),{upgrade:true})
 const next=snapshot(raw([recipe([units(wood,3)],a),recipe([paper],a),recipe([paper],b)]),{upgrade:true})
 const targets=[goal(a,3),goal(b)]
 const x=planReport(compare(old,next),{targets})
 assert.equal(x.current.rawUnits,4)
 assert.deepEqual(totals(x.delta.materials),{[wood]:-3,[paper]:3})
 const removed=planReport(preview(old,[1]),{targets})
 assert.equal(removed.current.status,'unavailable')
 assert.equal(removed.delta,undefined)
})
test('M13 reject ambiguous orders, invalid modes and out-of-range requests',()=>{
 const r=scan([recipe([wood],a)])
 for(const q of [{targets:[]},{targets:[goal(a),goal(a)]},{targets:[goal(a),goal(b,0)]},
  {targets:[goal(a),goal('bad')]},{target:a,targets:[goal(b)]},{target:a,optimize:'magic'},
  {targets:Array.from({length:17},(_,i)=>goal('shop:p'+i))}])assert.throws(()=>planReport(r,q))
})
test('M14 cap the search and return a deterministic best known feasible plan',()=>{
 const r=scan(Array.from({length:140},(_,i)=>recipe([units(wood,i===1?1:4)],a)))
 const x=plan(r,a,1,{optimize})
 assert.equal(x.rawUnits,1)
 assert.equal(x.optimization.truncated,true)
 assert.ok(x.optimization.examined<=96)
 assert.ok(x.optimization.alternatives.length<=3)
 assert.deepEqual(plan(r,a,1,{optimize}),x)
})
test('M15 follow a newly exposed branch and combine independent decisions',()=>{
 const r=scan([recipe([units(wood,9)],a),recipe([b],a),recipe([units(wood,10)],b),recipe([wood],b),
  recipe([units(wood,8)],c),recipe([wood],c)])
 const x=order(r,[goal(a),goal(c)])
 assert.equal(x.rawUnits,2)
 assert.deepEqual(x.steps.map(x=>x.recipe),['shop:r3','shop:r1','shop:r5'])
})
test('M16 a missing ingredient in one goal invalidates the entire cost',()=>{
 const x=order(scan([recipe([wood],a),recipe(['ext:missing'],b)]),[goal(a),goal(b)])
 assert.equal(x.status,'blocked')
 assert.equal(x.rawUnits,null)
 assert.equal(x.missing[0].id,'ext:missing')
})
test('M17 material and batch scores match independent exhaustive small orders',()=>{
 for(let n=1;n<=6;n++)for(let m=1;m<=5;m++)for(const mode of ['materials','batches']){
   const r=scan([recipe([units(wood,5)],units(a,4)),recipe([units(paper,2)],a),
     recipe([units(wood,4)],units(b,3)),recipe([units(paper,2)],b)])
   const stock=[bag(paper,3),bag(wood,2)]
   const x=order(r,[goal(a,n),goal(b,m)],{stock,optimize:mode})
   const expected=[]
   for(const f of [0,1])for(const g of [0,1]){
     const p=f?n:Math.ceil(n/4),q=g?m:Math.ceil(m/3)
     const cost=Math.max(0,(f?0:5*p)+(g?0:4*q)-2)+Math.max(0,(f?2*p:0)+(g?2*q:0)-3)
     expected.push([cost,p+q])
   }
   const i=mode==='materials'?0:1
   expected.sort((x,y)=>x[i]-y[i]||x[1-i]-y[1-i])
   assert.deepEqual([x.rawUnits,x.batchCount],expected[0])
 }
})
test('M18 replay 200 shared production orders against an independent physical ledger',()=>{
 let seed=6191
 function draw(n){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return (seed>>>8)%n}
 const products=[a,b,c,d,e]
 for(let k=0;k<200;k++){
   const book=[]
   for(const [i,id] of products.entries()){
     const sources=[wood,paper,...products.slice(0,i)]
     for(let j=0;j<=i%2;j++){
       const out=[units(id,1+draw(4))]
       if(i&&draw(3)===0)out.push(units(products[draw(i)],1+draw(2)))
       book.push(recipe([units(sources[draw(sources.length)],1+draw(3)),units(wood)],out))
     }
   }
   const stock=[bag(wood,2),bag(a,2)],targets=[goal(e,1+draw(3)),goal(a,1+draw(4)),goal(d,1+draw(4))]
   const x=order(scan(book),targets,{stock})
   assert.equal(x.status,'ready')
   const storage=new Map()
   const put=(id,q)=>storage.set(id,(storage.get(id)||0)+q)
   for(const part of [...x.used,...x.materials])put(part.id,part.count)
   for(const part of x.used)assert.ok(part.count<=totals(stock)[part.id])
   for(const step of x.steps){
     const card=book[Number(step.recipe.slice(6))]
     for(let n=0;n<step.batches;n++){
       for(const part of card.ingredients){
         put(part.item,-part.count)
         assert.ok(storage.get(part.item)>=0,'inventory in round '+k)
       }
       for(const part of card.result)put(part.item,part.count)
     }
   }
   for(const row of targets)put(row.target,-row.count)
   assert.deepEqual(Object.fromEntries([...storage].filter(([,n])=>n!==0)),totals(x.surplus))
 }
})
test('M19 a newly made tool keeps its origin when explicitly returned by a different recipe',()=>{
 const r=scan([recipe([paper],a),recipe([a,wood],[a,b])])
 const x=order(r,[goal(b,3),goal(a,1,'shop:r0')],{optimize:'default'})
 assert.deepEqual(totals(x.materials),{[wood]:3,[paper]:1})
 assert.equal(x.targets[1].shared,1)
 assert.deepEqual(x.surplus,[])
})
test('M20 prefer a certain path over cheaper conditional inputs',()=>{
 const more={'entities/trader.json':{'minecraft:entity':{description:{identifier:'shop:vendor'},components:{
   'minecraft:trade_table':{table:'trading/vendor.json'}}}},'trading/vendor.json':{tiers:[{trades:[{
   wants:[{item:'minecraft:emerald'}],gives:[{item:a}]}]}]}}
 const r=scan([recipe([a],b),recipe([units(wood,4)],b)],more)
 const x=plan(r,b,1,{optimize})
 assert.equal(x.status,'ready')
 assert.equal(x.rawUnits,4)
 assert.equal(x.optimization.alternatives[0].status,'conditional')
})
test('M21 partial surplus is never double-spent when a later input needs the same ID',()=>{
 const r=scan([recipe([wood],[a,units(b,3)]),recipe([units(b,2)],c)])
 const x=order(r,[goal(a),goal(c),goal(b,2)],{optimize:'default'})
 assert.equal(x.status,'ready')
 assert.equal(x.targets[2].shared,1)
 assert.equal(x.rawUnits,2)
 assert.deepEqual(totals(x.surplus),{[a]:1,[b]:2})
})
test('M22 merge identical operations across targets when no later input is required',()=>{
 const r=scan([recipe([wood],units(a,3)),recipe([units(a,3)],units(b,4))])
 const x=order(r,[goal(b,9),goal(a,3)])
 assert.deepEqual(x.steps.map(s=>[s.recipe,s.batches]),[['shop:r0',4],['shop:r1',3]])
 assert.deepEqual(x.steps[0].needs,[bag(wood,4)])
 assert.deepEqual(x.steps[0].produces,[bag(a,12)])
 assert.equal(x.batchCount,7)
})
test('M23 do not move an operation ahead of the coproduct that pays for it',()=>{
 const r=scan([recipe([paper],a),recipe([a],[b,paper]),recipe([a],c)])
 const x=order(r,[goal(b),goal(c)])
 assert.deepEqual(x.steps.map(s=>s.recipe),['shop:r0','shop:r1','shop:r0','shop:r2'])
 assert.deepEqual(x.materials,[bag(paper,1)])
})
test('M24 optimize a common input with a known recipe but respect explicit manual starts',()=>{
 const book=[recipe([wood],units(paper,4)),recipe([units(paper,3)],a)]
 const r=scan(book)
 assert.deepEqual(plan(r,a,1,{optimize}).materials,[bag(wood,1)])
 assert.deepEqual(plan(r,a).materials,[bag(paper,3)])
 assert.deepEqual(plan(scan(book,{},{starts:[paper]}),a,1,{optimize}).materials,[bag(paper,3)])
})
test('M25 keep the inventory breakdown of equivalent-cost alternatives',()=>{
 const r=scan([recipe([wood],a),recipe([paper],a)])
 const x=plan(r,a,2,{optimize,stock:[bag(wood,1),bag(paper,1)]})
 assert.deepEqual(x.optimization.alternatives[0].used,[bag(paper,1)])
 assert.deepEqual(x.optimization.alternatives[0].steps[0].needs,[bag(paper,2)])
})
test('M26 compare combined substitutions before 16 independent goals exhaust the search',()=>{
 const book=[],more={},targets=[]
 for(let i=0;i<16;i++){
   const id='shop:part'+i
   more['items/part'+i+'.json']={'minecraft:item':{description:{identifier:id}}}
   for(let j=0;j<8;j++)book.push(recipe([units(wood,8-j)],units(id,8)))
   targets.push(goal(id,1000000))
 }
 const r=scan(book,more)
 const x=order(r,targets)
 assert.equal(x.optimization.baseline.rawUnits,16000000)
 assert.equal(x.rawUnits,2000000)
 assert.equal(x.batchCount,2000000)
 assert.equal(x.optimization.truncated,true)
 assert.equal(x.optimization.examined,96)
 targets[0].recipe='shop:r0'
 const y=order(r,targets,{stock:[bag(wood,50)]})
 assert.equal(y.rawUnits,2874950)
 assert.equal(y.targets[0].recipe,'shop:r0')
})
