'use strict'
const test=require('node:test'),assert=require('node:assert/strict')
const {inspect}=require('../src/analyze'),{collect}=require('../src/read')
const scan=async(...sets)=>inspect(await collect(sets.map((s,i)=>Object.entries({
 'manifest.json':{header:{uuid:'m'+i,version:[1,0,0]},modules:[{type:'resources'}]},...s
}).map(([path,o])=>{
 const b=Buffer.from(typeof o==='string'?o:JSON.stringify(o))
 return {path,size:b.length,read:async()=>b}
}))))
const picture='textures/t.png'
const palette={'textures/terrain_texture.json':{texture_data:{tea:{textures:['textures/t']}}}}
const ground={'blocks/a.json':{'minecraft:block':{description:{identifier:'a:tea'},permutations:[
 {components:{'minecraft:material_instances':{'*':{texture:'tea'}}}}
]}}}
test('permutation traces custom material through the atlas to the actual file',async()=>{
 const x=await scan(ground,palette)
 assert.deepEqual(x.issues.map(t=>t.code),['TEXTURE'])
 assert.match(x.issues[0].where.join(' '),/blocks\/a\.json.*tea.*terrain_texture/)
 assert.equal((await scan(ground,{...palette,[picture]:'stand-in'})).total,0)
})
test('zero bytes have a trace, not a second missing-texture report',async()=>{
 const x=await scan(ground,{...palette,[picture]:''})
 assert.deepEqual(x.issues.map(t=>t.code),['EMPTY_IMAGE'])
 assert.equal(x.issues[0].where.length,3)
})
test('matching image names with equal size but different bytes warn',async()=>{
 const r=await scan({[picture]:'ab'},{[picture]:'cd'})
 assert.equal(r.coverage.compared,2)
 assert.equal(r.issues[0].level,'warn')
 assert.match(r.issues[0].title,/不同/)
})
test('unchanged translations with different wording or locales in separate packs',async()=>{
 const zh={'texts/zh_CN.lang':'# 注释\nname=杯子\nsecond=甲乙'}
 const en={'texts/en_US.lang':'second=abc\nname=Cup'}
 assert.equal((await scan({...zh,...en})).total,0)
 assert.equal((await scan(zh,{'texts/en_US.lang':'x=other'})).total,0)
 assert.equal((await scan({'texts/a.lang':'x=1\nx=2'})).issues[0].code,'LANG_DUP')
})
test('entity event branches are checked against the enclosing entity',async()=>{
 const entity=(id,groups)=>({'minecraft:entity':{description:{identifier:id},component_groups:groups,events:{
  test:{randomize:[{sequence:[{remove:{component_groups:['g']}}]}]}}}})
 const a={'entities/a.json':entity('t:a',{})},b={'entities/b.json':entity('t:b',{g:{}})}
 assert.deepEqual((await scan(a,b)).issues.map(x=>x.code),['GROUP'])
 assert.equal((await scan(b)).total,0)
})
test('same layout with reordered keys is informational, not a conflict',async()=>{
 const key='ui/hud_screen.json'
 const r=await scan({[key]:{a:1,b:2}},{[key]:{b:2,a:1}})
 assert.equal(r.counts.warn,0)
})
test('returned container is resolved across packs',async()=>{
 const food={'items/f.json':{'minecraft:item':{description:{identifier:'t:f'},components:{'minecraft:food':{using_converts_to:'t:bowl'}}}}}
 const bowl={'items/b.json':{'minecraft:item':{description:{identifier:'t:bowl'}}}}
 assert.equal((await scan(food,bowl)).total,0)
})
test('translation slots allow reordering, ignore translator notes, and avoid sending values to the report',async()=>{
 const en={'texts/en_US.lang':'greet=%s sees %s\t## text %s\ncount=%%1, %%2'}
 const zh={'texts/zh_CN.lang':'greet=%%2 看到 %%1\ncount=%%2 和 %%1'}
 assert.equal((await scan({...en,...zh})).total,0)
 const mismatch=await scan({...en,'texts/zh_CN.lang':'greet=%%1 欢迎你\ncount=%%3 和 %%1'})
 assert.deepEqual(mismatch.issues.map(i=>i.code),['LANG_SLOTS','LANG_SLOTS'])
 assert.equal(mismatch.issues[0].where.length,2)
 assert.doesNotMatch(JSON.stringify(mismatch),/欢迎你| sees /)
})
test('nested texts outside the pack language directory are not JSON',async()=>{
 assert.equal((await scan({'examples/texts/other.lang':'name=Tea'})).total,0)
})
test('BOM and JSONC are identified by file without flagging valid documents',async()=>{
 const r=await scan({'first.json':'\uFEFF{"key":"abc"}','second.jsonc':'{/* comment */}', 'scripts/idle.js':'noop'})
 assert.equal(r.coverage.relaxed,2)
 assert.deepEqual(r.coverage.relaxedFiles,['1 · first.json','1 · second.jsonc'])
 assert.equal(r.total,0)
})
test('malformed identifier fields cannot prevent inspection of subsequent files',async()=>{
 const r=await scan({'items/i.json':{'minecraft:item':{description:{identifier:{toString:42}},components:{}}},'bad.json':'{'})
 assert.ok(r.issues.some(i=>i.code==='JSON'))
})
