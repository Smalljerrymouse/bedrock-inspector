'use strict'
const {parseDocument}=require('./syntax')
const {reachIndex}=require('./reach')
const {review}=require('./production')

const {resourceIndex,vanillaIndex}=require('./resources')
const {packIndex}=require('./packs')
const {worldKind,worldIndex}=require('./worlds')
const {recipeIndex,canonical}=require('./recipes')

function duplicateAdvice(kind,incomplete,same){
  if(kind==='包 UUID')return '检查是否同时装入了同一包的两个版本。先确认依赖，再选择需要的版本。'
  if(kind==='材质'){
    if(incomplete)return '先核对重复键，再比较同名材质。'
    return same?'父材质和定义相同，通常无需调整。':
      '核对同名材质的父材质和定义，检查是否有意替换。实际显示需在游戏内确认。'
  }
  if(kind==='掉落表'){
    if(incomplete)return '先修复读取、语法或重复键问题，再比较所有来源。'
    return same?'解析后的定义一致，通常无需调整。':
      '对照各来源的物品、权重和条件，确认是否有意覆盖。实际掉落请在独立世界验证。'
  }
  return '先确认是否有意覆盖，再核对加载顺序。作者改名时请同步修改引用。'
}

// Optional private trace for comparisons. Never serialize parsed documents in reports.
function inspect({docs,warnings=[],reachOptions},trace){
  const reach=reachIndex(reachOptions),uncertain=new Set(),spawnable=new Map()
  const emptyPreview=trace?.emptyPreview===true
  const issues=[],packs=[],defs=new Map(),refs=[]
  const slots={note:[],warn:[]}
  const coverage={strict:0,relaxed:0,relaxedFiles:[],invalid:0,unassigned:0,readErrors:warnings.length,
    scripts:0,attachables:0,renderControllers:0,vanilla:[],materials:0,images:0,compared:0,languages:0,other:0}
  let total=0,ambiguousJSONCount=0
  const counts={error:0,warn:0,note:0}
  function add(level,code,title,where,fix,topic='files'){
    total++;counts[level]++
    // Earlier low-priority results must not hide later errors in large packs.
    let index=issues.length
    if(index===2000){
      if(level==='note')return
      index=slots.note.pop()
      if(index===undefined&&level==='error')index=slots.warn.pop()
      if(index===undefined)return
    }
    slots[level]?.push(index)
    issues[index]={level,code,topic,title,where,fix}
  }
  for(const w of warnings)add('error','READ',w,[],w.includes('MiB 上限')?'请先确认该文件大小和用途，超限文件未读入，本报告不完整。':'请解压成文件夹后重试，当前报告不完整。')
  const roots=new Map(),sources=new Set(docs.map(x=>x.source)),covered=new Set()
  const orphans=new Map(),ambiguousJSON=new WeakSet()
  const keyFor=(source,root)=>source+'\0'+root
  function parse(d){
    const location=d.source+d.path
    try{
      const parsed=parseDocument(d.text)
      coverage[parsed.relaxed?'relaxed':'strict']++
      if(parsed.duplicates.length){ambiguousJSON.add(d);ambiguousJSONCount++}
      if(parsed.relaxed)coverage.relaxedFiles.push(location)
      for(const {name,first,second} of parsed.duplicates){
        add('error','JSON_KEY','同一个对象重复定义了键 · '+name,
          [location+' · '+first,location+' · '+second],
          '保留预期的值并合并其他字段。后续检查按最后一次定义读取。')
      }
      if(trace?.content&&!parsed.duplicates.length)trace.content.set(d,canonical(parsed.value))
      return parsed.value
    }catch(e){
      coverage.invalid++
      add('error','JSON',d.text?.trim()?'JSON 内容无法解析':'JSON 文件为空',[location],
        e instanceof RangeError?'嵌套层级过深，已停止分析此文件。':'检查括号、逗号、引号和文件编码。')
    }
  }
  function define(group,id,value,where){
    if(typeof id!=='string'||!id)return
    const key=group+'|'+id
    if(!defs.has(key))defs.set(key,[])
    defs.get(key).push({value,where})
  }
  const inTopic=topic=>(...args)=>add(...args,topic)
  const manifests=packIndex(inTopic('packs'),define)
  for(const d of docs){
    if(!/(^|\/)manifest\.json$/i.test(d.path))continue
    covered.add(d.source)
    const m=d.unreadable?null:parse(d),root=d.path.slice(0,-13)
    roots.set(keyFor(d.source,root),null) // Invalid subpacks cannot inherit the outer manifest.
    if(!m)continue
    const pack=manifests.register(m,d.source,root,d.source+d.path)
    if(pack){
      packs.push(pack)
      if(ambiguousJSON.has(d)){uncertain.add(pack);trace?.ambiguous.add(pack)}
      roots.set(keyFor(d.source,root),pack)
      trace?.owners.set(d,pack)
    }
  }
  manifests.resolve()
  const ownersByUUID=new Map()
  for(const p of packs){
    const earlier=ownersByUUID.get(p.uuid)
    if(earlier){uncertain.add(earlier);uncertain.add(p)}
    else ownersByUUID.set(p.uuid,p)
  }
  const worlds=worldIndex(packs,inTopic('packs'),emptyPreview)
  function ref(id,where,topic){
    if(typeof id==='string'&&id.includes(':')&&!id.startsWith('minecraft:'))refs.push(['物品',id,where,topic])
  }
  const vanilla=vanillaIndex(coverage)
  const resources=resourceIndex({add:inTopic('assets'),define,ref,refs,coverage,vanilla,recordUse:trace?.recordUse})
  const recipes=recipeIndex(inTopic('recipes'),(id,loc)=>ref(id,loc,'recipes'))
  for(const d of docs){
    let dir=d.path.slice(0,d.path.lastIndexOf('/')+1),p
    if(/(^|\/)manifest\.json$/i.test(d.path))continue
    while(dir&&!roots.has(keyFor(d.source,dir)))dir=dir.slice(0,dir.slice(0,-1).lastIndexOf('/')+1)
    p=roots.get(keyFor(d.source,dir))
    const kind=worldKind(d.path)
    if(kind&&(!p||p.types.includes('world_template'))){
      covered.add(d.source)
      const rows=parse(d)
      if(rows)worlds.register(kind,d.source+d.path,rows,ambiguousJSON.has(d))
      continue
    }
    if(!p){
      coverage.unassigned++
      if(!orphans.has(d.source))orphans.set(d.source,[])
      orphans.get(d.source).push(d.source+d.path)
      continue
    }
    trace?.owners.set(d,p)
    const f=d.path.slice(p.root.length),loc=d.source+d.path
    if(/\.(?:js|mjs|ts)$/i.test(f)){
      coverage.scripts++
      manifests.scriptFile(p,f,loc,d.size)
      continue
    }
    if(/^textures\/.+\.(png|tga|jpg|jpeg)$/i.test(f)){
      resources.image(f,d,loc);continue
    }
    const loot=/^loot_tables\/.+\.json$/i.test(f)
    if(d.unreadable){
      if(loot)define('掉落表',f,undefined,loc)
      if(p.types.includes('data'))reach.observe(null,f,loc,false)
      continue
    }
    if(d.text!==undefined&&/^texts\/[^/]+\.lang$/i.test(f)){resources.language(p,d,loc);continue}
    if(d.text===undefined||/\.lang$/i.test(f)){coverage.other++;continue}
    if(/\.material$/i.test(f)){
      if(!/^materials\/.+\.material$/i.test(f)||!p.types.includes('resources')){coverage.other++;continue}
      coverage.materials++
      const material=parse(d)
      if(material)resources.materials(material,loc,ambiguousJSON.has(d))
      continue
    }
    const j=parse(d)
    if(loot)define('掉落表',f,ambiguousJSON.has(d)?undefined:j,loc)
    if(!j){if(p.types.includes('data'))reach.observe(null,f,loc,false);continue}
    resources.register(j,f,loc,p)
    const usable=p.types.includes('data')&&!uncertain.has(p)&&!ambiguousJSON.has(d)
    if(p.types.includes('data'))reach.observe(j,f,loc,usable)
    const actor=j['minecraft:entity']?.description
    if(usable&&/^entities\/.+\.json$/i.test(f)&&actor?.is_spawnable===true&&typeof actor.identifier==='string')
      spawnable.set(actor.identifier+'_spawn_egg',actor.identifier)
    for(const [kind,r] of Object.entries(j)){
      if(!kind.startsWith('minecraft:recipe_')||!r)continue
      define('配方',r.description?.identifier,r,loc)
      const parsed=recipes.register(kind,r,loc,j.format_version)
      reach.recipe(kind,r,parsed,f,loc,usable)
    }
  }
  if(!packs.length&&!emptyPreview)add('error','EMPTY','没有识别到有效的模组清单',[],worlds.lists.length?
    '已收到世界清单，请继续添加要核对的行为包或资源包。':'请选择包含 manifest.json 的目录、mcpack、mcaddon 或 ZIP。')
  coverage.scriptEntries=manifests.checkEntries()
  recipes.report()
  if(packs.length)for(const source of sources){
    if(!covered.has(source))add('error','UNSCANNED','此输入没有可识别的清单',[source],'请确认文件夹或压缩包内包含 manifest.json。此输入未参与分析。')
  }
  for(const [source,paths] of orphans){
    if(!covered.has(source))continue
    add('warn','ORPHAN',paths.length+' 个文件未归属到有效的包',paths,
      '这些文件未参与检查。若它们属于另一个包，请确认对应目录有可读的 manifest.json。')
  }
  for(const [key,list] of defs){
    if(list.length<2)continue
    const [kind,...parts]=key.split('|')
    const known=list.filter(x=>x.value!==undefined)
    const first=canonical(known[0]?.value)
    const same=known.every(x=>canonical(x.value)===first)
    const incomplete=known.length!==list.length
    const showState=kind==='掉落表'||kind==='材质'
    const state=!same?'内容不同':incomplete?'无法完整比较':'内容相同'
    const title=kind+' 重复'+(showState?'，'+state:'')+' · '+parts.join('|')
    const topic=kind==='包 UUID'?'packs':kind==='配方'?'recipes':'assets'
    const level=kind==='包 UUID'?'error':same?'note':'warn'
    add(level,'DUP',title,list.map(x=>x.where),duplicateAdvice(kind,incomplete,same),topic)
  }
  for(const [egg,id] of spawnable){
    if(defs.get('实体|'+id)?.length!==1||defs.has('物品|'+egg)||defs.has('方块|'+egg))spawnable.delete(egg)
  }
  for(const [type,id,loc,topic] of refs){
    const key=type+'|'+id
    const block=type==='物品'&&!defs.has(key)&&defs.has('方块|'+id)
    trace?.recordUse(block?'方块|'+id:key,loc)
    if(defs.has(key)||block||vanilla(type,id,loc))continue
    if(type==='物品'&&spawnable.has(id)){
      const key='实体|'+spawnable.get(id)
      trace?.recordUse(key,loc)
      add('note','SPAWN_EGG','可能由实体注册的刷怪蛋 · '+id,[loc,defs.get(key)[0].where],
        '实体声明了 is_spawnable。请在副本核实物品 ID 和配方，暂不推断已能制作。',topic||'assets')
      continue
    }
    if(['模型','物品贴图键','地形贴图键','掉落表','动画','动画控制器','渲染控制器'].includes(type)){
      add('note','EXTERNAL','所选包中未发现'+type+' · '+id,[loc],'请先排除原版或外部依赖提供的资源，再检查名称与路径。','assets')
      continue
    }
    add('warn','REF','未找到'+type+' · '+id,[loc],'一起导入依赖包再检查。若仍缺失，请核对命名空间和拼写。',topic||'assets')
  }
  resources.report()
  if(trace)for(const [key,rows] of defs){
    if(key.startsWith('包 UUID|'))continue
    trace.definitions.set(key,rows.map(x=>x.where))
    if(trace.values&&rows.length===1&&rows[0].value!==undefined)trace.values.set(key,canonical(rows[0].value))
  }
  const reachability=reach.report(coverage.invalid||coverage.unassigned||coverage.readErrors||ambiguousJSONCount||uncertain.size||(!packs.length&&!emptyPreview),spawnable)
  return {version:'0.6.2',production:review(reachability),reachability,packs,worldLists:worlds.lists,files:docs.length,json:coverage.strict+coverage.relaxed,coverage,total,counts,issues,truncated:total>issues.length}
}
if(typeof module!=='undefined')module.exports={inspect}
