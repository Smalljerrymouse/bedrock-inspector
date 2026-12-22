'use strict'
const test=require('node:test'),assert=require('node:assert/strict')
const {collect}=require('../src/read')
const {inspect}=require('../src/analyze')
const file=(path,x)=>({source:'sample/',path,text:JSON.stringify(x)})
function scan(files){
 const docs=[]
 for(const dir of ['bp','rp']){
   docs.push(file(dir+'/manifest.json',{header:{name:dir,version:[1,0,0],uuid:'20000000-0000-4000-8000-00000000000'+(dir==='bp'?1:2)},
     modules:[{type:dir==='bp'?'data':'resources'}]}))
 }
 for(const [path,x] of Object.entries(files))docs.push(x===null?{source:'sample/',path,size:0}:file(path,x))
 return inspect({docs})
}
test('V01 direct folders above 30000 entries fit within a bounded total',async()=>{
 const stub={path:'pack/ignored.bin',size:1}
 const docs=await collect([Array(25000).fill(stub),Array(25000).fill(stub)])
 assert.equal(docs.docs.length,50000)
 await assert.rejects(collect([Array(50001).fill(stub)]),/50000/)
})
test('V02 support large animation tables only with a separate ceiling',async()=>{
 const data=Buffer.alloc(4*1048576+1,32)
 const input=path=>({path,size:data.length,read:async()=>data})
 const x=await collect([[input('rp/animations/big.json'),input('rp/items/big.json'),
   {...input('animations/huge.json'),size:16*1048576+1}]])
 assert.equal(x.warnings.length,2)
 assert.equal(x.docs[0].path,'rp/animations/big.json')
 assert.match(x.warnings[1],/16 MiB/)
})
const placer=block=>({'minecraft:item':{description:{identifier:'demo:tool'},components:{'minecraft:block_placer':{block}}}})
test('V03 recognize a documented bare vanilla block without exempting custom namespaces',()=>{
 const x=scan({'bp/items/tool.json':placer('flowing_water')})
 assert.equal(x.total,0)
 assert.equal(x.coverage.vanilla[0].count,1)
 assert.equal(scan({'bp/items/tool.json':placer('demo:flowing_water')}).issues[0].code,'REF')
})
const entity=description=>({'minecraft:client_entity':{description:{identifier:'demo:animal',...description}}})
const wearable=description=>({'minecraft:attachable':{description:{identifier:'demo:hat',...description}}})
test('V04 follow attachable texture, model and animation references with file locations',()=>{
 const x=scan({'rp/attachables/cap.json':wearable({geometry:{default:'geometry.demo.hat'},
   textures:{default:'textures/hat'},animations:{spin:'animation.demo.spin'}})})
 assert.deepEqual(x.issues.map(x=>x.code).sort(),['EXTERNAL','EXTERNAL','TEXTURE'])
 assert.ok(x.issues.every(r=>r.where[0].includes('attachables/cap.json')))
 assert.equal(x.coverage.attachables,1)
})
test('V05 match conditional render controller keys against actual RP definitions only',()=>{
 const id='controller.render.demo.cap',desc={render_controllers:[{[id]:'query.is_in_water'}]}
 const root={'rp/entity/animal.json':entity(desc)}
 const rc={render_controllers:{[id]:{geometry:'Geometry.default'}}}
 const x=scan({...root,'bp/render_controllers/fake.json':rc,'rp/notes/render.json':rc})
 assert.equal(x.total,1)
 assert.match(x.issues[0].title,/渲染控制器.*demo.cap/)
 assert.equal(scan({...root,'rp/render_controllers/cap.json':rc}).total,0)
})
test('V06 collect repeated external textures once, keep all sources and exact vanilla names',()=>{
 const desc={textures:{a:'textures/other',b:'textures/environment/destroy_stage_0',
   c:'textures/environment/destroy_stage_10'},render_controllers:['controller.render.default']}
 const r=scan({'rp/entity/pet.json':entity(desc),'rp/attachables/cap.json':wearable(desc)})
 assert.equal(r.total,2)
 assert.equal(r.issues.find(x=>x.title.endsWith('textures/other')).where.length,2)
 assert.ok(r.issues.some(x=>x.title.endsWith('stage_10')))
 assert.deepEqual(r.coverage.vanilla.map(x=>x.count),[2,2])
})
test('V07 highest severity survives a full list of lower priority notes',()=>{
 const geo=Object.fromEntries(Array.from({length:2010},(_,i)=>['k'+i,'geometry.demo.'+i]))
 const x=scan({'rp/entity/a.json':entity({geometry:geo}),'rp/textures/a.png':null})
 assert.equal(x.truncated,true)
 assert.equal(x.issues.length,2000)
 assert.ok(x.issues.some(x=>x.code==='EMPTY_IMAGE'))
})
test('V08 do not guess a rectangular recipe, expose why it was excluded',()=>{
 const r=scan({'bp/recipes/x.json':{'minecraft:recipe_shaped':{pattern:['A',' AA'],key:{A:{item:'minecraft:stick'}},
   description:{identifier:'demo:x'},result:{item:'minecraft:paper'}}}})
 assert.equal(r.issues[0].code,'RECIPE_LAYOUT')
 assert.match(r.issues[0].fix,/1、3/)
 assert.equal(r.issues[0].level,'note')
 assert.equal(r.reachability.incomplete,true)
 assert.equal(r.reachability.rules.length,0)
})
test('V09 retain late warnings and errors when notes are truncated',()=>{
 const keys=Object.fromEntries(Array.from({length:2010},(_,i)=>['k'+i,'geometry.demo.'+i]))
 const x=scan({'rp/entity/a.json':entity({geometry:keys}),'bp/items/tool.json':placer('demo:absent')})
 assert.equal(x.issues.length,2000)
 assert.ok(x.issues.some(x=>x.code==='REF'))
})
test('V10 custom packs overriding a known vanilla path still get file validation',()=>{
 const x=scan({'rp/entity/a.json':entity({textures:{main:'textures/environment/destroy_stage_0'}}),
   'rp/textures/environment/destroy_stage_0.png':null})
 assert.equal(x.issues.length,1)
 assert.equal(x.issues[0].code,'EMPTY_IMAGE')
 assert.deepEqual(x.coverage.vanilla,[])
})
test('V11 distinguish possible generated spawn eggs from missing definitions',()=>{
 const id='demo:bird_spawn_egg'
 const book={'bp/recipes/egg.json':{'minecraft:recipe_shapeless':{description:{identifier:'demo:craft'},
   ingredients:['minecraft:stick'],result:{item:id}}}}
 const bird=is_spawnable=>({'minecraft:entity':{description:{identifier:'demo:bird',is_spawnable}}})
 const enabled={...book,'bp/entities/bird.json':bird(true)}
 const r=scan(enabled)
 assert.equal(r.issues[0].code,'SPAWN_EGG')
 assert.equal(r.issues[0].level,'note')
 assert.equal(r.reachability.items.find(x=>x.id===id).reason,'egg')
 assert.equal(scan({...book,'bp/entities/bird.json':bird(false)}).issues[0].code,'REF')
 assert.ok(scan({...enabled,'bp/entities/b2.json':bird(true)}).issues.some(x=>x.code==='REF'))
 assert.equal(scan({...enabled,'bp/items/egg.json':{'minecraft:item':{description:{identifier:id}}}}).total,0)
})
test('V12 text scanning keeps ordinary commas and strips trailing ones across comments',()=>{
 const {parseDocument}=require('../src/syntax')
 const x=parseDocument('{"a":1,/* first */"b":[2,3,/* tail *//* two */],// end\n}')
 assert.deepEqual(x.value,{a:1,b:[2,3]})
 assert.ok(x.relaxed)
 assert.throws(()=>parseDocument('[0, /*gap*/ ,1]'))
})
test('V13 genuine unreadable layouts must still warn on an unknown key',()=>{
 const r=scan({'bp/recipes/x.json':{'minecraft:recipe_shaped':{pattern:['A',' B'],key:{A:'minecraft:stick'},
   description:{identifier:'demo:x'},result:'minecraft:paper'}}})
 assert.equal(r.issues[0].code,'RECIPE_FORMAT')
 assert.equal(r.issues[0].level,'warn')
})
