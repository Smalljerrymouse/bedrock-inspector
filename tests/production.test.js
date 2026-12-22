'use strict'
const test=require('node:test'),assert=require('node:assert/strict')
const {snapshot,preview,compare}=require('../src/changes')
const {a,b,c,d,e,wood,paper,units,recipe,shape,cook,raw,scan,plan,totals,bag}=require('./workshop')
test('C01 repeated shaped cells count each occupied slot, never an unused key or unlock',()=>{
 const r=scan([shape([' X ','XXY'],{X:wood,Y:paper,Z:a},units(b,4))])
 const row=r.reachability.rules[0]
 assert.deepEqual(row.batch.inputs,[bag(wood,3),bag(paper,1)])
 assert.deepEqual(row.batch.outputs,[bag(b,4)])
})
test('C02 shapeless repetitions, count fields and duplicate outputs are summed',()=>{
 const g=scan([recipe([wood,units(wood,2),paper],[units(a,2),units(a,3),b],{unlock:[{item:c}]})])
 const row=g.reachability.rules[0]
 assert.deepEqual(row.batch.inputs,[bag(wood,3),bag(paper,1)])
 assert.deepEqual(row.batch.outputs,[bag(a,5),bag(b,1)])
})
test('C03 integer ceiling at every level, upstream processing first, plus surplus',()=>{
 const r=scan([recipe([units(a,3)],units(b,4)),recipe([units(wood,2)],units(a,4))])
 const x=plan(r,b,9)
 assert.equal(x.status,'ready')
 assert.deepEqual(totals(x.materials),{[wood]:6})
 assert.equal(x.batchCount,6)
 assert.deepEqual(x.steps.map(s=>[s.recipe,s.batches]),[['shop:r1',3],['shop:r0',3]])
 assert.deepEqual(totals(x.surplus),{[a]:3,[b]:3})
 assert.equal(x.steps[0].at.endsWith('recipes/1.json'),true)
})
test('C04 branches share batch remainders and coproducts without double counting',()=>{
 const r=scan([recipe([wood],[units(a,4),b]),recipe([a],c),recipe([units(a,3),b],d),recipe([c,d],e)])
 const x=plan(r,e)
 assert.equal(x.batchCount,4)
 assert.deepEqual(x.materials,[bag(wood,1)])
 assert.deepEqual(x.surplus,[])
})
test('C05 inventory is finite, applies to inputs only, and never mutates a snapshot',()=>{
 const r=scan([recipe([units(wood,2)],units(a,2)),recipe([a],b)])
 const original=JSON.stringify(r)
 const x=plan(r,b,5,{stock:[bag(a,2),bag(wood,1),bag(b,5)]})
 assert.deepEqual(totals(x.used),{[a]:2,[wood]:1})
 assert.deepEqual(x.materials,[bag(wood,3)])
 assert.deepEqual(x.surplus,[bag(a,1)])
 assert.equal(plan(r,b,5).rawUnits,6)
 assert.equal(original,JSON.stringify(r))
})
test('C06 only explicit returns allow a tool to be reused across batches',()=>{
 const r=scan([recipe([wood,paper],[a,paper]),recipe([wood,paper],b)])
 const x=plan(r,a,8)
 assert.deepEqual(totals(x.materials),{[wood]:8,[paper]:1})
 assert.deepEqual(x.steps[0].returned,[bag(paper,1)])
 assert.deepEqual(x.surplus,[bag(paper,1)])
 assert.equal(totals(plan(r,b,8).materials)[paper],8)
})
test('C07 users can select alternatives and set a raw-unit threshold',()=>{
 const r=scan([recipe([wood],a),recipe([units(paper,3)],a)])
 const x=plan(r,a,2,{recipe:'shop:r1',budget:5})
 assert.equal(x.rawUnits,6)
 assert.equal(x.overBudget,true)
 assert.equal(plan(r,a,2,{recipe:'shop:r0',budget:2}).overBudget,false)
 assert.equal(plan(r,a,2,{recipe:'absent'}).status,'unavailable')
})
test('C08 unresolved loops and missing materials cannot produce a green total',()=>{
 const r=scan([recipe([a],b),recipe([b],a),recipe([a,wood],c),recipe(['ext:unknown'],d)])
 assert.equal(plan(r,c).status,'blocked')
 assert.ok(plan(r,c).missing.some(x=>x.reason==='cycle'))
 assert.equal(plan(r,d).missing[0].reason,'missing')
 assert.equal(plan(r,c,1,{stock:[bag(a,1)]}).status,'ready')
 assert.equal(plan(r,e).status,'unavailable')
})
test('C09 steep chains stop before rounding integers or assigning a zero cost',()=>{
 const r=scan([recipe([units(wood,Number.MAX_SAFE_INTEGER)],a),recipe([a],b)])
 const x=plan(r,b,2)
 assert.equal(x.status,'limit')
 assert.equal(x.rawUnits,null)
 for(const count of [0,-1,1.5,1000001,'2'])assert.throws(()=>plan(r,b,count))
 assert.throws(()=>plan(r,b,1,{stock:[bag(wood,-1)]}))
})
test('C10 a furnace and a smithing transform preserve exact inputs and station evidence',()=>{
 const r=scan([cook(wood,a),{type:'smithing_transform',base:a,addition:paper,template:wood,result:b,tags:['smithing_table']}])
 const x=plan(r,b,4)
 assert.deepEqual(totals(x.materials),{[wood]:8,[paper]:4})
 assert.deepEqual(x.steps[0].stations,['furnace'])
 assert.equal(x.batchCount,8)
})

function shop(quantity){
 return {'entities/trader.json':{'minecraft:entity':{description:{identifier:'shop:vendor'},components:{
   'minecraft:trade_table':{table:'trading/vendor.json'}}}},'trading/vendor.json':{tiers:[{trades:[{
   wants:[{item:'minecraft:emerald',quantity}],gives:[{item:a,quantity:2}]}]}]}}
}
test('C11 conditional trades use their actual prices and give quantities, not one per exchange',()=>{
 const r=scan([recipe([a],b)],shop(3))
 const x=plan(r,b,5)
 assert.equal(x.status,'conditional')
 assert.deepEqual(x.materials,[bag('minecraft:emerald',9)])
 assert.equal(x.conditions[0].type,'trade')
 assert.deepEqual(x.surplus,[bag(a,1)])
})
test('C12 variable trades, unsupported counts and chance loot are not free or deterministic',()=>{
 const price=plan(scan([recipe([a],b)],shop({min:1,max:4})),b)
 assert.equal(price.rawUnits,null)
 assert.equal(price.missing[0].reason,'trade')
 const loot={'entities/bird.json':{'minecraft:entity':{description:{identifier:'demo:bird'},components:{
   'minecraft:loot':{table:'loot_tables/bird.json'}}}},'loot_tables/bird.json':{
   pools:[{rolls:1,entries:[{type:'item',name:a}]}]}}
 const random=plan(scan([recipe([a],b)],loot),b,8)
 assert.equal(random.rawUnits,null)
 assert.deepEqual(random.missing,[{id:a,count:8,reason:'loot'}])
 assert.equal(plan(scan([shape(['X'],{X:units(wood,2)},a)]),a).status,'blocked')
})
test('C13 explicit tag members resolve to real stock, not synthetic material IDs',()=>{
 const tags={'items/a.json':{format_version:'1.21.0','minecraft:item':{description:{identifier:a},
  components:{'minecraft:tags':{tags:['shop:sweet']}}}}}
 const r=scan([recipe([wood],a),recipe([{tag:'shop:sweet',count:3}],b)],tags)
 const x=plan(r,b,2,{stock:[bag(a,5)]})
 assert.deepEqual(x.used,[bag(a,5)])
 assert.deepEqual(x.materials,[bag(wood,1)])
})
test('C14 compare equivalent demands, including substitutions and disappearance under preview',()=>{
 const {planReport}=require('../src/plan')
 const v1=snapshot(raw([recipe([wood],units(a,3))]),{upgrade:true})
 const v2=snapshot(raw([recipe([units(paper,2)],units(a,2))]),{upgrade:true})
 const q={target:a,count:6}
 const x=planReport(compare(v1,v2),q)
 assert.deepEqual(totals(x.delta.materials),{[wood]:-2,[paper]:6})
 assert.equal(x.delta.batches,1)
 const y=planReport(preview(v1,[1]),q)
 assert.equal(y.current.status,'unavailable')
 assert.equal(y.delta,undefined)
})
test('C15 a returned portion covers later batches without inventing stock',()=>{
 const x=plan(scan([recipe([units(paper,3)],[a,units(paper,2)])]),a,4)
 assert.deepEqual(x.materials,[bag(paper,6)])
 assert.deepEqual(x.surplus,[bag(paper,2)])
})
test('C16 numeric-looking variants stay distinct, manual availability still has a material cost',()=>{
 const r=scan([cook('minecraft:wood:4',a)],{},{starts:['minecraft:wood:4']})
 const x=plan(r,a,7,{stock:[bag('minecraft:wood:2',20)]})
 assert.deepEqual(x.materials,[bag('minecraft:wood:4',7)])
})

test('C17 reversible packing has no gain, positive two-step cycles include integer witnesses',()=>{
 const convert=n=>scan([recipe([units(a,9)],b),recipe([b],units(a,n))]).production
 assert.equal(convert(9).gains.length,0)
 assert.equal(convert(8).gains.length,0)
 const hit=convert(10).gains[0]
 assert.deepEqual(hit.seed,[bag(a,9)])
 assert.deepEqual(hit.gain,[bag(a,1)])
 assert.deepEqual(hit.steps.map(x=>x.batches),[1,1])
})
test('C18 matched intermediate quantities are exact even when per-recipe amounts differ',()=>{
 const r=scan([recipe([units(a,2)],units(b,3)),recipe([units(b,2)],c),recipe([c],units(a,2)),recipe([wood],a)])
 const g=r.production.gains[0]
 assert.ok(g)
 assert.deepEqual(g.steps.map(x=>x.batches),[2,3,3])
 assert.deepEqual(g.seed,[bag(a,4)])
 assert.deepEqual(g.gain,[bag(a,2)])
 assert.equal(r.reachability.counts.cycle,0)
})
test('C19 paid inputs, fuel and ambiguous IDs never become free-gain witnesses',()=>{
 const r=scan([recipe([a,wood],b),recipe([b],units(a,3)),cook(d,e),recipe([e],units(d,2)),
  recipe(['x:unknown'],units('x:unknown',2))])
 assert.equal(r.production.gains.length,0)
})
test('C20 explicit byproduct with every input returned needs initial stock',()=>{
 const r=scan([recipe([a,b],[a,b,c]),recipe([wood],a),recipe([paper],b)])
 const g=r.production.gains[0]
 assert.deepEqual(g.seed,[bag(a,1),bag(b,1)])
 assert.deepEqual(g.gain,[bag(c,1)])
 assert.equal(plan(r,c,12).rawUnits,2)
})
test('C21 higher direct inputs use equal whole output, no price ranking for unlike ingredients',()=>{
 const r=scan([recipe([units(wood,3)],units(a,2)),recipe([units(wood,2)],units(a,3)),
   recipe([paper],a),recipe([units(wood,4)],[a,b])])
 assert.equal(r.production.costs.length,1)
 const diff=r.production.costs[0]
 assert.equal(diff.output.count,6)
 assert.deepEqual(diff.higher.needs,[bag(wood,9)])
 assert.deepEqual(diff.lower.needs,[bag(wood,4)])
 assert.equal(diff.higher.recipe,'shop:r0')
})
test('C22 no warning for equal ratios and no manufactured gain from a reusable tool',()=>{
 const r=scan([recipe([wood],a),recipe([units(wood,2)],units(a,2)),recipe([a,b],[a,c])])
 assert.deepEqual(r.production.costs,[])
 assert.deepEqual(r.production.gains,[])
})

test('C23 finite stock breaks a loop upstream but running out never acts like unlimited supply',()=>{
 const r=scan([recipe([a],b),recipe([b],a),recipe([a],c)])
 const x=plan(r,c,1,{stock:[bag(b,1)]})
 assert.equal(x.status,'ready')
 assert.deepEqual(x.used,[bag(b,1)])
 assert.equal(plan(r,c,2,{stock:[bag(b,1)]}).status,'blocked')
})
test('C24 a stocked member can fill an otherwise unresolved tag',()=>{
 const more={'items/a.json':{format_version:'1.21.0','minecraft:item':{description:{identifier:a},
   components:{'minecraft:tags':{tags:['shop:sweet']}}}}}
 const r=scan([recipe([{tag:'shop:sweet'}],b)],more)
 assert.deepEqual(plan(r,b,2,{stock:[bag(a,2)]}).used,[bag(a,2)])
 assert.equal(plan(r,b,3,{stock:[bag(a,2)]}).rawUnits,null)
 // Also exercise the indirect route. Direct stock matching cannot fill this tag.
 const indirect=scan([recipe([d],a),recipe([{tag:'shop:sweet'}],b)],more)
 const x=plan(indirect,b,2,{stock:[bag(d,2)]})
 assert.equal(x.status,'ready')
 assert.deepEqual(x.used,[bag(d,2)])
})
test('C25 no reuse based solely on food conversion, no false estimate for explicit self-production',()=>{
 const more={'items/a.json':{'minecraft:item':{description:{identifier:a},components:{'minecraft:food':{using_converts_to:paper}}}}}
 const r=scan([recipe([paper],a),recipe([b],units(b,2))],more)
 assert.equal(plan(r,a,8).rawUnits,8)
 assert.equal(plan(r,b).missing[0].reason,'self')
})

test('C26 replay 300 seeded workshop plans one operation at a time against an independent store',()=>{
 let seed=50219
 const draw=n=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return (seed>>>8)%n}
 for(let round=0;round<300;round++){
   const products=[a,b,c,d,e],raw=[wood,paper]
   const book=products.map((product,i)=>{
     const choices=[...raw,...products.slice(0,i)]
     const needs=[units(choices[draw(choices.length)],1+draw(3)),units(choices[draw(choices.length)],1+draw(2))]
     const out=[units(product,1+draw(4))]
     if(draw(3)===0)out.push(units(needs[0].item,1))
     return recipe(needs,out)
   })
   const stock=[bag(wood,draw(5)+1),bag(a,draw(3)+1)],n=1+draw(8)
   const x=plan(scan(book),e,n,{stock})
   assert.equal(x.status,'ready')
   const storage=new Map()
   const put=(id,q)=>storage.set(id,(storage.get(id)||0)+q)
   for(const row of [...x.used,...x.materials])put(row.id,row.count)
   for(const row of x.used)assert.ok(row.count<=stock.find(y=>y.id===row.id).count)
   for(const step of x.steps){
     const r=book[Number(step.recipe.slice(6))]
     for(let i=0;i<step.batches;i++){
       for(const {item,count} of r.ingredients){
         put(item,-count)
         assert.ok(storage.get(item)>=0,'negative stock in plan '+round)
       }
       for(const {item,count} of r.result)put(item,count)
     }
   }
   put(e,-n)
   assert.deepEqual(Object.fromEntries([...storage].filter(([,n])=>n!==0)),totals(x.surplus))
   assert.equal(x.rawUnits,x.materials.reduce((s,row)=>s+row.count,0))
 }
})
test('C27 two-step gains agree with exact cross products across 144 quantity combinations',()=>{
 for(let i=1;i<=3;i++)for(let j=1;j<=4;j++)for(let k=1;k<=3;k++)for(let m=1;m<=4;m++){
   const g=scan([recipe([units(a,i)],units(b,j)),recipe([units(b,k)],units(a,m))]).production.gains
   assert.equal(g.length,j*m>i*k?1:0)
   if(g.length){
     const [first,last]=g[0].steps
     assert.equal(first.batches*j,last.batches*k)
     assert.equal(last.batches*m-first.batches*i,g[0].gain[0].count)
   }
 }
})

test('C28 produce an explicit coproduct before charging it as a sibling raw material',()=>{
 const r=scan([recipe([wood],[a,paper]),recipe([paper,a],b)])
 const x=plan(r,b,3)
 assert.deepEqual(x.materials,[bag(wood,3)])
 assert.deepEqual(x.surplus,[])
})
test('C29 prefer an adequately stocked tag member over a different craftable member',()=>{
 const tagged=identifier=>({format_version:'1.21.0','minecraft:item':{description:{identifier},
   components:{'minecraft:tags':{tags:['shop:fiber']}}}})
 const r=scan([recipe([wood],a),recipe([{tag:'shop:fiber'}],c)],{'items/a.json':tagged(a),'items/b.json':tagged(b)})
 const x=plan(r,c,3,{stock:[bag(b,3)]})
 assert.deepEqual(x.used,[bag(b,3)])
 assert.equal(x.rawUnits,0)
})
test('C30 an unrepresentable cycle is explicitly incomplete, even when it would gain items',()=>{
 const big=Number.MAX_SAFE_INTEGER
 const r=scan([recipe([units(a,2)],units(b,big)),recipe([units(b,2)],units(a,3))])
 assert.deepEqual(r.production.gains,[])
 assert.equal(r.production.truncated,true)
})
