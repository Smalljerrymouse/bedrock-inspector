'use strict'
const test=require('node:test'),assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path')
const root=path.resolve(__dirname,'..')
const read=p=>fs.readFileSync(path.join(root,p),'utf8').replace(/\r\n/g,'\n')
test('published offline page is built from the same source and version as the CLI',()=>{
 const html=read('dist/Bedrock-Inspector.html')
 const version=require('../package.json').version
 assert.equal(require('../src/analyze').inspect({docs:[]}).version,version)
 assert.ok(html.includes('v'+version))
 for(const name of fs.readdirSync(path.join(root,'src')).filter(p=>p.endsWith('.js'))){
   assert.ok(html.includes(read('src/'+name)),name+' is stale. Run node build.js')
 }
 const base=read('src/view.html').replace('@@VERSION@@',version)
   .replace('/*INTERFACE*/',()=>read('src/routes.js')+'\n'+read('src/optimize.js')+'\n'+read('src/plan.js')+'\n'+read('src/locale.js')+'\n'+read('src/presentation.js')+'\n'+read('src/interface.js')+'\n'+read('src/order.js')+'\n'+read('src/feedback.js')+'\n'+read('src/experience.js')).split('/*ENGINE*/')
 assert.equal(base.length,2)
 assert.ok(html.includes(base[0].slice('<!DOCTYPE html>'.length))&&html.endsWith(base[1]),'Stale page layout')
 assert.doesNotMatch(html,/<script\s+src=/i)
})
