'use strict'
const isUuid=s=>/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(s)
const idOf=s=>typeof s==='string'?s.trim().toLowerCase():''
function versionOf(v){
  if(Array.isArray(v)&&v.length===3&&v.every(n=>Number.isSafeInteger(n)&&n>=0))return v.join('.')
  if(typeof v==='string'&&/^\d+\.\d+\.\d+(?:-[\w.-]+)?(?:\+[\w.-]+)?$/.test(v))return v
  return ''
}
function packIndex(add,define){
  const headers=new Map(),modules=new Map(),pending=[]
  // Resolve against the nearest owning manifest, never against the whole selection.
  const scripts=new Map(),entries=[]
  function scriptFile(pack,path,loc,size){
    if(!scripts.has(pack))scripts.set(pack,{exact:new Map(),folded:new Map()})
    const index=scripts.get(pack)
    index.exact.set(path,{loc,size})
    index.folded.set(path.toLowerCase(),loc)
  }
  function checkEntries(){
    for(const {pack,label,entry} of entries){
      const path=typeof entry==='string'?entry.replace(/\\/g,'/').replace(/^(?:\.\/)+/,''):''
      if(!path||/[:\x00-\x1f]/.test(path)||path.split('/').some(s=>!s||s==='..'||s==='.')){
        add('error','SCRIPT_ENTRY','脚本入口缺失或路径无效',[label],
          '在脚本模块的 entry 中填写包内相对路径，例如 scripts/main.js。')
        continue
      }
      const index=scripts.get(pack)
      const exact=index?.exact.get(path)
      if(exact){
        if(exact.size===0)add('warn','SCRIPT_EMPTY','脚本入口为零字节 · '+path,[label,exact.loc],
          '确认构建已写入预期的脚本，或核对是否有意保留空入口。')
        continue
      }
      const other=index?.folded.get(path.toLowerCase())
      if(other)add('warn','SCRIPT_CASE','脚本入口大小写不一致 · '+path,[label,other],
        '把 entry 的大小写改成与包内脚本文件完全一致。')
      else add('error','SCRIPT_ENTRY','包内未找到脚本入口 · '+path,[label],
        '核对 entry 的相对路径和打包结果，其他包中的同名脚本无法补齐这个入口。')
    }
    return entries.length
  }
  function register(m,source,root,where){
    const h=m.header,uuid=idOf(h?.uuid)
    if(!uuid||!Array.isArray(m.modules)||!m.modules.length){
      add('error','MANIFEST','清单缺少包 UUID 或模块',[where],'核对 header.uuid 和 modules。')
      return
    }
    const version=versionOf(h.version),types=m.modules.map(x=>x?.type).filter(s=>typeof s==='string')
    const pack={name:typeof h.name==='string'?h.name:'未命名',source,root,uuid,version,types,dependencies:[]}
    if(!version)add('warn','VERSION','包版本缺失或格式需要核对',[where],'检查 header.version，例如 [1, 0, 0]。')
    if(m.format_version!=null&&!isUuid(uuid))
      add('error','MANIFEST','包头 UUID 格式不正确',[where],'核对 header.uuid 的五段十六进制字符。')
    if(!types.some(t=>['data','resources','script'].includes(t)))
      add('note','TYPE','暂不分析此模块类型',[where],'请选择行为包或资源包。')
    define('包 UUID',uuid,version,where)
    if(!headers.has(uuid))headers.set(uuid,[])
    headers.get(uuid).push({version,where,name:pack.name})
    m.modules.forEach((mod,i)=>{
      const id=idOf(mod?.uuid),label=where+' · modules['+i+']'
      if(mod?.type==='script')entries.push({pack,label:label+'.entry',entry:mod.entry})
      // Legacy partial inventories may omit both the manifest format and module identity.
      if(m.format_version!=null&&!isUuid(id)){
        add('error','MODULE_UUID','模块 UUID 缺失或格式不正确',[label],'请为模块提供独立、有效的 UUID。')
      }
      if(!id)return
      if(!modules.has(id))modules.set(id,new Map())
      // Loading a second copy of a pack already reports a duplicate header.
      modules.get(id).set(uuid+'|'+i,label)
    })
    if(m.dependencies!=null&&!Array.isArray(m.dependencies))
      add('error','MANIFEST','dependencies 应为数组',[where],'为每个依赖提供独立的对象。')
    if(Array.isArray(m.dependencies))m.dependencies.forEach((d,i)=>{
      const label=where+' · dependencies['+i+']'
      const id=idOf(d?.uuid),name=typeof d?.module_name==='string'?d.module_name.trim():''
      if((!name&&!id)||(name&&id)){
        add('error','MANIFEST','无法区分包依赖与脚本模块',[label],'每项请仅填写 uuid 或 module_name 其中一个。')
        return
      }
      if(id&&m.format_version!=null&&!isUuid(id)){
        add('error','MANIFEST','依赖 UUID 格式不正确',[label],'填入目标包的 header.uuid 后再检查版本。')
        return
      }
      const want=versionOf(d.version)
      if(!want&&(m.format_version!=null||d.version!=null))
        add('warn','VERSION','无法核对依赖版本',[label],'请确认 version 为三段版本号。')
      if(name){
        pack.dependencies.push({module_name:name,version:want,status:'native'})
        return
      }
      const dep={uuid:id,version:want,status:'unknown'}
      pack.dependencies.push(dep)
      pending.push({owner:uuid,dep,label})
    })
    return pack
  }
  function resolve(){
    for(const [id,owners] of modules){
      const locs=[...owners.values()]
      for(const h of headers.get(id)||[])locs.push(h.where+' · header')
      if(locs.length>1)add('error','MODULE_UUID','模块 UUID 被重复使用 · '+id,locs,
        '先排除重复导入。作者请检查模块之间是否共用 UUID，或与包头 UUID 相同。')
    }
    for(const {owner,dep,label} of pending){
      const {uuid,version}=dep
      const matches=headers.get(uuid)||[]
      if(owner===uuid){
        dep.status='self'
        add('error','SELF_DEP','包依赖指向自己',[label],'检查是否误填了当前包的 UUID。')
      }else if(!matches.length){
        dep.status='missing'
        add('warn','REF','未找到依赖包 · '+uuid+(version?' · '+version:''),[label],
          '添加对应的依赖包再检查。若已选入，请核对目标包的 header.uuid。')
      }else if(matches.length>1){
        dep.status='ambiguous'
      }else{
        const actual=matches[0]
        dep.actual=actual.version
        dep.name=actual.name
        if(!version||!actual.version)continue
        dep.status=actual.version===version?'matched':'mismatch'
        if(dep.status==='mismatch')
          add('warn','DEP_VERSION',actual.name+' · 声明 '+version+'，实际 '+actual.version,
            [label+' · '+uuid,actual.where+' · header.version'],
            '确认这两个版本是否配套。先核对发布说明，再决定是否替换依赖包。')
      }
    }
  }
  return {register,resolve,scriptFile,checkEntries}
}
module.exports={packIndex,idOf,isUuid,versionOf}
