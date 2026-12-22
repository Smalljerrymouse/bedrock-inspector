'use strict'
// Each pair changes a single input or context. IDs are stable mutation-test targets.
const test=require('node:test'),assert=require('node:assert/strict')
const {inspect}=require('../src/analyze'),{collect}=require('../src/read')
const id=n=>'98ac3281-2f98-4284-b88a-'+String(n).padStart(12,'0')
function pack(n,files={},type='data',extras=[]){
 return {'manifest.json':{format_version:2,header:{name:'Example '+n,uuid:id(n),version:[1,0,0]},
  modules:[{type,uuid:id(n+100),version:[1,0,0]},...extras]},...files}
}
const rp=(n,files)=>pack(n,files,'resources')
const paths=(root,group)=>Object.fromEntries(Object.entries(group).map(([p,v])=>[root+'/'+p,v]))
async function scan(...groups){
 let scriptRead=false
 const inputs=groups.map(g=>Object.entries(g).map(([path,value])=>{
  const bytes=Buffer.isBuffer(value)?value:Buffer.from(typeof value==='string'?value:JSON.stringify(value))
  return {path,size:bytes.length,async read(){
   if(/\.(?:js|ts|mjs)$/i.test(path))scriptRead=true
   return bytes
  }}
 }))
 const result=inspect(await collect(inputs))
 assert.equal(scriptRead,false,'script payload read')
 return result
}
const findings=r=>r.issues.map(x=>x.level+'/'+x.code).sort()
const lootPath='loot_tables/chests/grove.json'
const table=(...names)=>({pools:[{rolls:1,entries:names.map(name=>({type:'item',name:'minecraft:'+name}))}]})
const loot=(n,value)=>pack(n,{[lootPath]:value})
test('L1 different loot is a warning with both files',async()=>{
 const r=await scan(loot(1,table('apple')),loot(2,table('paper')))
 assert.deepEqual(findings(r),['warn/DUP'])
 assert.match(r.issues[0].title,/内容不同/)
 assert.equal(r.issues[0].where.length,2)
 assert.equal(r.issues[0].topic,'assets')
})
test('L2 reordered keys comments and whitespace keep equal loot informational',async()=>{
 const r=await scan(loot(1,table('apple')),loot(2,'{/*a*/"pools":[{"entries":[{"name":"minecraft:apple","type":"item"}],"rolls":1,}]}'))
 assert.deepEqual(findings(r),['note/DUP'])
 assert.match(r.issues[0].title,/内容相同/)
})
test('L3 array order and a third distinct provider matter',async()=>{
 const a=table('stick','paper')
 const r=await scan(loot(1,a),loot(2,a),loot(3,table('paper','stick')))
 assert.deepEqual(findings(r),['warn/DUP'])
 assert.equal(r.issues[0].where.length,3)
})
test('L4 invalid or unreadable loot cannot assert equality',async()=>{
 for(const broken of ['{',Buffer.from([0xff]),'{"pools":[],"pools":[]}']){
  const r=await scan(loot(1,{pools:[]}),loot(2,broken))
  assert.equal(r.counts.error,1)
  assert.match(r.issues.find(x=>x.code==='DUP')?.title||'',/无法完整比较/)
 }
})

const entry=(path='scripts/main.js',files={})=>pack(1,files,'data',[
 {type:'script',uuid:id(300),language:'javascript',version:[1,0,0],entry:path}])
const js={'scripts/main.js':'throw new Error("never run")'}
test('S1 an entry must be in its own pack, even below the same folder',async()=>{
 const a=await scan(paths('one',entry('./scripts/main.js',js)))
 assert.deepEqual(findings(a),[])
 const b=await scan({...paths('one',entry()),...paths('two',pack(2,js))})
 assert.deepEqual(findings(b),['error/SCRIPT_ENTRY'])
 assert.match(b.issues[0].where[0],/one\/manifest.json.*modules\[1\]\.entry/)
 assert.equal(b.issues[0].topic,'packs')
 assert.match(b.issues[0].title,/scripts\/main\.js/)
})
test('S2 an exact path takes precedence; case only points to both sides',async()=>{
 const files={'scripts/Main.js':'x'}
 const a=await scan(entry('scripts/main.js',files))
 assert.deepEqual(findings(a),['warn/SCRIPT_CASE'])
 assert.match(a.issues[0].where[1],/Main\.js/)
 assert.deepEqual(findings(await scan(entry('scripts/main.js',{...files,...js}))),[])
})
test('S3 missing fields and unsafe paths are rejected without traversal',async()=>{
 for(const path of [null,'','../main.js','/main.js','scripts/../main.js','C:\\main.js',{toString:false}]){
  assert.deepEqual(findings(await scan(entry(path,js))),['error/SCRIPT_ENTRY'])
 }
 const missing=entry()
 delete missing['manifest.json'].modules[1].entry
 assert.deepEqual(findings(await scan(missing)),['error/SCRIPT_ENTRY'])
})
test('S4 nested manifests cannot satisfy an outer script entry',async()=>{
 const r=await scan(entry('child/scripts/main.js',paths('child',pack(2,js))))
 assert.deepEqual(findings(r),['error/SCRIPT_ENTRY'])
})
test('S5 entries use size only; unused JS and native dependencies are not entry declarations',async()=>{
 const p=pack(1,{'scripts/main.js':''})
 p['manifest.json'].dependencies=[{module_name:'@minecraft/server',version:'1.13.0'}]
 assert.deepEqual(findings(await scan(p)),[])
 assert.deepEqual(findings(await scan(entry('scripts/main.js',{'scripts/main.js':''}))),['warn/SCRIPT_EMPTY'])
})

const motion='animation.example.flap',control='controller.animation.example.flight'
const clips={'animations/wing.json':{animations:{[motion]:{loop:true,bones:{}}}}}
const controllers={'animation_controllers/flight.json':{animation_controllers:{[control]:{states:{default:{animations:['flap']}}}}}}
const client=(animations,animate=[],extra={})=>({'entity/bird.json':{'minecraft:client_entity':{
 description:{identifier:'demo:bird',animations,scripts:{animate},...extra}}}})
test('A1 client aliases resolve across resource packs by full animation ID',async()=>{
 const c=rp(1,client({flap:motion},[{flap:'query.is_moving'}]))
 assert.deepEqual(findings(await scan(c,rp(2,clips))),[])
 const r=await scan(c)
 assert.deepEqual(findings(r),['note/EXTERNAL'])
 assert.match(r.issues[0].title,/animation\.example\.flap/)
 assert.match(r.issues[0].where.join(' '),/entity\/bird\.json.*animations\.flap/)
})
test('A2 a behavior pack or an unrelated file cannot supply a client animation',async()=>{
 const r=await scan(pack(2,clips),rp(1,{...client({walk:motion}),...paths('notes',clips)}))
 assert.deepEqual(findings(r),['note/EXTERNAL'])
})
test('A3 controllers use a separate definition table and handle legacy aliases',async()=>{
 const c=rp(1,client({flap:motion,fly:control},['fly']))
 assert.deepEqual(findings(await scan(c,rp(2,{...clips,...controllers}))),[])
 const wrong=rp(2,{...clips,'animations/other.json':{animations:{[control]:{}}}})
 const r=await scan(c,wrong)
 assert.deepEqual(findings(r),['note/EXTERNAL'])
 assert.match(r.issues[0].title,/动画控制器/)
 const legacy=rp(1,client({flap:motion},['fly'],{animation_controllers:[{fly:control}]}))
 assert.deepEqual(findings(await scan(legacy,rp(2,{...clips,...controllers}))),[])
 assert.deepEqual(findings(await scan(legacy,rp(2,clips))),['note/EXTERNAL'])
})
test('A4 missing local aliases differ from external full IDs',async()=>{
 const r=await scan(rp(1,{...client({flap:motion},['flap',{fly:'query.is_flying'},'fly']),...clips}))
 assert.deepEqual(findings(r),['warn/ANIMATION_ALIAS'])
 assert.match(r.issues[0].title,/fly/)
 assert.match(r.issues[0].where[0],/scripts\.animate/)
})
test('A5 duplicate definitions with differing content and invalid definitions',async()=>{
 const key='animations/wing.json'
 const r=await scan(rp(1,clips),rp(2,{[key]:{animations:{[motion]:{loop:false}}}}))
 assert.deepEqual(findings(r),['warn/DUP'])
 const bad=await scan(rp(1,{...client({fly:motion}),[key]:{animations:{[motion]:null}}}))
 assert.deepEqual(findings(bad),['note/EXTERNAL'])
})

const mats=(key,body,file='entity')=>({['materials/'+file+'.material']:{materials:{version:'1.0.0',[key]:body}}})
const glint={defines:['GLOW'],states:['Solid']}
test('M1 changing one material definition warrants review with names and sources',async()=>{
 const r=await scan(rp(1,mats('leaf:entity',glint)),rp(2,mats('leaf:entity',{defines:['FOG']})))
 assert.deepEqual(findings(r),['warn/DUP'])
 assert.match(r.issues[0].title,/材质.*内容不同.*leaf/)
 assert.equal(r.issues[0].where.length,2)
 assert.match(r.issues[0].where[0],/entity\.material.*leaf:entity/)
})
test('M2 different children sharing a parent or filename are independent',async()=>{
 const r=await scan(rp(1,mats('leaf:entity',glint)),rp(2,mats('bark:entity',{})))
 assert.deepEqual(findings(r),[])
 assert.equal(r.coverage.materials,2)
})
test('M3 changing the inherited parent matters even across filenames',async()=>{
 const r=await scan(rp(1,mats('leaf:entity',glint)),rp(2,mats('leaf:entity_alphatest',glint,'other')))
 assert.deepEqual(findings(r),['warn/DUP'])
})
test('M4 reordering keys or using comments leaves equivalent material content',async()=>{
 const b=rp(2,{'materials/entity.material':'{/* note */"materials":{"leaf:entity":{"states":["Solid"],"defines":["GLOW"]},}}'})
 const r=await scan(rp(1,mats('leaf:entity',glint)),b)
 assert.deepEqual(findings(r),['note/DUP'])
 assert.equal(r.coverage.relaxed,1)
})
test('M5 material parse failures are visible and unrelated files are skipped',async()=>{
 const r=await scan(rp(1,{'materials/entity.material':'{','other.material':'not a material'}))
 assert.deepEqual(findings(r),['error/JSON'])
 assert.equal(r.coverage.other,1)
})

const row=(n,v=0)=>({pack_id:id(n).toUpperCase(),version:[1,v,0]})
const world=(rows,kind='behavior')=>({['world_'+kind+'_packs.json']:rows})
test('W1 world references resolve by header UUID, type and exact version',async()=>{
 const r=await scan(world([row(1)]),pack(1),rp(2),world([row(2)],'resource'))
 assert.deepEqual(findings(r),[])
 assert.equal(r.coverage.unassigned,0)
 assert.deepEqual(r.worldLists.map(w=>w.entries[0].status),['matched','matched'])
 const changed=await scan(pack(1),world([row(1,1)]))
 assert.deepEqual(findings(changed),['warn/WORLD_VERSION'])
 const issue=changed.issues[0]
 assert.equal(issue.topic,'packs')
 assert.match(issue.title,/1\.1\.0.*1\.0\.0/)
 assert.match(issue.where.join(' '),/world_behavior_packs.*manifest\.json/)
})
test('W2 missing packs and wrong types are separate, unrelated inputs remain uncovered',async()=>{
 const r=await scan(pack(1),world([row(2),row(1)],'resource'),{'misc.json':{}})
 assert.deepEqual(findings(r),['error/UNSCANNED','warn/WORLD_MISSING','warn/WORLD_TYPE'])
 assert.equal(r.coverage.unassigned,1)
})
test('W3 script-only behavior and a sibling resource pack work in one directory',async()=>{
 const files={...paths('bp',pack(1,{'scripts/main.js':'x'},'script')),
  ...paths('rp',rp(2)),...world([row(1)]),...world([row(2)],'resource')}
 files['bp/manifest.json'].modules[0].entry='scripts/main.js'
 const r=await scan(paths('demo',files))
 assert.deepEqual(findings(r),[])
 assert.equal(r.worldLists.length,2)
})
test('W4 invalid shape, UUID, entries and repeated references stay visible',async()=>{
 const r=await scan(pack(1),world([null,{pack_id:'x'},row(1),row(1),{pack_id:id(2)}]))
 assert.deepEqual(findings(r),['error/WORLD_FORMAT','error/WORLD_FORMAT','error/WORLD_FORMAT','warn/WORLD_DUP'])
 assert.deepEqual(findings(await scan(pack(1),world({}))),['error/WORLD_FORMAT'])
 assert.deepEqual(findings(await scan(pack(1),world('{'))),['error/JSON'])
 assert.deepEqual(findings(await scan(pack(1),world([]))),[])
})
test('W5 duplicated installed headers make the result ambiguous',async()=>{
 const r=await scan(pack(1),pack(1),world([row(1,1)]))
 assert.deepEqual(findings(r),['error/DUP'])
 assert.equal(r.worldLists[0].entries[0].status,'ambiguous')
})
test('W6 world files are optional; embedded example lists do not change selected packs',async()=>{
 const r=await scan(pack(1,paths('docs',world([row(2)]))))
 assert.deepEqual(findings(r),[])
 assert.deepEqual(r.worldLists,[])
 const loose=await scan(pack(1),{'note.txt':'n',...world([row(1)])})
 assert.deepEqual(findings(loose),['warn/ORPHAN'])
})

test('A6 controller states need aliases in the referencing entity, not another entity',async()=>{
 const second={'entity/other.json':{'minecraft:client_entity':{description:{identifier:'demo:other',animations:{flap:motion}}}}}
 const refs=rp(1,{...client({fly:control},['fly']),...second})
 const r=await scan(refs,rp(2,{...clips,...controllers}))
 assert.deepEqual(findings(r),['warn/ANIMATION_ALIAS'])
 assert.match(r.issues[0].where.join(' '),/bird\.json.*flight\.json.*states\.default/)
 assert.match(r.issues[0].title,/flap/)
})
test('A7 ambiguous controllers do not guess the active state list',async()=>{
 const c=rp(1,client({fly:control},['fly']))
 const competing=rp(2,{'animation_controllers/override.json':{
   animation_controllers:{[control]:{states:{default:{animations:['different']}}}}}})
 assert.deepEqual(findings(await scan(c,competing,rp(3,controllers))),['warn/DUP'])
})
test('A8 conditional state keys resolve without scanning the Molang value',async()=>{
 const clipSet=rp(2,{...clips,'animation_controllers/f.json':{
   animation_controllers:{[control]:{states:{start:{animations:[{flap:'query.is_moving'}]}}}}}})
 assert.deepEqual(findings(await scan(rp(1,client({fly:control,flap:motion},['fly'])),clipSet)),[])
 assert.deepEqual(findings(await scan(clipSet,rp(1,client({fly:control},['fly'])))),['warn/ANIMATION_ALIAS'])
})
test('W7 duplicate JSON keys never yield a confirmed match',async()=>{
 const list='[{"pack_id":"'+id(2)+'","pack_id":"'+id(1)+'","version":[1,0,0]}]'
 const r=await scan(world(list),pack(1))
 assert.deepEqual(findings(r),['error/JSON_KEY'])
 assert.equal(r.worldLists[0].invalid,true)
 assert.equal(r.worldLists[0].entries.length,0)
})
test('W8 explicit world input requires a pack for comparison, not a missing manifest error per file',async()=>{
 const r=await scan(world([row(1),row(2)]))
 assert.deepEqual(findings(r),['error/EMPTY'])
 assert.equal(r.worldLists[0].entries[0].status,'unknown')
 assert.match(r.issues[0].fix,/世界清单/)
})
