'use strict'
// 31 minimal, independently constructed inputs from the 0.1.0 field review.
const test=require('node:test'),assert=require('node:assert/strict')
const {collect}=require('../src/read')
const {inspect}=require('../src/analyze')
const uuid=n=>'820cefa0-60c4-4563-8899-'+String(n).padStart(12,'0')
const manifest=(n=1,kind='data',moduleId=n+100,dependencies=[])=>({
  format_version:2,header:{name:'Demo '+n,description:'fixture',uuid:uuid(n),version:[1,0,0],min_engine_version:[1,21,0]},
  modules:[{type:kind,uuid:uuid(moduleId),version:[1,0,0]}],dependencies})
const bp=(data={},h=manifest())=>({'manifest.json':h,...data})
const rp=(data={},n=2)=>bp(data,manifest(n,'resources'))
function inputs(groups){
 return groups.map(group=>Object.entries(group).map(([path,x])=>{
  const bytes=Buffer.isBuffer(x)?x:Buffer.from(typeof x==='string'?x:JSON.stringify(x))
  return {path,size:bytes.length,async read(){return bytes}}
 }))
}
const describe=id=>({identifier:'demo:'+id})
const make=(key,identifier,components)=>({format_version:'1.21.20',[key]:{description:describe(identifier),components}})
const recipe=(type,id,fields)=>({format_version:'1.21.20',['minecraft:recipe_'+type]:{description:describe(id),tags:['crafting_table'],unlock:[{context:'AlwaysUnlocked'}],...fields}})
const a='minecraft:stick',b='minecraft:stone',c='minecraft:paper',d='minecraft:apple'
const pair=(x,y)=>bp({'recipes/one.json':x,'recipes/two.json':y})
const sh=(id,items,item)=>recipe('shapeless',id,{ingredients:items.map(item=>({item})),result:{item}})
const shaped=(id,char,item)=>recipe('shaped',id,{key:{[char]:{item:a}},pattern:[char+char],result:{item}})
const furnace=(id,input,output)=>recipe('furnace',id,{input,output,tags:['furnace']})
const icon=bp({'items/a.json':make('minecraft:item','cup',{'minecraft:icon':{textures:{default:'cup'}}})})
const atlas={'textures/item_texture.json':{resource_pack_name:'demo',texture_name:'atlas.items',texture_data:{cup:{textures:'textures/items/cup'}}}}
const ref={'items/a.json':make('minecraft:item','drink',{'minecraft:food':{nutrition:1,using_converts_to:'demo:bowl'}})}
const dep=v=>bp({},manifest(1,'data',101,[{uuid:uuid(2),version:v}]))
const geometry=id=>({description:{identifier:'geometry.'+id,texture_width:16,texture_height:16},bones:[]})
const modelRef=bp({'blocks/b.json':make('minecraft:block','desk',{'minecraft:geometry':'geometry.desk'})})
const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=','base64')
const expected={
 J1:[],J2:['JSON_KEY'],J3:['JSON'],J4:['ORPHAN'],J5:['UNSCANNED'],
 P1:['DUP'],P2:['MODULE_UUID'],P3:['REF'],P4:['DEP_VERSION'],P5:[],
 R1:['RECIPE'],R2:['RECIPE'],R3:['RECIPE'],R4:[],R5:['REF'],R6:[],R7:['RECIPE'],
 T1:['EXTERNAL'],T2:['TEXTURE'],T3:['EMPTY_IMAGE'],T4:[],T5:['CASE'],T6:['DUP'],T7:['EXTERNAL'],
 G1:[],G2:['EXTERNAL'],X1:['REF'],X2:['GROUP'],X3:['UI_PATH'],X4:['LANG_KEYS'],X5:[]
}
function check(id,label,...groups){
 test(id+' '+label,async()=>{
  const r=inspect(await collect(inputs(groups)))
  assert.deepEqual(r.issues.map(x=>x.code),expected[id])
  if(id==='T6')assert.equal(r.issues[0].level,'note')
  if(id==='X5')assert.equal(r.coverage.scripts,1)
  if(id==='T2'||id==='T5')assert.ok(r.issues[0].where.some(x=>x.includes('items/a.json')))
 })
}
check('J1','字符串内的 URL、文件头 BOM、注释及尾逗号',bp({'items/a.json':'\uFEFF{"url":"https://demo.invalid/a",//test\n"b":2,}'}))
check('J2','同一对象内的重复键',bp({'items/a.json':'{"x":1,"x":2}'}))
check('J3','空 JSON 文件',bp({'items/a.json':''}))
check('J4','同一个目录输入内，正常包旁边还有无清单的错误 JSON',{'valid/manifest.json':manifest(),'orphan/items/a.json':'{'})
check('J5','分两次输入，第二份缺清单',bp(),{'items/a.json':'{'})
check('P1','同一个包重复添加',bp(),bp())
check('P2','不同包重复使用模块 UUID',bp(),bp({},manifest(2,'resources',101)))
check('P3','漏掉依赖包',dep([1,0,0]))
check('P4','已选依赖包但版本低于声明',dep([2,0,0]),rp())
check('P5','已选依赖包且版本一致',dep([1,0,0]),rp())
check('R1','无序配方材料次序相反、产出不同',pair(sh('a',[a,b],c),sh('b',[b,a],d)))
check('R2','有序配方相同布局与材料、不同符号和产出',pair(shaped('a','A',c),shaped('b','X',d)))
check('R3','熔炉相同输入不同产出',pair(furnace('a',a,c),furnace('b',a,d)))
check('R4','熔炉输入不同',pair(furnace('a',a,c),furnace('b',b,d)))
check('R5','熔炉输入引用缺失的自定义物品',bp({'recipes/a.json':furnace('a','demo:unknown',d)}))
check('R6','无序配方相同材料，产出对象仅 JSON 键顺序不同',pair(
   recipe('shapeless','a',{ingredients:[{item:b}],result:{item:c,count:2}}),
   recipe('shapeless','b',{ingredients:[{item:b}],result:{count:2,item:c}})))
check('R7','有序配方相同布局、相同符号和材料、不同产出',pair(shaped('a','A',c),shaped('b','A',d)))
check('T1','图标无图集键',icon)
check('T2','有图集键但找不到图片',icon,rp(atlas))
check('T3','路径存在但贴图为零字节',icon,rp({...atlas,'textures/items/cup.png':Buffer.alloc(0)}))
check('T4','图标链完整',icon,rp({...atlas,'textures/items/cup.png':png}))
check('T5','图集路径大小写差异',icon,rp({...atlas,'textures/items/Cup.png':png}))
check('T6','两个包同路径且图片字节完全一致',rp({'textures/a.png':png}),rp({'textures/a.png':png},3))
check('T7','方块材质引用缺失的地形图集键',bp({'blocks/a.json':make('minecraft:block','brick',{'minecraft:material_instances':{'*':{texture:'demo_absent'}}})}))
check('G1','一个文件内的第二个模型确实存在',modelRef,rp({'models/m.geo.json':{'minecraft:geometry':[geometry('a'),geometry('desk')]}}))
check('G2','第二个模型被删除',modelRef,rp({'models/m.geo.json':{'minecraft:geometry':[geometry('a')]}}))
check('X1','消耗后返还物品未提供',bp(ref))
check('X2','实体事件添加了未定义的组件组',bp({'entities/a.json':{'minecraft:entity':{description:describe('bird'),component_groups:{},events:{'demo:go':{add:{component_groups:['demo:flying']}}}}}}))
check('X3','两个包提供同路径 HUD 布局',rp({'ui/hud_screen.json':{namespace:'a'}}),rp({'ui/hud_screen.json':{namespace:'b'}},3))
check('X4','两种语言翻译键集合不同',rp({'texts/zh_CN.lang':'item.demo:book.name=示例','texts/en_US.lang':'item.demo:leaf.name=Leaf'}))
check('X5','语言文件、脚本内容不参与解析',bp({'texts/test.lang':'abc','scripts/main.js':'not valid JavaScript'}))
