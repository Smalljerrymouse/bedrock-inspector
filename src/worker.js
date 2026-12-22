function sample(updated=false){
  const docs=[]
  const uuid=i=>'00000000-0000-4000-8000-00000000000'+i
  for(const [i,name] of ['茶园','小镇','茶园贴图'].entries()){
    const source=name+'.mcpack › '
    const put=(path,x)=>docs.push({source,path,text:JSON.stringify(x)})
    put('manifest.json',{format_version:2,header:{name,uuid:uuid(i),version:updated&&i===1?[1,1,0]:[1,0,0]},
      modules:[{type:i===2?'resources':'data',uuid:uuid(i+3),version:[1,0,0]}],
      dependencies:i?[]:[{uuid:uuid(2),version:[1,1,0]}]})
    if(i===0)put('items/soup.json',{'minecraft:item':{description:{identifier:'garden:soup'},
      components:{'minecraft:max_stack_size':updated?32:16,'minecraft:food':{using_converts_to:'town:bowl'}}}})
    if(i===0){
      for(const part of ['seed','leaf','tea','glaze','glazed']){
        put('items/'+part+'.json',{'minecraft:item':{description:{identifier:'garden:'+part}}})
      }
      for(const part of ['paper','box','token','bundle']){
        put('items/'+part+'.json',{'minecraft:item':{description:{identifier:'garden:'+part}}})
      }
      function batch(name,id,q,output,count){
        put('recipes/'+name+'.json',{'minecraft:recipe_shapeless':{
          description:{identifier:'garden:'+name},tags:['crafting_table'],
          ingredients:[{item:id,count:q}],result:{item:'garden:'+output,count}}})
      }
      batch('paper','minecraft:bamboo',updated?3:2,'paper',4)
      batch('pulp','minecraft:sugar_cane',1,'paper',3)
      batch('box','garden:paper',3,'box',4)
      batch('box_extra','garden:paper',5,'box',4)
      batch('pack','garden:token',9,'bundle',1)
      batch('unpack','garden:bundle',1,'token',updated?9:10)
      function craft(name,materials,output=name){
        put('recipes/'+name+'.json',{'minecraft:recipe_shapeless':{
          description:{identifier:'garden:make_'+name},tags:['crafting_table'],
          ingredients:materials.map(item=>({item})),result:{item:'garden:'+output}}})
      }
      craft('seed',['garden:leaf'])
      craft('leaf',['garden:seed'])
      craft('tea',['garden:leaf','minecraft:stick'])
      craft('glazed',['garden:glaze'])
      if(updated)craft('seed_starter',['minecraft:wheat_seeds'],'seed')
      put('entities/trader.json',{'minecraft:entity':{description:{identifier:'garden:trader'},
        components:{'minecraft:trade_table':{table:'trading/garden.json'}}}})
      put('trading/garden.json',{tiers:[{trades:[{wants:[{item:'minecraft:emerald'}],gives:[{item:'garden:glaze'}]}]}]})
    }
    if(i===1)put('items/bowl.json',{'minecraft:item':{description:{identifier:updated?'town:dish':'town:bowl'}}})
    if(i<2)put('items/cup.json',{'minecraft:item':{description:{identifier:'garden:cup'},components:{'minecraft:max_stack_size':16+i}}})
    if(i<2)put('recipes/cup.json',{'minecraft:recipe_shapeless':{
      description:{identifier:i?'town:bowl':'garden:cup'},tags:['crafting_table'],
      ingredients:[{item:'minecraft:bamboo',count:3}],result:{item:i?'minecraft:bowl':'garden:cup'}}})
    if(i<2)put('loot_tables/chests/garden.json',{pools:[{rolls:1,entries:[{type:'item',name:i?'minecraft:apple':'minecraft:paper'}]}]})
    if(i===2){
      put('textures/item_texture.json',{texture_data:{cup:{textures:'textures/items/Cup'}}})
      docs.push({source,path:'textures/items/cup.png'})
    }
  }
  docs.push({source:'示例 › ',path:'world_behavior_packs.json',text:JSON.stringify([
    {pack_id:uuid(0),version:[1,0,0]},{pack_id:uuid(1),version:[1,1,0]}])})
  return {docs}
}

async function readGroups(groups,upgrade=false){
  const files=groups.map(group=>group.map(f=>({
    path:f.webkitRelativePath||f.name,size:f.size,read:async()=>new Uint8Array(await f.arrayBuffer())
  })))
  return collect(files,{compareImages:upgrade})
}
let base
self.onmessage=async({data})=>{
  try{
    const withStarts=input=>({...input,reachOptions:data.reachOptions})
    if(data.action==='upgrade'){
      const before=snapshot(withStarts(data.demo?sample():await readGroups(data.old,true)),{upgrade:true})
      const after=snapshot(withStarts(data.demo?sample(true):await readGroups(data.new,true)),{upgrade:true})
      self.postMessage(compare(before,after))
    }else if(data.action==='preview'){
      if(data.reachOptions)base=snapshot(withStarts(base.input))
      self.postMessage(data.disabled.length?preview(base,data.disabled):base.report)
    }else{
      base=snapshot(withStarts(data.demo?sample():await readGroups(data.groups)))
      self.postMessage(base.report)
    }
  }catch(e){self.postMessage({error:'检查中断 · '+e.message})}
}
