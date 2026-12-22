'use strict'
const test=require('node:test'),assert=require('node:assert/strict')
const {inspect}=require('../src/analyze')
const a='aaaa0000-1234-4234-8888-012345678901',b='bbbb0000-1234-4234-8888-012345678902'
const m='cccc0000-1234-4234-8888-012345678903',n='dddd0000-1234-4234-8888-012345678904'
function pack(id,mod,dependencies=[],version=[1,2,0]){
  return {format_version:2,header:{name:'pack',uuid:id,version},
    modules:[{type:'data',uuid:mod,version:[1,0,0]}],dependencies}
}
const scan=(...items)=>inspect({docs:items.map((x,i)=>({source:'demo'+i+'/',path:'manifest.json',text:JSON.stringify(x)}))})
const dep=v=>pack(a,m,[{uuid:b.toUpperCase(),version:v}])
test('matched and higher versions use pack dependency semantics, not module versions',()=>{
 const r=scan(dep('1.2.0'),pack(b,n))
 assert.equal(r.total,0)
 assert.equal(r.packs[0].dependencies[0].status,'matched')
 const warn=scan(dep([1,1,0]),pack(b,n)).issues[0]
 assert.equal(warn.code,'DEP_VERSION')
 assert.equal(warn.level,'warn')
 assert.match(warn.title,/1\.1\.0.*1\.2\.0/)
 assert.equal(warn.where.length,2)
})
test('module_name is never resolved as a UUID',()=>{
 const r=scan(pack(a,m,[{module_name:'@minecraft/server',version:'2.0.0'}]))
 assert.equal(r.total,0)
 assert.equal(r.packs[0].dependencies[0].status,'native')
})
test('header versus module ID, case-insensitive and same-pack module duplicates',()=>{
 assert.equal(scan(pack(a,a.toUpperCase())).issues[0].code,'MODULE_UUID')
 const p=pack(a,m)
 p.modules.push({...p.modules[0],uuid:m.toUpperCase()})
 assert.equal(scan(p).issues[0].where.length,2)
 assert.equal(scan(pack(a,m),pack(b,a)).issues[0].code,'MODULE_UUID')
})
test('ambiguous versions never choose a winner from source order',()=>{
 const r=scan(dep('1.2.0'),pack(b,n,[],[2,0,0]),pack(b,n))
 assert.equal(r.packs[0].dependencies[0].status,'ambiguous')
 assert.deepEqual(r.issues.map(x=>x.code),['DUP'])
})
test('malformed and self dependencies',()=>{
 assert.ok(scan(pack(a,m,[{uuid:a,version:[1,2,0]}])).issues.some(x=>x.code==='SELF_DEP'))
 assert.ok(scan(pack(a,m,[{uuid:b,version:'yesterday'}]),pack(b,n)).issues.some(x=>x.code==='VERSION'))
 assert.ok(scan(pack(a,null)).issues.some(x=>x.code==='MODULE_UUID'))
})
test('a malformed dependency UUID needs a fix, not a missing pack',()=>{
 const r=scan(pack(a,m,[{uuid:'not-an-id',version:[1,0,0]}]))
 assert.deepEqual(r.issues.map(i=>[i.code,i.topic]),[['MANIFEST','packs']])
})
