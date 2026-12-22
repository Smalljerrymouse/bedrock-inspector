'use strict'
const test=require('node:test'),assert=require('node:assert/strict')
const {inspect}=require('../src/analyze')
function scan(text){
 return inspect({docs:[
  {source:'set/',path:'manifest.json',text:'{"header":{"uuid":"a","version":[1,0,0]},"modules":[{"type":"data"}]}'},
  {source:'set/',path:'entries.json',text}
 ]})
}
test('escaped keys collide only in one object, with both source positions',()=>{
 const r=scan('{\n "a":1,\n "\\u0061":2,\n "b":[{"a":1},{"a":1}]}')
 assert.deepEqual(r.issues.map(i=>i.code),['JSON_KEY'])
 assert.match(r.issues[0].where[0],/2:2/)
 assert.match(r.issues[0].where[1],/3:2/)
})
test('comment markers and trailing commas in strings remain literal',()=>{
 const r=scan('{"url":"https://x/*,*/", "key,}":0,"key}":1, /* "url": 3 */ }')
 assert.equal(r.total,0)
 assert.equal(r.coverage.strict,1)
 assert.equal(r.coverage.relaxed,1)
})
test('single array comma and unfinished comments are not recovered as valid JSON',()=>{
 for(const s of ['{"list":[,]}','{"k":1} /*'])assert.equal(scan(s).counts.error,1)
})
test('bad nested manifest isolates the files below it',()=>{
 const m={source:'local/',path:'manifest.json',text:'{"header":{"uuid":"1","version":[1,0,0]},"modules":[{"type":"data"}]}'}
 const r=inspect({docs:[m,{...m,path:'inner/manifest.json',text:'{'},{...m,path:'inner/asset.json',text:'{}'}]})
 assert.equal(r.coverage.unassigned,1)
 assert.equal(r.json,1)
})
test('a nested manifest that cannot be decoded never leaks contents to a parent',async()=>{
 const file=(path,bytes)=>({path,size:bytes.length,async read(){return bytes}})
 const input=await require('../src/read').collect([[
  file('manifest.json',Buffer.from('{"header":{"uuid":"m","version":[1,2,3]},"modules":[{"type":"data"}]}')),
  file('bad/manifest.json',Buffer.from([0xff])),
  file('bad/ignored.json',Buffer.from('{"a":2,"a":3}'))
 ]])
 const r=inspect(input)
 assert.deepEqual(r.issues.map(i=>i.code),['READ','ORPHAN'])
 assert.equal(r.coverage.unassigned,1)
})
