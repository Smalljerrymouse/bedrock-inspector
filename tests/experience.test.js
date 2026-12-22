'use strict'
const test=require('node:test')
const assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm')
const read=f=>fs.readFileSync(path.resolve(__dirname,'../src',f),'utf8')
const kit=vm.runInNewContext(read('locale.js')+'\n'+read('presentation.js')+'\n'+
  read('feedback.js').split('function feedbackButtons')[0]+
  '\nenglish=true;({t,englishText,diagnostic,issueText,maskNote,planSummary,feedbackCodes})')
test('English inspection leaves original values, identifiers and paths intact',()=>{
  const issue={code:'REF',where:['材料.mcpack › items/物品.json'],title:'未找到物品 · demo:错误',fix:'一起导入依赖包再检查。若仍缺失，请核对命名空间和拼写。'}
  const prev=JSON.stringify(issue),view=kit.issueText(issue)
  assert.match(view.title,/Missing Item · demo:错误/)
  assert.equal(view.where[0],issue.where[0])
  assert.match(view.fix,/dependencies/)
  assert.equal(JSON.stringify(issue),prev)
  assert.equal(kit.t('__proto__'),'__proto__')
})
test('English diagnostic templates handle embedded variables and irregular layouts',()=>{
  const cases=[
    ['同一个对象重复定义了键 · my_key','my_key'],
    ['示例包 · 声明 2.0.0，实际 1.0.0','2.0.0'],
    ['无序合成 · crafting_table 存在相同输入、不同产出','same inputs'],
    ['有序合成未参与碰撞比较 · 布局没有材料','Empty layout'],
    ['共同材料 minecraft:bamboo × 3。核对工作台和优先级。若需要同时保留两份配方，可更换材料或调整摆法。实际生效结果需在游戏内确认。','minecraft:bamboo'],
    ['各行长度为 1、2。请在游戏内核实空格位置。本张未参与碰撞、路径和材料计算。','1, 2'],
    ['物品 重复 · demo:box','demo:box'],
    ['事件 click 引用了未定义的组件组 · empty','empty'],
    ['检查中断 · 旧版和新版都需要至少一个可识别的包。','recognizable pack']
  ]
  for(const [original,marker] of cases){
    const label=kit.diagnostic(original)
    assert.ok(label.includes(marker),label)
    assert.doesNotMatch(label.replace('示例包',''),/\p{Script=Han}/u)
  }
})
test('English quantities and default copy use correct units',()=>{
  assert.match(kit.planSummary({status:'ready',rawUnits:1,batchCount:1}),/1 unit · 1 batch$/)
  assert.match(kit.planSummary({status:'ready',rawUnits:4,batchCount:7}),/4 units · 7 batches$/)
})
test('Every authored label and translated UI key has English copy',()=>{
  const layout=read('view.html').split('</style>')[1]
  const labels=[...layout.matchAll(/>([^<>]*\p{Script=Han}[^<>]*)<|(?:placeholder|title|aria-label)="([^"]+)"/gu)].map(m=>(m[1]||m[2]).trim())
  for(const file of ['interface.js','order.js','presentation.js','experience.js','feedback.js']){
    for(const m of read(file).matchAll(/\bt\('([^']+)'\)/g))labels.push(m[1])
  }
  assert.deepEqual([...new Set(labels.filter(x=>!Object.hasOwn(kit.englishText,x)))],[])
})
test('Private patterns are removed from a feedback note and codes are allowlisted',()=>{
  for(const line of ['C:\\Users\\alice\\secret.json','/home/alice/world','https://example.test/private','test@example.test','private.mcaddon','192.0.2.1','00000000-1111-4000-8000-000000000001']){
    assert.equal(kit.maskNote(line),'[masked]')
  }
  assert.equal(kit.maskNote('Expected 3 ingredients'),'Expected 3 ingredients')
  assert.ok(kit.feedbackCodes.has('RECIPE'))
  assert.equal(kit.feedbackCodes.has('PRIVATE_PACK_NAME'),false)
})
test('Local and hosted builds do not embed third-party services or feedback payloads',()=>{
  const layout=read('view.html')
  assert.match(layout,/default-src 'none'/)
  assert.match(layout,/form-action 'none'/)
  assert.match(layout,/id="openIssue" href="https:\/\/github.com\/Smalljerrymouse\/bedrock-inspector\/issues\/new" target="_blank" rel="noopener noreferrer"/)
  assert.doesNotMatch(layout,/<form|<iframe|<script [^>]*src=/i)
  for(const name of ['experience.js','feedback.js','interface.js'])assert.doesNotMatch(read(name),/fetch\(|sendBeacon\(|XMLHttpRequest|WebSocket\(/)
})
