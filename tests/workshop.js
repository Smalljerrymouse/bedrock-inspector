'use strict'
const {inspect}=require('../src/analyze')
const a='shop:a',b='shop:b',c='shop:c',d='shop:d',e='shop:e',wood='minecraft:stick',paper='minecraft:paper'
const units=(item,count=1)=>({item,count})
const recipe=(ingredients,result,extra={})=>({ingredients,result,...extra})
const shape=(pattern,key,result)=>({type:'shaped',pattern,key,result})
const cook=(input,output)=>({type:'furnace',input,output,tags:['furnace']})
function raw(recipes,more={},reachOptions={}){
 const docs=[]
 function add(path,x){docs.push({source:'1 · pack/ ',path,text:JSON.stringify(x)})}
 add('manifest.json',{header:{name:'Batches',uuid:'10000000-0000-4000-8000-000000000012',version:[1,0,0]},modules:[{type:'data'}]})
 for(const identifier of [a,b,c,d,e]){
   const path='items/'+identifier.split(':')[1]+'.json'
   if(!more[path])add(path,{'minecraft:item':{description:{identifier}}})
 }
 for(const [i,{type='shapeless',...values}] of recipes.entries()){
   add('recipes/'+i+'.json',{format_version:'1.21.0',['minecraft:recipe_'+type]:{
     description:{identifier:'shop:r'+i},tags:['crafting_table'],...values}})
 }
 for(const [path,x] of Object.entries(more))add(path,x)
 return {docs,reachOptions}
}
const scan=(...args)=>inspect(raw(...args))
const plan=(r,target,count=1,options={})=>require('../src/plan').planReport(r,{target,count,...options}).current
const totals=rows=>Object.fromEntries(rows.map(x=>[x.id,x.count]))
const bag=(id,count)=>({id,count})
module.exports={a,b,c,d,e,wood,paper,units,recipe,shape,cook,raw,scan,plan,totals,bag}
