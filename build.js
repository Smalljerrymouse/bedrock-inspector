'use strict'
const fs=require('node:fs')
const read=f=>fs.readFileSync(f,'utf8').replace(/\r\n/g,'\n')
// Static allowlist in dependency order. The offline worker never loads external modules.
const modules=['read','syntax','packs','worlds','recipes','resources','routes','sources','reach','production','analyze','changes']
const engine=[
  "'use strict'",
  'const table=Object.create(null)',
  'const require=id=>table[id]',
  ...modules.map(name=>[
    ';(function(module){',read('src/'+name+'.js'),
    "table['./"+name+"']=module.exports", '})({exports:{}})'
  ].join('\n')),
  "const {collect}=require('./read')",
  "const {snapshot,preview,compare}=require('./changes')",
  read('src/worker.js')
].join('\n')
const ui=read('src/routes.js')+'\n'+read('src/optimize.js')+'\n'+read('src/plan.js')+'\n'+read('src/locale.js')+'\n'+read('src/presentation.js')+'\n'+read('src/interface.js')+'\n'+read('src/order.js')+'\n'+read('src/feedback.js')+'\n'+read('src/experience.js')
if(/<\/script/i.test(engine+ui))throw Error('Unsafe script boundary')
const html=read('src/view.html').replace('<!DOCTYPE html>','<!DOCTYPE html>\n<!--\n'+read('LICENSE')+'-->')
  .replace('/*ENGINE*/',()=>engine).replace('/*INTERFACE*/',()=>ui).replace('@@VERSION@@',require('./package.json').version)
fs.mkdirSync('dist',{recursive:true})
fs.writeFileSync('dist/Bedrock-Inspector.html',html)
