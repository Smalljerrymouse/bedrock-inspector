'use strict'
const test=require('node:test'),assert=require('node:assert/strict')
const {killed,changeOnce}=require('./mutations')
test('mutation score requires the specified assertion, not a crash or empty suite',()=>{
 const fail={name:'L1 example',code:'ERR_ASSERTION',result:'fail'}
 const p={status:1,stdout:JSON.stringify(fail)}
 assert.equal(killed(p,'L1'),true)
 for(const v of [{status:0},{status:null,signal:'SIGTERM'},{error:new Error('timeout')},{stdout:''},
   {stdout:JSON.stringify({...fail,result:'pass'})},{stdout:JSON.stringify({...fail,code:'SyntaxError'})},
   {stdout:JSON.stringify({...fail,name:'L10 unrelated'})},{stdout:p.stdout+'\n'+p.stdout}]){
   assert.equal(killed({...p,...v},'L1'),false)
 }
})
test('mutation anchors must be unique and alter the intended source',()=>{
 assert.equal(changeOnce('123','2','4'),'143')
 for(const args of [['123','2','2'],['123','4','5'],['121','1','4']]){
   assert.throws(()=>changeOnce(...args))
 }
})
