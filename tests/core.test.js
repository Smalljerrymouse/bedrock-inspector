'use strict'
const test=require('node:test'),assert=require('node:assert/strict')
const {inspect}=require('../src/analyze'),{collect}=require('../src/read')
const doc=(path,v,source='one/')=>({source,path,text:typeof v==='string'?v:JSON.stringify(v)})
const manifest=doc('manifest.json',{header:{uuid:'a',version:[1,0,0]},modules:[{type:'data'}]})
const scan=(...docs)=>inspect({docs:[manifest,...docs]})
const codes=r=>r.issues.map(x=>x.code)
const item=id=>({'minecraft:item':{description:{identifier:id}}})
test('empty inputs are not clean',()=>assert.deepEqual(codes(inspect({docs:[]})),['EMPTY']))
test('JSONC, URLs, comments and trailing comma',()=>assert.equal(scan(doc('a.json','{/*x*/"a":"https://a/",//hi\n}')).total,0))
test('malformed JSON is a blocking finding',()=>assert.equal(scan(doc('x.json','{')).counts.error,1))
test('identical overlay is low priority',()=>assert.equal(scan(doc('a.json',item('a:b')),doc('b.json',item('a:b'))).counts.note,1))
test('second input without manifest never silently passes',()=>{
 assert.deepEqual(codes(scan(doc('thing.json',{},'other/'))),['UNSCANNED'])
})
test('duplicate UUID',()=>assert.equal(scan({...manifest,source:'two/'}).counts.error,1))
test('pack dependencies are resolved across roots',()=>{
 const dep=doc('sub/manifest.json',{header:{uuid:'b',version:[1,0,0]},modules:[{type:'data'}],dependencies:[{uuid:'a'}]})
 assert.equal(scan(dep).total,0)
 assert.deepEqual(codes(inspect({docs:[dep]})),['REF'])
})
test('shapeless recipes ignore ingredient order',()=>{
 const make=(name,ing)=>doc(name+'.json',{'minecraft:recipe_shapeless':{description:{identifier:name},ingredients:ing.map(item=>({item})),result:{item:'minecraft:'+name}}})
 assert.deepEqual(codes(scan(make('a',['minecraft:x','minecraft:y']),make('b',['minecraft:y','minecraft:x']))),['RECIPE'])
})
test('vanilla and external artwork not counted as errors',()=>{
 const r=scan(doc('textures/item_texture.json',{texture_data:{a:{textures:'textures/items/apple'}}}))
 assert.deepEqual(r.counts,{error:0,warn:0,note:1})
})
test('case-sensitive texture lookup',()=>{
 const atlas=doc('textures/terrain_texture.json',{texture_data:{a:{textures:'textures/A'}}})
 assert.equal(scan(atlas,doc('textures/A.png')).total,0)
 assert.deepEqual(codes(scan(atlas,doc('textures/a.png'))),['CASE'])
})
test('loot and trade references resolve after adding item',()=>{
 const loot=doc('loot_tables/f.json',{pools:[{entries:[{type:'item',name:'ex:book'}]}]})
 const trade=doc('trading/f.json',{tiers:[{wants:[{item:'ex:book'}]}]})
 assert.equal(scan(loot,trade).counts.warn,2)
 assert.equal(scan(loot,trade,doc('items/book.json',item('ex:book'))).total,0)
})
test('model and icon references',()=>{
 const entity=doc('entity/bee.json',{'minecraft:client_entity':{description:{identifier:'a:bee',geometry:{default:'geometry.bee'}}}})
 const model=doc('models/a.json',{'minecraft:geometry':[{description:{identifier:'geometry.bee'}}]})
 assert.equal(scan(entity).counts.note,1)
 assert.equal(scan(entity,model).total,0)
 const x=item('ex:cup');x['minecraft:item'].components={'minecraft:icon':{textures:{default:'tea'}}}
 assert.deepEqual(codes(scan(doc('items/x.json',x))),['EXTERNAL'])
})
test('script entries are never read',async()=>{
 let touched=false
 await collect([[{path:'scripts/a.js',read(){touched=true}}]])
 assert.equal(touched,false)
})
test('relative escape rejected',async()=>assert.rejects(collect([[{path:'../a.json'}]])))
test('oversized input not inflated',async()=>{
 const result=await collect([[{path:'x.json',size:5*1048576}]])
 assert.equal(result.warnings.length,1)
})
test('a late error still counts past display limit',()=>{
 const r=inspect({docs:[],warnings:Array(2005).fill('bad')})
 assert.equal(r.counts.error,2006);assert.equal(r.issues.length,2000);assert.ok(r.truncated)
})
