'use strict'
const {inspect}=require('./analyze')
const {isUuid}=require('./packs')
const caution='仅依据所选文件的静态引用。旧存档的背包、容器或已放置方块仍可能使用原 ID，操作前请备份并在副本验证。'
const maxRows=2000

function snapshot(input,{upgrade=false,emptyPreview=false}={}){
  const owners=new Map(),definitions=new Map(),locations=new Map(),content=upgrade?new Map():null
  const users=new Map(),ambiguous=new Set(),values=upgrade?new Map():null
  function recordUse(key,loc){
    if(!users.has(key))users.set(key,new Set())
    users.get(key).add(loc)
  }
  const report=inspect(input,{owners,definitions,content,emptyPreview,recordUse,ambiguous,values})
  for(const d of input.docs){
    const pack=owners.get(d)
    const loc=d.source+d.path
    locations.set(loc,d)
    if(!pack)continue
    const relative=d.path.slice(pack.root.length)
    if(/^textures\/.+\.(png|tga|jpe?g)$/i.test(relative)){
      const key='贴图|'+relative
      if(!definitions.has(key))definitions.set(key,[])
      definitions.get(key).push(loc)
    }
  }
  return {input,owners,definitions,locations,report,content,users,ambiguous,values}
}

// Labels can contain " · ". Match a complete indexed file before removing field suffixes.
function documentAt(state,label){
  let key=label
  while(!state.locations.has(key)){
    const i=key.lastIndexOf(' · ')
    if(i<0)return null
    key=key.slice(0,i)
  }
  return state.locations.get(key)
}
function locate(state,label){
  return state.owners.get(documentAt(state,label))
}
function bucket(){
  const counts={}
  const data={counts,unchanged:0,truncated:false}
  for(const name of ['added','gone','detached','lost','retained','introduced','modified','files','unchecked','routes']){
    data[name]=[]
    counts[name]=0
  }
  function put(name,row){
    counts[name]++
    if(data[name].length<maxRows)data[name].push(row)
    else data.truncated=true
  }
  return {data,put}
}
function issueKey(state,item,identities){
  if(!identities)return JSON.stringify([item.code,item.level,item.title,item.where])
  const paths=item.where.map(loc=>{
    const pack=locate(state,loc)
    if(pack)return [identities.get(pack),loc.slice(pack.source.length+pack.root.length)]
    return loc.replace(/^(?:.* › |\d+ · )(?=world_(?:resource|behavior)_packs\.json)/i,'')
  })
  return JSON.stringify([item.code,item.level,item.title,paths.sort((a,b)=>JSON.stringify(a).localeCompare(JSON.stringify(b)))])
}
function issueDelta(old,next,b,removed,identities){
  const remaining=new Map()
  for(const x of old.report.issues){
    const key=issueKey(old,x,identities)
    if(!remaining.has(key))remaining.set(key,[])
    remaining.get(key).push(x)
  }
  for(const x of next.report.issues){
    const before=remaining.get(issueKey(next,x,identities))
    if(before?.length){before.pop();b.data.unchanged++}
    else b.put('added',x)
  }
  for(const items of remaining.values())for(const x of items){
    const detached=x.where.length&&x.where.every(s=>removed.has(locate(old,s)))
    b.put(detached?'detached':'gone',x)
  }
}
function labelFor(state,loc){
  const p=locate(state,loc)
  return p?p.name+' · '+loc:loc
}
function userLabels(next,key){
  return [...(next.users.get(key)||[])].map(s=>labelFor(next,s))
}
function describeID(key){
  const i=key.indexOf('|')
  return {kind:key.slice(0,i),id:key.slice(i+1)}
}
function providers(old,next,b,removed,identities){
  for(const [key,paths] of old.definitions){
    const after=next.definitions.get(key)||[]
    const current=identities&&new Set(after.map(s=>identities.get(locate(next,s))))
    const lost=paths.filter(s=>{
      const owner=locate(old,s)
      return identities?!current.has(identities.get(owner)):removed.has(owner)
    })
    if(!lost.length)continue
    b.put(after.length?'retained':'lost',{...describeID(key),before:lost.map(s=>labelFor(old,s)),
      where:after.map(s=>labelFor(next,s)),users:userLabels(next,key)})
  }
  if(identities)for(const [key,paths] of next.definitions){
    if(!old.definitions.has(key))b.put('introduced',{...describeID(key),where:paths.map(s=>labelFor(next,s))})
  }
}
// A unique ID inside a paired pack can change even when the path and version stay put.
// Compare only unambiguous parsed definitions. Keep their contents out of the public report.
function definitionChanges(old,next,pairs,b){
  const matched=new Set(pairs.filter(p=>p.status==='matched').map(p=>p.uuid))
  for(const [key,value] of old.values){
    if(!next.values.has(key)||value===next.values.get(key))continue
    const a=old.definitions.get(key)[0],z=next.definitions.get(key)[0]
    const uuid=locate(old,a)?.uuid
    if(!matched.has(uuid)||locate(next,z)?.uuid!==uuid)continue
    if(!old.content.has(documentAt(old,a))||!next.content.has(documentAt(next,z)))continue
    b.put('modified',{...describeID(key),before:[labelFor(old,a)],where:[labelFor(next,z)],
      users:userLabels(next,key)})
  }
}
function limitations(report){
  const c=report.coverage
  return !!(report.reachability.incomplete||c.readErrors||c.invalid||c.unassigned||report.truncated||
    report.issues.some(x=>['JSON_KEY','MANIFEST','UNSCANNED','EMPTY','ANIMATION_LIMIT','WORLD_FORMAT','VERSION','TYPE'].includes(x.code)))
}
function routeDelta(left,right,b){
  const targets=r=>new Map(r.items.filter(x=>x.target).map(x=>[x.id,x.status]))
  const before=targets(left),after=targets(right)
  for(const id of new Set([...before.keys(),...after.keys()])){
    const from=before.get(id)||'none',to=after.get(id)||'none'
    if(from!==to)b.put('routes',{id,from,to})
  }
}
function result(kind,base,next,b,extra){
  routeDelta(base.report.reachability,next.report.reachability,b)
  return {version:base.report.version,kind,caution,before:base.report,after:next.report,
    incomplete:limitations(base.report)||limitations(next.report)||b.data.truncated,
    changes:b.data,...extra}
}
function preview(base,disabled=[]){
  const packs=base.report.packs
  const ids=[...new Set(disabled)].sort((a,b)=>a-b)
  if(ids.some(id=>!Number.isInteger(id)||id<1||id>packs.length))throw Error('请按原始包列表选择有效序号。')
  const removed=new Set(ids.map(n=>packs[n-1]))
  // Filter by the original manifest boundary. Never let the parent inherit disabled files.
  const docs=base.input.docs.filter(d=>!removed.has(base.owners.get(d)))
  const next=ids.length?snapshot({...base.input,docs},{emptyPreview:removed.size===packs.length}):base
  const b=bucket()
  issueDelta(base,next,b,removed)
  providers(base,next,b,removed)
  return result('preview',base,next,b,{disabled:ids})
}

function role(pack){
  const bp=pack.types.some(t=>t==='script'||t==='data'),rp=pack.types.includes('resources')
  return (bp?'BP':'')+(rp?'RP':'')
}
function pairPacks(old,next){
  const index=new Map()
  for(const [side,state] of [['before',old],['after',next]]){
    state.report.packs.forEach(({uuid},i)=>{
      if(!index.has(uuid))index.set(uuid,{uuid,before:[],after:[]})
      index.get(uuid)[side].push(i+1)
    })
  }
  for(const pair of index.values()){
    const {before,after,uuid}=pair
    const a=old.report.packs[before[0]-1],z=next.report.packs[after[0]-1]
    if(old.ambiguous.has(a)||next.ambiguous.has(z)||!isUuid(uuid)||before.length>1||after.length>1||!role(a||z)||(a&&z&&role(a)!==role(z))){
      pair.status='uncertain'
    }else pair.status=!a?'onlyAfter':!z?'onlyBefore':'matched'
  }
  return [...index.values()]
}
function direction(a,z){
  if(!a||!z)return 'unknown'
  if(a===z)return 'same'
  if(![a,z].every(s=>/^\d+\.\d+\.\d+$/.test(s)&&s.split('.').every(x=>Number.isSafeInteger(Number(x)))))return 'different'
  const old=a.split('.').map(Number),next=z.split('.').map(Number)
  for(let i=0;i<3;i++)if(old[i]!==next[i])return old[i]<next[i]?'upgrade':'downgrade'
  return 'different'
}
function dependencyDelta(a,z){
  const keys=p=>new Set(p.dependencies.map(d=>(d.uuid||d.module_name)+' @ '+(d.version||'?')))
  const before=keys(a),after=keys(z)
  return {added:[...after].filter(k=>!before.has(k)),removed:[...before].filter(k=>!after.has(k))}
}
function fileIndex(state){
  const files=new Map(state.report.packs.map(p=>[p,new Map()]))
  for(const [doc,p] of state.owners)files.get(p).set(doc.path.slice(p.root.length),doc)
  return files
}
function fileChange(old,next,a,z){
  if(a?.unreadable||z?.unreadable)return 'unchecked'
  if(!a)return 'added'
  if(!z)return 'removed'
  if(old.content?.has(a)&&next.content?.has(z))return old.content.get(a)===next.content.get(z)?'':'modified'
  if(a.text!=null&&z.text!=null&&/\.lang$/i.test(a.path))return a.text===z.text?'':'modified'
  if(a.digest&&z.digest)return a.digest===z.digest?'':'modified'
  if(a.size!=null&&z.size!=null&&a.size!==z.size)return 'modified'
  return 'unchecked'
}
function compare(old,next){
  if(!old.content)old=snapshot(old.input,{upgrade:true})
  if(!next.content)next=snapshot(next.input,{upgrade:true})
  if(!old.report.packs.length||!next.report.packs.length)throw Error('旧版和新版都需要至少一个可识别的包。')
  const pairs=pairPacks(old,next),identities=new Map(),removed=new Set(),b=bucket()
  const beforeFiles=fileIndex(old),afterFiles=fileIndex(next)
  for(const pair of pairs){
    const {status,uuid,before,after}=pair
    for(const i of before){
      const p=old.report.packs[i-1]
      identities.set(p,status==='onlyBefore'?'old-'+i:uuid)
      if(status==='onlyBefore')removed.add(p)
    }
    for(const i of after)identities.set(next.report.packs[i-1],status==='onlyAfter'?'new-'+i:uuid)
    if(status!=='matched')continue
    const a=old.report.packs[before[0]-1],z=next.report.packs[after[0]-1]
    pair.version=direction(a.version,z.version)
    pair.dependencies=dependencyDelta(a,z)
    pair.files=0
    pair.unchecked=0
    const oldDocs=beforeFiles.get(a),newDocs=afterFiles.get(z)
    for(const path of new Set([...oldDocs.keys(),...newDocs.keys()])){
      const change=fileChange(old,next,oldDocs.get(path),newDocs.get(path))
      if(!change)continue
      const group=change==='unchecked'?'unchecked':'files'
      pair[group]++
      b.put(group,{uuid,name:z.name,path,change})
    }
    pair.sameVersionChanged=pair.version==='same'&&pair.files>0
  }
  issueDelta(old,next,b,removed,identities)
  providers(old,next,b,removed,identities)
  definitionChanges(old,next,pairs,b)
  const r=result('upgrade',old,next,b,{pairs})
  if(pairs.some(p=>p.status==='uncertain')||b.data.counts.unchecked)r.incomplete=true
  return r
}
module.exports={snapshot,preview,compare}
