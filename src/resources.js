'use strict'
const {canonical}=require('./recipes')

// Compare required arguments, not translation order or wording.
// Skip ambiguous mixed styles and unfamiliar format strings.
function slots(value){
  const ids=new Set()
  let next=0,indexed=false
  for(const m of value.split(/\t|##/,1)[0].matchAll(/%%([1-9]\d*)|%([1-9]\d*)\$s|%s|%/g)){
    if(m[0]==='%')return null
    if(m[0]==='%s')ids.add(String(++next))
    else{indexed=true;ids.add(m[1]||m[2])}
  }
  if(next&&indexed)return null
  return [...ids].sort().join(', ')
}
const objectMap=x=>x&&typeof x==='object'&&!Array.isArray(x)?x:{}
function animationKind(id){
  if(typeof id!=='string'||!/^[a-z0-9_.:-]+$/i.test(id))return
  if(id.startsWith('controller.animation.'))return '动画控制器'
  if(id.startsWith('animation.'))return '动画'
}
function clientAnimations(client,loc,refs,add,uses){
  if(!client)return
  const aliases=new Set(),missing=new Set()
  function aliasMap(mapping,field){
    for(const [alias,id] of Object.entries(objectMap(mapping))){
      aliases.add(alias)
      const type=animationKind(id)
      if(type)refs.push([type,id,loc+' · '+field+'.'+alias])
      if(type==='动画控制器')uses.push({id,aliases,loc:loc+' · '+field+'.'+alias})
    }
  }
  aliasMap(client.animations,'animations')
  if(Array.isArray(client.animation_controllers))client.animation_controllers.forEach(
    (mapping,i)=>aliasMap(mapping,'animation_controllers['+i+']'))
  const steps=client.scripts?.animate
  if(!Array.isArray(steps))return
  steps.forEach((step,i)=>{
    // The keys are aliases. Conditional values can be arbitrary Molang.
    for(const name of typeof step==='string'?[step]:Object.keys(objectMap(step))){
      if(aliases.has(name)||missing.has(name)||!/^[\w.:-]+$/.test(name))continue
      missing.add(name)
      const at=loc+' · scripts.animate['+i+']'
      const kind=animationKind(name)
      if(kind)refs.push([kind,name,at])
      else add('warn','ANIMATION_ALIAS','当前外观未声明动画别名 · '+name,[at],
        '在同一外观的 description.animations 里核对别名和完整动画或控制器 ID。')
    }
  })
}

// State names refer to the client that uses the controller. Do not merge alias maps.
function controllerAliases(controllers,uses,add){
  let remaining=100000
  for(const use of uses){
    const list=controllers.get(use.id)
    if(!list||list.length!==1)continue
    const controller=list[0]
    for(const [alias,where] of controller.names){
      if(--remaining<0){
        add('note','ANIMATION_LIMIT','控制器引用过多，部分状态未检查',[use.loc],'请分批检查包含大量共享动画控制器的资源包。')
        return
      }
      if(!use.aliases.has(alias))add('warn','ANIMATION_ALIAS','控制器在当前实体缺少动画别名 · '+alias,
        [use.loc,where],'核对当前客户端实体的 animations 映射。其他实体的同名别名不会在这里生效。')
    }
  }
}
function stateAliases(value,loc){
  const names=new Map()
  for(const [state,body] of Object.entries(objectMap(value.states))){
    if(!Array.isArray(body?.animations))continue
    body.animations.forEach((step,i)=>{
      for(const alias of typeof step==='string'?[step]:Object.keys(objectMap(step))){
        if(!/^[\w.:-]+$/.test(alias)||animationKind(alias)||names.has(alias))continue
        names.set(alias,loc+' · states.'+state+'.animations['+i+']')
      }
    })
  }
  return names
}

function groupChecks(entity,loc,add){
  if(!entity?.events)return
  const known=entity.component_groups||{}
  for(const [event,body] of Object.entries(entity.events)){
    const missing=new Set(),todo=[body]
    while(todo.length){
      const step=todo.pop()
      if(!step||typeof step!=='object')continue
      for(const op of ['add','remove']){
        const ids=step[op]?.component_groups
        if(Array.isArray(ids))for(const id of ids){
          if(typeof id==='string'&&!Object.hasOwn(known,id))missing.add(id)
        }
      }
      for(const key of ['sequence','randomize']){
        if(Array.isArray(step[key]))for(const child of step[key])todo.push(child)
      }
    }
    for(const id of missing)add('warn','GROUP','事件 '+event+' 引用了未定义的组件组 · '+id,
      [loc+' · events.'+event],'核对当前实体的 component_groups 和事件中的 add、remove。')
  }
}
// Exact identifiers confirmed in Mojang's sample packs. See docs/vanilla.md.
// Only consult these after looking for an explicit definition or texture override.
function vanillaIndex(coverage){
  const known=new Map([
    ['方块',new Set(['flowing_water'])],
    ['地形贴图键',new Set(['fire_0','still_water_grey'])],
    ['模型',new Set(['geometry.item_sprite'])],
    ['动画',new Set(['animation.actor.billboard'])],
    ['渲染控制器',new Set(['controller.render.default','controller.render.item_sprite',
      'controller.render.armor','controller.render.item_default'])],
    ['贴图',new Set(['textures/misc/enchanted_item_glint','textures/models/armor/diamond_1',
      'textures/ui/store_play_button_mask',...Array.from({length:10},(_,n)=>'textures/environment/destroy_stage_'+n)])]
  ])
  const rows=new Map()
  return (type,id,loc)=>{
    if(!known.get(type)?.has(id))return false
    const key=type+'|'+id
    if(!rows.has(key)){
      const row={type,id,count:0,example:loc}
      rows.set(key,row)
      coverage.vanilla.push(row)
    }
    rows.get(key).count++
    return true
  }
}
function resourceIndex({add,define,ref,refs,coverage,vanilla,recordUse}){
  const pictures=new Map(),folded=new Map(),textures=[],uses=new Map()
  const layouts=new Map(),languages=new Map()
  const controllers=new Map(),controllerUses=[]
  function push(map,key,value){
    if(!map.has(key))map.set(key,[])
    map.get(key).push(value)
  }
  // In .material keys the colon denotes inheritance, not a namespace.
  function materials(j,loc,ambiguous){
    for(const [key,body] of Object.entries(objectMap(j.materials))){
      if(key==='version'||!body||typeof body!=='object'||Array.isArray(body))continue
      const [name,parent='']=key.split(':',2)
      define('材质',name,ambiguous?undefined:{parent,body},loc+' · '+key)
    }
  }
  function image(f,d,loc){
    coverage.images++
    if(d.digest)coverage.compared++
    push(pictures,f,{loc,size:d.size,digest:d.digest})
    folded.set(f.toLowerCase(),f)
  }
  function language(p,d,loc){
    coverage.languages++
    const keys=new Map()
    let line=0
    for(const raw of d.text.split(/\r\n?|\n/)){
      line++
      const s=raw.trim(),eq=s.indexOf('=')
      if(s.startsWith('#')||eq<1)continue
      const k=s.slice(0,eq).trim()
      if(keys.has(k))add('warn','LANG_DUP','语言文件重复定义 · '+k,
        [loc+' · '+keys.get(k).line,loc+' · '+line],'保留需要的那一条翻译，核对两行的用途。')
      keys.set(k,{line,signature:slots(s.slice(eq+1))})
    }
    push(languages,p,{loc,keys})
  }
  function texture(x,loc,key){
    for(const entry of (Array.isArray(x)?x:[x])){
      const path=typeof entry==='string'?entry:entry?.path
      if(typeof path==='string'&&path)textures.push({path,loc,key})
    }
  }
  function use(type,id,loc){
    if(typeof id!=='string'||!id)return
    refs.push([type,id,loc])
    push(uses,type+'|'+id,loc+' · '+id)
  }
  function blockComponents(components,loc){
    if(!components)return
    const g=components['minecraft:geometry']
    const id=g?.identifier??g
    if(typeof id==='string'&&!id.startsWith('minecraft:'))refs.push(['模型',id,loc])
    for(const [face,mat] of Object.entries(components['minecraft:material_instances']||{})){
      use('地形贴图键',mat?.texture,loc+' · '+face)
    }
    const drop=components['minecraft:loot']
    if(typeof drop==='string'&&drop)refs.push(['掉落表',drop,loc])
  }
  function register(j,f,loc,pack){
    // Server animations live in a separate namespace and cannot fill RP references.
    if(pack.types.includes('resources')){
      if(/^render_controllers\/.+\.jsonc?$/i.test(f)){
        for(const [id,body] of Object.entries(objectMap(j.render_controllers))){
          if(!id.startsWith('controller.render.')||!body||typeof body!=='object'||Array.isArray(body))continue
          coverage.renderControllers++
          define('渲染控制器',id,body,loc+' · '+id)
        }
      }
      const field=/^animations\/.+\.jsonc?$/i.test(f)?'animations':
        /^animation_controllers\/.+\.jsonc?$/i.test(f)?'animation_controllers':null
      if(field){
        const kind=field==='animations'?'动画':'动画控制器'
        for(const [id,value] of Object.entries(objectMap(j[field]))){
          if(animationKind(id)===kind&&value&&typeof value==='object'&&!Array.isArray(value)){
            const where=loc+' · '+field+'.'+id
            define(kind,id,value,where)
            if(kind==='动画控制器')push(controllers,id,{names:stateAliases(value,where)})
          }
        }
      }
    }
    if(/^ui\/.*\.json$/i.test(f))push(layouts,f,{loc,value:j})
    if(/^textures\/(item|terrain)_texture\.json$/i.test(f)){
      const type=/\/item_/i.test(f)?'物品贴图键':'地形贴图键'
      for(const [key,v] of Object.entries(j.texture_data||{})){
        define(type,key,v,loc)
        texture(v?.textures??v,loc+' · '+key,type+'|'+key)
      }
    }
    for(const [key,label] of Object.entries({'minecraft:item':'物品','minecraft:block':'方块','minecraft:entity':'实体','minecraft:client_entity':'客户端实体'})){
      const x=j[key]
      if(x)define(label,x.description?.identifier,x,loc)
    }
    groupChecks(j['minecraft:entity'],loc,add)
    if(Array.isArray(j['minecraft:geometry'])){
      for(const g of j['minecraft:geometry'])define('模型',g?.description?.identifier,g,loc)
    }
    if(/^models\//i.test(f)){
      for(const k of Object.keys(j))if(k.startsWith('geometry.'))define('模型',k,j[k],loc)
    }
    const wearable=pack.types.includes('resources')&&/^attachables\/.+\.jsonc?$/i.test(f)&&j['minecraft:attachable']?.description
    if(wearable){
      coverage.attachables++
      define('附着物',wearable.identifier,j['minecraft:attachable'],loc)
    }
    const client=wearable||j['minecraft:client_entity']?.description
    if(Array.isArray(client?.render_controllers)){
      for(const [i,step] of client.render_controllers.entries()){
        for(const id of typeof step==='string'?[step]:Object.keys(objectMap(step))){
          if(/^controller\.render\.[\w.:-]+$/.test(id))refs.push(['渲染控制器',id,loc+' · render_controllers['+i+']'])
        }
      }
    }
    clientAnimations(client,loc,refs,add,controllerUses)
    for(const [k,g] of Object.entries(client?.geometry||{})){
      if(typeof g==='string'&&g.startsWith('geometry.'))refs.push(['模型',g,loc+' · '+k])
    }
    for(const [k,t] of Object.entries(client?.textures||{}))texture(t,loc+' · '+k)
    const block=j['minecraft:block']
    blockComponents(block?.components,loc)
    if(Array.isArray(block?.permutations))block.permutations.forEach((x,i)=>
      blockComponents(x?.components,loc+' · permutations['+i+']'))
    const item=j['minecraft:item']?.components
    if(item){
      const id=j['minecraft:item'].description?.identifier
      const itemLoc=loc+' · '+(typeof id==='string'?id:'物品')
      const target=item['minecraft:block_placer']?.block
      const placed=target?.name??target
      if(typeof placed==='string'&&!placed.startsWith('minecraft:'))refs.push(['方块',placed,itemLoc])
      const entity=item['minecraft:entity_placer']?.entity
      if(typeof entity==='string'&&entity.includes(':')&&!entity.startsWith('minecraft:'))
        refs.push(['实体',entity.split('<')[0],itemLoc])
      const returned=item['minecraft:food']?.using_converts_to
      ref(returned?.item??returned,itemLoc+' · using_converts_to')
      const icon=item['minecraft:icon']
      use('物品贴图键',icon?.textures?.default??icon?.texture??icon,itemLoc)
    }
    if(/^(loot_tables|trading)\//i.test(f)){
      const todo=[j]
      while(todo.length){
        const obj=todo.pop()
        if(obj.type==='item')ref(obj.name,loc)
        if(obj.type==='loot_table'&&typeof obj.name==='string')refs.push(['掉落表',obj.name,loc])
        if(typeof obj.item==='string')ref(obj.item,loc)
        for(const child of Object.values(obj))if(child&&typeof child==='object')todo.push(child)
      }
    }
  }
  function report(){
    controllerAliases(controllers,controllerUses,add)
    for(const [path,list] of layouts){
      if(list.length<2)continue
      const first=canonical(list[0].value)
      if(list.some(x=>canonical(x.value)!==first))add('warn','UI_PATH','多份界面布局内容不同 · '+path,
        list.map(x=>x.loc),'确认是否有意替换原界面。核对加载顺序，并在测试世界中检查显示。')
    }
    for(const langs of languages.values()){
      if(langs.length<2)continue
      const union=new Set(),params=new Map()
      for(const {keys,loc} of langs)for(const [key,{line,signature}] of keys){
        union.add(key)
        if(signature==null)continue
        const where=loc+' · '+line+' · 参数 '+(signature||'无')
        const first=params.get(key)
        if(!first)params.set(key,{signature,where})
        else if(first.signature!==signature)add('note','LANG_SLOTS','翻译占位符使用的参数不同 · '+key,
          [first.where,where],'请核对译文需要的参数编号和数量。调换参数顺序或有意省略时可忽略。')
      }
      const missing=[]
      for(const {keys,loc} of langs){
        const count=union.size-keys.size
        if(!count)continue
        const sample=[]
        for(const k of union)if(!keys.has(k)){
          sample.push(k)
          if(sample.length===3)break
        }
        missing.push(loc+' · 少 '+count+' 项，例如 '+sample.join('、'))
      }
      if(missing.length)add('note','LANG_KEYS','同一包的语言文件包含不同的翻译键',missing,
        '按键名对照其他语言文件，确认是否依赖语言回退。译文无需相同。')
    }
    const emptyTraces=new Map(),missingTextures=new Map()
    for(const {path,loc,key} of textures){
      const trace=[...(uses.get(key)||[]).slice(0,32),loc]
      const variants=[path,...['.png','.tga','.jpg','.jpeg'].map(s=>path+s)]
      const found=variants.find(x=>pictures.has(x))
      if(recordUse){
        for(const variant of found?[found]:variants)recordUse('贴图|'+variant,loc)
      }
      if(found){
        if(!emptyTraces.has(found))emptyTraces.set(found,trace)
        continue
      }
      const real=variants.map(x=>folded.get(x.toLowerCase())).find(Boolean)
      if(real)add('warn','CASE','贴图路径大小写不一致 · '+path,[...trace,pictures.get(real)[0].loc],
        '将引用改成与实际文件完全一致的大小写。')
      else if(!vanilla('贴图',path,loc)){
        if(!missingTextures.has(path))missingTextures.set(path,new Set())
        for(const at of trace)missingTextures.get(path).add(at)
      }
    }
    for(const [path,locations] of missingTextures){
      add('note','TEXTURE','未在所选包中找到贴图 · '+path,[...locations],
        '可能使用原版资源或其他资源包。确认来源后再补图。')
    }
    for(const [path,files] of pictures){
      for(const file of files)if(file.size===0)add('error','EMPTY_IMAGE','贴图文件为零字节 · '+path,
        [...(emptyTraces.get(path)||[]),file.loc],'核对原始图片和打包结果，重新导出有效图片。')
      if(files.length<2)continue
      const compared=files.every(x=>x.digest)
      const different=files.some(x=>x.size!==files[0].size)||(compared&&files.some(x=>x.digest!==files[0].digest))
      const state=different?'内容不同':compared?'内容相同':'内容未比较'
      add(different?'warn':'note','DUP','贴图路径重复，'+state+' · '+path,files.map(x=>x.loc),
        different?'文件内容不同。请确认预期使用哪一份，并核对覆盖顺序。':
        compared?'文件字节一致，通常无需调整。':'仅比较了路径，请手动核对文件内容。')
    }
  }
  return {image,language,materials,register,report}
}
module.exports={resourceIndex,vanillaIndex}
