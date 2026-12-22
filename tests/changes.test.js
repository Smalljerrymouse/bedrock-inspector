'use strict'
const test=require('node:test'),assert=require('node:assert/strict')
const {snapshot,preview,compare}=require('../src/changes')
const {collect}=require('../src/read')
const {inspect}=require('../src/analyze')
const uuid=n=>'af050000-5123-4000-8000-'+String(n).padStart(12,'0')
function pack(n,files={},version=[1,0,0],type='data',deps=[]){
 return {'manifest.json':{format_version:2,header:{name:'Pack '+n,uuid:uuid(n),version},
  modules:[{uuid:uuid(100+n),type,version:[1,0,0]}],dependencies:deps},...files}
}
const folder=(path,files)=>Object.fromEntries(Object.entries(files).map(([name,x])=>[path+'/'+name,x]))
const item=(id,c={})=>({'minecraft:item':{description:{identifier:id},components:c}})
const bowl='demo:bowl',cup='demo:cup'
const provider={'items/bowl.json':item(bowl)}
const use={'items/meal.json':item('demo:meal',{'minecraft:food':{using_converts_to:bowl}})}
const bad={'items/bad.json':item('demo:bad',{'minecraft:food':{using_converts_to:'demo:absent'}})}
const dep=n=>({uuid:uuid(n),version:[1,0,0]})
const world={'world_behavior_packs.json':[{pack_id:uuid(2),version:[1,0,0]}]}
const raw=(...groups)=>({docs:groups.flatMap((g,i)=>Object.entries(g).map(([path,v])=>({
 source:(i+1)+' · example-'+i+'.zip › ',path,text:typeof v==='string'?v:JSON.stringify(v)
})))})
const snap=(...groups)=>snapshot(raw(...groups))
const codes=issues=>issues.map(x=>x.code).sort()
test('P01 removing a provider exposes item, manifest and world references, restore is exact',()=>{
 const input=raw(pack(1,use,undefined,'data',[dep(2)]),pack(2,provider),world)
 const baseline=inspect(input),base=snapshot(input)
 const r=preview(base,[2])
 assert.deepEqual(codes(r.after.issues),['REF','REF','WORLD_MISSING'])
 assert.deepEqual(codes(r.changes.added),['REF','REF','WORLD_MISSING'])
 assert.equal(r.after.packs[0].name,'Pack 1')
 assert.ok(r.changes.lost.some(x=>x.id===bowl&&x.kind==='物品'))
 assert.match(r.changes.added.find(x=>x.title.includes(bowl)).where[0],/meal\.json/)
 assert.deepEqual(preview(base,[]).after,baseline)
 assert.deepEqual(base.report,baseline)
 assert.deepEqual(preview(base,[2]),r)
})
test('P02 a second provider stays available and the duplicate disappears',()=>{
 const base=snap(pack(1,use),pack(2,provider),pack(3,provider))
 const r=preview(base,[2])
 assert.equal(r.after.total,0)
 assert.equal(r.changes.lost.length,0)
 assert.equal(r.changes.retained[0].id,bowl)
 assert.match(r.changes.retained[0].where.join(' '),/Pack 3/)
 assert.deepEqual(codes(r.changes.gone),['DUP'])
 assert.equal(preview(base,[2,3]).changes.lost.length,1)
})
test('P03 separate detached issues from pre-existing issues',()=>{
 const r=preview(snap(pack(1,bad),pack(2,{'items/a.json':item('demo:a',{'minecraft:block_placer':{block:'demo:gone'}})})),[2])
 assert.equal(r.changes.added.length,0)
 assert.equal(r.changes.gone.length,0)
 assert.equal(r.changes.unchanged,1)
 assert.deepEqual(codes(r.changes.detached),['REF'])
})
test('P04 nested packages with equal UUIDs stay independent and hidden files do not leak',()=>{
 const g=pack(1,{...use,...folder('inner',pack(1,provider))})
 const base=snap(g)
 const r=preview(base,[2])
 assert.deepEqual(codes(r.after.issues),['REF'])
 assert.equal(r.after.files,2)
 assert.equal(preview(base,[1]).after.total,0)
 assert.equal(preview(base,[1]).after.packs[0].root,'inner/')
})
test('P05 all disabled still shows save-sensitive IDs and world requirements',()=>{
 const r=preview(snap(pack(2,provider),world),[1])
 assert.equal(r.after.packs.length,0)
 assert.deepEqual(codes(r.after.issues),['WORLD_MISSING'])
 assert.equal(r.changes.lost[0].id,bowl)
 assert.match(r.caution,/存档/)
})
test('P06 reject stale, empty and non-integer selectors and canonicalize order',()=>{
 const b=snap(pack(1),pack(2))
 for(const ids of [[0],[3],['1'],[1.5]])assert.throws(()=>preview(b,ids))
 assert.deepEqual(preview(b,[2,1,2]).disabled,[1,2])
})

const upgrade=(a,b)=>compare(snapshot(raw(...a),{upgrade:true}),snapshot(raw(...b),{upgrade:true}))
test('U01 compare without crossing sides, expose ID removals and actual users',()=>{
 const r=upgrade([pack(1,use),pack(2,provider)],[pack(2,{'items/bowl.json':item(cup)},[2,0,0]),pack(1,use)])
 assert.deepEqual(codes(r.changes.added),['REF'])
 assert.deepEqual(r.changes.lost.map(x=>x.id),[bowl])
 assert.deepEqual(r.changes.introduced.map(x=>x.id),[cup])
 assert.equal(r.pairs[1].version,'upgrade')
 assert.equal(r.pairs[1].files,2)
 assert.deepEqual(r.pairs[1].after,[1])
 assert.equal(r.before.total,0)
 assert.equal(r.after.total,1)
})
test('U02 folder and archive renames, reordered keys and pack reordering do not manufacture diffs',()=>{
 const a=pack(1,bad),b=pack(2,provider)
 const changed=pack(1,{...bad,'data.json':'{"alpha":2,"beta":1}'})
 const r=upgrade([folder('old',changed),b],[b,folder('new',{...a,'data.json':'{/*x*/"beta":1,"alpha":2,}'})])
 assert.deepEqual(r.changes.added,[])
 assert.deepEqual(r.changes.gone,[])
 assert.equal(r.changes.unchanged,1)
 assert.equal(r.changes.counts.files,0)
 assert.equal(r.pairs[0].sameVersionChanged,false)
})
test('U03 changed content without a header bump includes file paths and dependency deltas',()=>{
 const r=upgrade([pack(1,provider)],[pack(1,{...provider,'items/x.json':item(cup)},undefined,'data',[dep(7)])])
 const p=r.pairs[0]
 assert.equal(p.sameVersionChanged,true)
 assert.equal(p.version,'same')
 assert.equal(p.dependencies.added[0],uuid(7)+' @ 1.0.0')
 assert.ok(r.changes.files.some(x=>x.path==='items/x.json'&&x.change==='added'))
 assert.ok(r.changes.files.some(x=>x.path==='manifest.json'&&x.change==='modified'))
})
test('U04 lower version, missing pack and new pack are distinct even with identical display names',()=>{
 const a=pack(2),b=pack(3)
 b['manifest.json'].header.name=a['manifest.json'].header.name
 const r=upgrade([pack(1,{},[1,10,0]),a],[b,pack(1,{},[1,2,0])])
 assert.equal(r.pairs[0].version,'downgrade')
 assert.deepEqual(r.pairs.map(x=>x.status),['matched','onlyBefore','onlyAfter'])
})
test('U05 duplicate UUID or type change never selects a candidate',()=>{
 const r=upgrade([pack(1),pack(2)],[pack(1),pack(1),pack(2,{},undefined,'resources')])
 assert.deepEqual(r.pairs.map(x=>x.status),['uncertain','uncertain'])
 assert.equal(r.incomplete,true)
 assert.deepEqual(r.changes.files,[])
})
test('U06 identity can move to another pack without actual loss',()=>{
 const r=upgrade([pack(1,use),pack(2,provider)],[pack(1,use),pack(3,provider)])
 assert.deepEqual(r.changes.lost,[])
 assert.equal(r.changes.retained[0].id,bowl)
 assert.deepEqual(r.changes.added,[])
})
test('U07 invalid inputs never claim a complete comparison',()=>{
 const r=upgrade([pack(1,provider)],[pack(1,{'items/bowl.json':'{'})])
 assert.equal(r.incomplete,true)
 assert.deepEqual(codes(r.changes.added),['JSON'])
 assert.ok(r.changes.unchecked.some(x=>x.path==='items/bowl.json'))
 assert.equal(r.pairs[0].sameVersionChanged,false)
 assert.throws(()=>upgrade([pack(1)],[{'other.json':'{}'}]))
})
test('U08 readable image bytes differ while equal-size scripts remain unknown and unread',async()=>{
 let readScript=0
 async function load(image){
  const docs=Object.entries(pack(1,{'textures/leaf.png':image,'scripts/main.js':'not run'})).map(([path,value])=>{
   const b=Buffer.from(typeof value==='string'?value:JSON.stringify(value))
   return {path,size:b.length,async read(){if(path.endsWith('.js'))readScript++;return b}}
  })
  return snapshot(await collect([docs],{compareImages:true}),{upgrade:true})
 }
 const old=await load('abc'),next=await load('def')
 const r=compare(old,next)
 assert.equal(readScript,0)
 assert.deepEqual(r.changes.files.map(x=>x.path),['textures/leaf.png'])
 assert.deepEqual(r.changes.unchecked.map(x=>x.path),['scripts/main.js'])
 assert.equal(r.pairs[0].sameVersionChanged,true)
 assert.doesNotMatch(JSON.stringify(r),/not run/)
})
test('U09 moved providers keep their users and compare dependency names and versions',()=>{
 const p=pack(1,{...use,...bad},undefined,'data',[dep(2)])
 const r=upgrade([p,pack(2,provider)],[pack(1,{...use,...bad}),pack(2,provider)])
 assert.equal(r.changes.unchanged,1)
 assert.deepEqual(r.changes.retained,[])
 assert.equal(r.pairs[0].dependencies.removed[0],uuid(2)+' @ 1.0.0')
})

test('P07 list surviving users, even when a backup provider prevents an error',()=>{
 const base=snap(pack(1,use),pack(2,provider),pack(3,provider))
 for(const ids of [[2],[2,3]]){
   const c=preview(base,ids).changes
   const entry=[...c.lost,...c.retained].find(x=>x.id===bowl)
   assert.match(entry.users?.join(' ')||'',/Pack 1.*meal\.json.*using_converts_to/)
 }
 assert.deepEqual(preview(base,[1,2,3]).changes.lost.find(x=>x.id===bowl).users,[])
})
test('P08 removing texture bytes keeps atlas and icon locations',()=>{
 const base=snap(pack(1,{'items/a.json':item(cup,{'minecraft:icon':'cup'})}),
   pack(2,{'textures/item_texture.json':{texture_data:{cup:{textures:'textures/items/cup'}}}},undefined,'resources'),
   pack(3,{'textures/items/cup.png':'image'},undefined,'resources'))
 const c=preview(base,[3]).changes
 assert.deepEqual(codes(c.added),['TEXTURE'])
 assert.equal(c.lost[0].id,'textures/items/cup.png')
 assert.match(c.added[0].where.join(' '),/items\/a\.json.*item_texture\.json/)
})
test('P09 issue and inventory caps are explicit and counts include hidden rows',()=>{
 const many=Object.fromEntries(Array.from({length:2003},(_,i)=>['items/'+i+'.json',item('demo:x'+i)]))
 const r=preview(snap(pack(1,many)),[1])
 assert.equal(r.changes.counts.lost,2003)
 assert.equal(r.changes.lost.length,2000)
 assert.ok(r.incomplete&&r.changes.truncated)
})
test('U10 an unreadable file is not evidence of a deletion or unversioned edit',async()=>{
 async function load(broken){
   const docs=Object.entries(pack(1,provider)).map(([path,x])=>{
     const bytes=Buffer.from(JSON.stringify(x))
     return {path,size:bytes.length,async read(){if(broken&&path==='items/bowl.json')throw Error();return bytes}}
   })
   return snapshot(await collect([docs],{compareImages:true}),{upgrade:true})
 }
 const r=compare(await load(false),await load(true))
 assert.equal(r.changes.counts.files,0)
 assert.equal(r.changes.counts.unchecked,1)
 assert.equal(r.pairs[0].sameVersionChanged,false)
 assert.ok(r.incomplete)
})
test('U11 a repeated header identity is not a trustworthy pair',()=>{
 const ambiguous=pack(1,provider)
 ambiguous['manifest.json']=JSON.stringify(ambiguous['manifest.json']).replace('"uuid":','"uuid":"'+uuid(3)+'","uuid":')
 const r=upgrade([pack(1,provider)],[ambiguous])
 assert.equal(r.pairs[0].status,'uncertain')
 assert.equal(r.incomplete,true)
 assert.deepEqual(r.changes.retained,[])
})
test('U12 module version changes, removed scripts and opaque version strings stay distinct',()=>{
 const a=pack(1,{'scripts/main.js':'dummy'},'1.0.0-beta.1','data',[{module_name:'@minecraft/server',version:'1.0.0'}])
 const z=pack(1,{},'1.0.0-beta.2','data',[{module_name:'@minecraft/server',version:'2.0.0'}])
 const r=upgrade([a],[z])
 assert.equal(r.pairs[0].version,'different')
 assert.deepEqual(r.pairs[0].dependencies,{removed:['@minecraft/server @ 1.0.0'],added:['@minecraft/server @ 2.0.0']})
 assert.ok(r.changes.files.some(x=>x.change==='removed'&&x.path==='scripts/main.js'))
})
test('U13 bad world lists make comparison incomplete even with valid packs',()=>{
 const r=upgrade([pack(1)],[pack(1),{'world_behavior_packs.json':[{}]}])
 assert.equal(r.incomplete,true)
 assert.deepEqual(codes(r.changes.added),['WORLD_FORMAT'])
})

test('U14 name the changed ID within a shared file and keep definition bodies private',()=>{
 function atlas(cup){
   return pack(1,{'textures/item_texture.json':{texture_data:{
     sugar:{textures:'textures/items/sugar'},cup:{textures:'textures/items/'+cup}}}},undefined,'resources')
 }
 const user=pack(2,{'items/a.json':item(cup,{'minecraft:icon':'cup'})})
 const c=upgrade([atlas('old'),user],[atlas('new'),user]).changes
 assert.equal(c.counts.modified,1)
 assert.equal(c.modified[0].id,'cup')
 assert.match(c.modified[0].users[0],/Pack 2.*items\/a\.json/)
 const priv=key=>pack(1,{'items/bowl.json':item(bowl,{'demo:private':key})})
 const changed=upgrade([priv('hidden-token-one')],[priv('hidden-token-two')])
 assert.equal(changed.changes.modified[0].id,bowl)
 assert.doesNotMatch(JSON.stringify(changed),/hidden-token-/)
})
test('U15 ambiguous, moved and formatting-only definitions are not called edits',()=>{
 const edited=pack(1,{'items/bowl.json':item(bowl,{'minecraft:max_stack_size':16})})
 const old=pack(1,provider)
 for(const [a,z] of [
   [[old,pack(2,provider)],[edited,pack(2,provider)]],
   [[old],[pack(2,{'items/a.json':item(bowl,{x:1})})]],
   [[old],[pack(1,{'items/moved.json':item(bowl)})]],
   [[old],[pack(1,{'items/bowl.json':JSON.stringify(item(bowl,{x:2})).replace('"components":','"components":{"x":1},"components":')})]]
 ]){
   assert.deepEqual(upgrade(a,z).changes.modified,[])
 }
})
test('U16 substitution of a behavior pack with a resource pack is not a matched definition edit',()=>{
 const a=pack(1,provider),z=pack(1,{'items/bowl.json':item(bowl,{x:1})},undefined,'resources')
 const r=upgrade([a],[z])
 assert.equal(r.pairs[0].status,'uncertain')
 assert.deepEqual(r.changes.modified,[])
})
