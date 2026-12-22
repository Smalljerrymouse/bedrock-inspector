'use strict'
const test=require('node:test'),assert=require('node:assert/strict')
const {inspect}=require('../src/analyze')
const {snapshot,preview,compare}=require('../src/changes')
const id=n=>'demo:'+n,wood='minecraft:stick',a=id('a'),b=id('b'),c=id('c'),d=id('d')
const manifest=(n,type)=>({header:{name:'Demo '+n,uuid:'20000000-0000-4000-8000-'+String(n).padStart(12,'0'),version:[1,0,0]},
 modules:[{type}]})
const item=identifier=>({'minecraft:item':{description:{identifier}}})
const make=(ingredients,result,extra={})=>({ingredients,result,...extra})
const craft=(input,output)=>make([input],output)
const data=(recipes=[],ids=[a,b,c,d],more={},type='data')=>({recipes,ids,more,type})
function input(groups,reachOptions={}){
 const docs=[]
 for(const [n,{recipes,ids,more,type}] of groups.entries()){
   const add=(path,x)=>docs.push({source:n+' · demo.zip › ',path,text:typeof x==='string'?x:JSON.stringify(x)})
   add('manifest.json',manifest(n,type))
   ids.forEach((v,i)=>add('items/'+i+'.json',item(v)))
   recipes.forEach(({kind='shapeless',...values},i)=>add('recipes/'+i+'.json',{format_version:'1.21.0',['minecraft:recipe_'+kind]:{
     description:{identifier:'demo:r'+n+'_'+i},tags:[kind==='furnace'?'furnace':'crafting_table'],...values}}))
   for(const [path,x] of Object.entries(more))add(path,x)
 }
 return {docs,reachOptions}
}
const scan=(g,options)=>inspect(input([g],options)).reachability
const find=(r,x)=>r.items.find(v=>v.id===x)
const state=(r,x)=>find(r,x).status
const rule=(r,x)=>r.rules[find(r,x).via]
test('F01 all ingredients matter even if one is already available',()=>{
 const r=scan(data([make([a,wood],b),craft(b,c)]))
 assert.equal(state(r,a),'unknown')
 assert.equal(state(r,c),'unknown')
 assert.equal(r.counts.unknown,2)
 assert.equal(find(r,a).reason,'source')
})
test('F02 reverse-ordered multi-step paths, alternatives and multiple results',()=>{
 const r=scan(data([make([a,b],c),craft(d,b),craft(wood,[a,b])]))
 assert.equal(state(r,c),'route')
 assert.equal(r.counts.route,3)
 assert.deepEqual(rule(r,b).inputs,[wood])
 assert.equal(r.rules[1].status,'unknown')
 assert.equal(find(r,wood).reason,'common')
})
test('F03 a cycle is isolated from its downstream users, explicit starting items break it',()=>{
 const pack=data([craft(a,b),craft(b,a),craft(a,c)])
 const r=scan(pack)
 assert.equal(state(r,a),'cycle')
 assert.equal(state(r,c),'unknown')
 assert.deepEqual([...r.loops[0]].sort(),[a,b])
 const seeded=scan(pack,{starts:[a]})
 assert.equal(state(seeded,c),'route')
 assert.equal(find(seeded,a).reason,'manual')
 assert.deepEqual(seeded.loops,[])
})
test('F04 an outside route breaks a ring but a self-consumer cannot start itself',()=>{
 const r=scan(data([craft(a,b),craft(b,a),craft(wood,b),craft(c,c)]))
 assert.equal(state(r,a),'route')
 assert.equal(state(r,c),'cycle')
 assert.equal(r.counts.cycle,1)
})
test('F05 used symbols only, unlock is not consumed, furnace output can feed smithing',()=>{
 const r=scan(data([{kind:'shaped',pattern:['XX '],key:{X:{item:wood},Y:{item:d}},result:{item:a},unlock:[{item:c}]},
   {kind:'furnace',input:a,output:b},{kind:'smithing_transform',template:wood,base:b,addition:a,result:c}]))
 assert.equal(state(r,c),'route')
 assert.deepEqual(rule(r,a).inputs,[wood])
 assert.equal(rule(r,b).type,'furnace')
 assert.equal(rule(r,c).type,'smithing_transform')
})
test('F06 tags, unavailable definitions and arbitrary vanilla IDs are not automatic starts',()=>{
 const r=scan(data([craft({tag:'minecraft:logs'},a),craft('minecraft:barrier',b),craft(wood,id('missing')),craft(id('missing'),c)]))
 assert.equal(state(r,a),'unknown')
 assert.equal(state(r,b),'unknown')
 assert.equal(state(r,c),'unknown')
 assert.equal(find(r,id('missing')).reason,'missing')
 assert.equal(find(r,'#minecraft:logs').reason,'tag')
})
test('F07 manual-only mode is explicit and invalid assumptions are rejected',()=>{
 const g=data([craft(wood,a)])
 assert.equal(state(scan(g,{common:false}),a),'unknown')
 const r=scan(g,{common:false,starts:[wood,wood]})
 assert.equal(state(r,a),'route')
 assert.deepEqual(r.starts,[wood])
 for(const s of ['bad id','no_namespace','#minecraft:logs','a:','a:b:c'])assert.throws(()=>scan(g,{starts:[s]}))
})
test('F08 invalid shapes, duplicate keys, unsupported recipes and resource pack lookalikes never start routes',()=>{
 const more={'recipes/invalid.json':'{"minecraft:recipe_shapeless":{"ingredients":["minecraft:stick"],"result":"demo:a","result":"demo:b"}}'}
 const g=data([{kind:'shaped',pattern:['X'],key:{},result:a},{kind:'other',result:b,input:wood}],undefined,more)
 const r=inspect(input([g,data([craft(wood,c)],[],{},'resources')])).reachability
 assert.equal(r.counts.route,0)
 assert.equal(r.rules.length,0)
 assert.ok(r.skipped>=3&&r.incomplete)
})

const lootPath='loot_tables/entities/bird.json',tradePath='trading/merchant.json'
const entry=name=>({name,type:'item'})
const table=(...entries)=>({pools:[{rolls:1,entries}]})
const link=(path=lootPath,key='minecraft:loot')=>({'entities/bird.json':{
 'minecraft:entity':{description:{identifier:'demo:bird'},components:{[key]:{table:path}}}
}})
const trade=(wants,gives)=>({wants:wants.map(item=>({item})),gives:[{item:gives}]})
function shop(trades,group=false){
 const tier=group?{groups:[{num_to_select:1,trades}]}:{trades}
 return {...link(tradePath,'minecraft:economy_trade_table'),[tradePath]:{tiers:[tier]}}
}
test('F09 linked loot is conditional across a nested table, not a guaranteed material',()=>{
 const nested='loot_tables/extra.json'
 const g=data([craft(a,b),craft(b,c)],undefined,{...link(),[lootPath]:table({type:'loot_table',name:nested}),
   [nested]:table({type:'loot_table',name:lootPath},entry(a))})
 const r=scan(g)
 assert.equal(state(r,c),'conditional')
 assert.equal(rule(r,a).type,'loot')
 assert.match(rule(r,a).at,/extra\.json/)
 assert.match(rule(r,a).source.join(' '),/bird\.json.*loot_tables/)
 assert.equal(r.counts.conditional,2)
})
test('F10 standalone loot and trades are leads only, unrelated mentions are ignored',()=>{
 const r=scan(data([craft(a,b),craft(b,a)],undefined,{[lootPath]:table(entry(a)),
   [tradePath]:{tiers:[{trades:[trade([wood],b)]}]},'misc.json':entry(c)}))
 assert.deepEqual(r.hints.map(x=>x.id).sort(),[a,b])
 assert.equal(state(r,a),'cycle')
 assert.equal(find(r,c),undefined)
})
test('F11 a trade requires all wants, never grants its price, and supports groups',()=>{
 for(const group of [false,true]){
   const g=data([craft(b,c)],undefined,shop([trade([wood,a],b)],group))
   const r=scan(g)
   assert.equal(state(r,c),'unknown')
   assert.equal(state(r,a),'unknown')
   const paid=scan(g,{starts:[a]})
   assert.equal(state(paid,c),'conditional')
   assert.deepEqual(rule(paid,b).inputs,[wood,a])
   assert.equal(rule(paid,b).type,'trade')
 }
})
test('F12 zero weights, zero rolls, zero stock and incomplete trade items cannot seed a recipe',()=>{
 const r=scan(data([craft(a,b),craft(c,d)],undefined,{...shop([{...trade([wood],c),max_uses:0},{wants:[{choice:[]}],gives:[{item:c}]}]),
   'blocks/reed.json':{'minecraft:block':{description:{identifier:'demo:reed'},components:{'minecraft:loot':lootPath}}},
   [lootPath]:{pools:[{rolls:0,entries:[entry(a)]},{rolls:1,entries:[{...entry(a),weight:0}]}]}}))
 assert.equal(state(r,b),'unknown')
 assert.equal(state(r,d),'unknown')
 assert.ok(r.skipped)
})
test('F13 block loot, inline pools and component groups stay conditional',()=>{
 const g=data([craft(a,c)],undefined,{'blocks/plant.json':{'minecraft:block':{description:{identifier:'demo:plant'},
  permutations:[{components:{'minecraft:loot':lootPath}}]}},
 [lootPath]:table({type:'loot_table',...table(entry(a))})})
 assert.equal(state(scan(g),c),'conditional')
 const h=data([craft(a,c)],undefined,{'entities/extra.json':{'minecraft:entity':{description:{identifier:'demo:x'},
  component_groups:{stage:{'minecraft:loot':{table:lootPath}}}}},[lootPath]:table(entry(a))})
 assert.equal(state(scan(h),c),'conditional')
})
test('F14 prioritize ordinary recipes even if loot occurs first; duplicate tables are uncertain',()=>{
 const sources={...link(),[lootPath]:table(entry(a))}
 const g=data([craft(a,c),craft(wood,a)],undefined,sources)
 assert.equal(state(scan(g),c),'route')
 const r=inspect(input([data([craft(a,c)],undefined,sources),data([],[],{[lootPath]:table(entry(b))})])).reachability
 assert.equal(state(r,c),'unknown')
 assert.equal(r.incomplete,true)
})

test('F15 disabling an external provider changes reach even without a missing definition, and restore is exact',()=>{
 const base=snapshot(input([data([craft(a,b),craft(b,a)]),data([craft(wood,a)],[])]))
 const r=preview(base,[2])
 assert.equal(r.changes.added.length,0)
 assert.deepEqual(r.changes.routes.map(x=>[x.id,x.from,x.to]).sort(),[[a,'route','cycle'],[b,'route','cycle']])
 assert.deepEqual(preview(base,[]).after,base.report)
 const manual=preview(snapshot(input([data([craft(a,b),craft(b,a)]),data([craft(wood,a)],[])],{starts:[a]})),[2])
 assert.equal(manual.changes.routes.length,0)
})
test('F16 compare shared targets with a lost input path and distinguish removed recipes',()=>{
 const g1=data([craft(a,b),craft(wood,a)]),g2=data([craft(a,b)])
 const old=snapshot(input([g1]),{upgrade:true}),next=snapshot(input([g2]),{upgrade:true})
 const r=compare(old,next)
 assert.deepEqual(r.changes.routes.map(x=>[x.id,x.from,x.to]).sort(),[[a,'route','none'],[b,'route','unknown']])
 assert.equal(compare(next,old).changes.routes.find(x=>x.id===b).to,'route')
 assert.deepEqual(compare(old,old).changes.routes,[])
})
test('F17 a long chain is evaluated without relying on JS call stack depth',()=>{
 const size=3500
 const ids=Array.from({length:size},(_,i)=>id(i))
 const r=scan(data(ids.map((x,i)=>craft(ids[(i+1)%size],x)),ids))
 assert.equal(r.counts.cycle,size)
 assert.equal(r.loops.length,1)
})
test('F18 a variant is not a generic start, explicit assumptions and blocks are separate',()=>{
 const g=data([craft('minecraft:wood:4',a),craft(a,id('brick')),craft(id('brick'),c)],undefined,
  {'blocks/brick.json':{'minecraft:block':{description:{identifier:id('brick')}}}})
 assert.equal(state(scan(g,{starts:['minecraft:wood']}),a),'unknown')
 assert.equal(state(scan(g,{starts:['minecraft:wood:4']}),c),'route')
})

test('F19 explanations show the evidence chain, unresolved ingredients and orphan sources',()=>{
 const {routeView}=require('../src/presentation')
 const r=scan(data([craft(b,c),craft(a,b)],undefined,{[lootPath]:table(entry(a))}))
 const lines=routeView(r).explain(c).join('\n')
 assert.match(lines,/demo:c.*demo:b/)
 assert.match(lines,/demo:b.*demo:a/)
 assert.match(lines,/recipes\/1\.json/)
 assert.match(lines,/未找到触发.*bird\.json/)
})
test('F20 duplicate and cross-pack resources must not act as behavior definitions',()=>{
 const pack=data([craft(wood,a),craft(a,b)],[b])
 const other=data([],[a])
 const r=inspect(input([pack,other,other])).reachability
 assert.equal(find(r,a).reason,'duplicate')
 assert.equal(state(r,b),'unknown')
 const rp=inspect(input([pack,data([],[a],{},'resources')])).reachability
 assert.equal(find(rp,a).reason,'missing')
})

function tagged(x,version='1.21.0'){
 return {format_version:version,'minecraft:item':{description:{identifier:x},components:{'minecraft:tags':{tags:['demo:sweet']}}}}
}
test('F21 a declared tag needs just one reachable member, not all matching items',()=>{
 const tag={tag:'demo:sweet'}
 const g=data([craft(tag,c),craft(wood,a)],[c],{'items/sugar.json':tagged(a),'items/honey.json':tagged(b)})
 const r=scan(g)
 assert.equal(state(r,c),'route')
 assert.equal(r.counts.route,2)
 assert.deepEqual(rule(r,'#demo:sweet').inputs,[a])
 assert.match(rule(r,'#demo:sweet').at,/sugar.json/)
})
test('F22 tag membership does not create material and old formats do not establish the tag',()=>{
 const g=data([craft({tag:'demo:sweet'},c)],[c],{'items/sugar.json':tagged(a)})
 assert.equal(state(scan(g),c),'unknown')
 assert.equal(state(scan(g,{starts:[a]}),c),'route')
 g.more['items/sugar.json']=tagged(a,'1.20.40')
 assert.equal(state(scan(g,{starts:[a]}),c),'unknown')
})
test('F23 neither duplicate recipe IDs nor misplaced item files establish a route',()=>{
 const recipe={description:{identifier:'demo:shared'}}
 const g=data([make([wood],a,recipe),make([wood],b,recipe),craft(a,c),craft(wood,d)],[a,b,c],{'misc/d.json':item(d)})
 const r=scan(g)
 assert.equal(state(r,c),'unknown')
 assert.equal(state(r,d),'unknown')
 assert.ok(r.skipped>=2&&r.incomplete)
})
test('F24 unavailable custom output or unsupported tag is not mistaken for a satisfied recipe',()=>{
 const r=scan(data([craft(wood,id('missing')),craft({tag:'demo:unknown'},c)]))
 assert.equal(r.rules[0].status,'unknown')
 assert.equal(r.rules[1].status,'unknown')
})
test('F25 a bounded analysis reports the limit instead of silently dropping a long input',()=>{
 const {reachIndex}=require('../src/reach')
 const r=reachIndex()
 const big=Array(60001).fill(wood)
 r.recipe('minecraft:recipe_shapeless',{}, {inputs:big,out:[a]},'recipes/test.json','demo',true)
 const g=r.report(false)
 assert.ok(g.truncated&&g.incomplete)
 assert.equal(g.rules.length,0)
})

test('F26 compare 400 deterministic mixed graphs with independent saturation and transitive closure',()=>{
 const {solve}=require('../src/routes')
 let seed=37109
 const pick=n=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return (seed>>>8)%n}
 for(let round=0;round<400;round++){
   const n=3+pick(7),ids=Array.from({length:n},(_,i)=>id(i))
   const subset=k=>[...new Set(Array.from({length:k},()=>ids[pick(n)]))]
   const starts=new Set(subset(pick(3)))
   const edges=Array.from({length:3+pick(14)},()=>{
     const conditional=!pick(4)
     return {conditional,inputs:subset(conditional?pick(3):1+pick(3)),outputs:subset(1+pick(2))}
   })
   function fill(allow){
     const ok=new Set(starts)
     for(let i=0;i<n;i++)for(const r of edges){
       if((allow||!r.conditional)&&r.inputs.every(x=>ok.has(x)))for(const x of r.outputs)ok.add(x)
     }
     return ok
   }
   const strong=fill(false),maybe=fill(true)
   const paths=new Map(ids.map(x=>[x,new Set()]))
   for(const r of edges)for(const a of r.inputs)for(const b of r.outputs){
     if(!maybe.has(a)&&!maybe.has(b))paths.get(a).add(b)
   }
   for(const via of ids)for(const a of ids)if(paths.get(a).has(via)){
     for(const b of paths.get(via))paths.get(a).add(b)
   }
   const g=solve(edges,x=>({status:starts.has(x)?'route':'unknown'}))
   for(const x of g.items){
     const expected=strong.has(x.id)?'route':maybe.has(x.id)?'conditional':paths.get(x.id).has(x.id)?'cycle':'unknown'
     assert.equal(x.status,expected,'graph '+round+' '+x.id)
   }
 }
})
test('F27 the first seed resolves a two-recipe loop without changing any item definitions',()=>{
 const press=id('press'),seed=id('seed'),pair=[craft(seed,press),craft(press,seed)]
 const old=scan(data(pair,[press,seed]))
 const alternative=scan(data([...pair,craft(wood,seed)],[press,seed]))
 assert.equal(old.counts.cycle,2)
 assert.deepEqual(alternative.counts,{cycle:0,conditional:0,route:2,unknown:0})
})
test('F28 repeated pack headers cannot contribute a route from an arbitrary candidate',()=>{
 const x=input([data([craft(wood,a)]),data([],[])])
 const manifests=x.docs.filter(doc=>doc.path==='manifest.json')
 manifests[1].text=manifests[0].text
 const r=inspect(x).reachability
 assert.equal(r.counts.route,0)
 assert.ok(r.incomplete)
})
