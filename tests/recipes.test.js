'use strict'
const test=require('node:test'),assert=require('node:assert/strict')
const {inspect}=require('../src/analyze')
const scan=(...recipes)=>inspect({docs:[
 {path:'manifest.json',source:'p/',text:'{"header":{"uuid":"m","version":[1,0,0]},"modules":[{"type":"data"}]}'},
 ...recipes.map(({kind='shapeless',version='1.21.0',...rest},i)=>({
  source:'p/',path:'recipes/'+i+'.json',text:JSON.stringify({format_version:version,['minecraft:recipe_'+kind]:{
   description:{identifier:'t:test'+i},tags:['crafting_table'],...rest}})}))
]})
const item=(name,count=1)=>({item:'minecraft:'+name,count})
const x=item('stick'),y=item('diamond'),out=item('apple')
const recipe=(ingredients,result=out)=>({ingredients,result})
const shape={kind:'shaped',pattern:['ab'],key:{a:x,b:y},result:out}
const f={kind:'furnace',input:x.item,output:y.item,tags:['furnace','smoker']}
const conflicts=(...xs)=>scan(...xs).issues.filter(x=>x.code==='RECIPE')
test('same unordered counts (repeated vs combined) and exact tag inputs',()=>{
 const a=recipe([x,x,{tag:'minecraft:planks'}])
 const b=recipe([{tag:'minecraft:planks'},item('stick',2)],y)
 assert.equal(conflicts(a,b).length,1)
 assert.equal(conflicts(a,recipe([x,{tag:'minecraft:planks'}],y)).length,0)
 assert.equal(conflicts(a,recipe([x,x,item('planks')],y)).length,0)
})
test('result default count, object order and arrays',()=>{
 assert.equal(conflicts(recipe([x]),recipe([x],[{item:out.item}])).length,0)
 assert.equal(conflicts(recipe([x]),recipe([x],item('apple',2))).length,1)
 assert.equal(conflicts(recipe([x]),recipe([x],[out,y])).length,1)
})
test('explicit horizontal mirroring and trimmed outer padding',()=>{
 const mirror={...shape,pattern:['ba'],result:y}
 assert.equal(conflicts(shape,mirror).length,0)
 assert.equal(conflicts({...shape,assume_symmetry:true},mirror).length,1)
 assert.equal(conflicts({...shape,assume_symmetry:true},{...mirror,assume_symmetry:true}).length,1)
 assert.equal(conflicts(shape,{...mirror,pattern:['   ',' ab']}).length,1)
 assert.equal(conflicts(shape,{...mirror,pattern:['a b']}).length,0)
})
test('intersecting stations match once, with IDs, priority and results',()=>{
 const other={...f,output:out.item,tags:['smoker','campfire'],priority:3}
 const [issue]=conflicts(f,other)
 assert.ok(issue)
 assert.match(issue.title,/smoker/)
 assert.match(issue.where.join(' '),/test1.*apple.*3/)
 assert.equal(conflicts(f,{...other,tags:['campfire']}).length,0)
 assert.equal(conflicts(f,{...other,tags:f.tags}).length,1)
})
test('missing keys and malformed inputs never form artificial conflicts',()=>{
 const r=scan({...shape,pattern:['az']},{...shape,pattern:['az'],result:y}, {...f,input:null},recipe([]))
 assert.deepEqual(r.issues.map(x=>x.code),Array(4).fill('RECIPE_FORMAT'))
})
test('item data is version-aware and duplicate count is not discarded',()=>{
 const a=recipe([{item:x.item,data:1}]),b=recipe([{item:x.item,data:2}],y)
 assert.equal(conflicts(a,b).length,1)
 assert.equal(conflicts({...a,version:'1.12.0'},{...b,version:'1.12.0'}).length,0)
})
test('non-crafting recipe kinds never share an empty signature',()=>{
 assert.equal(scan({kind:'smithing_trim'},{kind:'brewing_mix'}).total,0)
})
test('wrong scalar types cannot interrupt the report or invent a collision',()=>{
 const invalid={toString:false}
 const r=scan({...shape,description:{identifier:invalid},priority:invalid,version:invalid},{...shape,result:y})
 assert.deepEqual(r.issues.map(i=>i.code),['RECIPE_FORMAT'])
 const bad=scan(recipe([{item:invalid,tag:'oak'}]),recipe([{tag:'oak'}],y))
 assert.deepEqual(bad.issues.map(i=>i.code),['RECIPE_FORMAT'])
})
test('readable inputs explain collisions, including slots, counts and tags',()=>{
 const issue=conflicts({...shape,pattern:['a b']},{...shape,pattern:['a b'],result:y})[0]
 assert.match(issue.fix,/stick.*空.*diamond/)
 const tags=[{tag:'demo:wood'},x,x]
 assert.match(conflicts(recipe(tags),recipe(tags,y))[0].fix,/#demo:wood/)
 assert.match(conflicts(recipe(tags),recipe(tags,y))[0].fix,/stick × 2/)
 assert.match(conflicts(f,{...f,output:out.item})[0].fix,/minecraft:stick/)
})
test('unused shaped keys do not create runtime item references',()=>{
 const r=scan({...shape,key:{...shape.key,c:{item:'demo:unused'}}})
 assert.equal(r.issues.some(i=>i.code==='REF'),false)
})
