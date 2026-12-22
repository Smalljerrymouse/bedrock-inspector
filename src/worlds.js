'use strict'
const {idOf,isUuid,versionOf}=require('./packs')

function worldKind(path){
  return /(?:^|\/)world_(behavior|resource)_packs\.json$/i.exec(path)?.[1].toLowerCase()
}

// Compare each optional list independently with the selected files. No world data is read.
function worldIndex(packs,add,emptyPreview=false){
  const byID=new Map(),lists=[]
  for(const pack of packs){
    if(!byID.has(pack.uuid))byID.set(pack.uuid,[])
    byID.get(pack.uuid).push(pack)
  }
  function register(kind,source,rows,ambiguous){
    const entries=[],seen=new Map()
    const list={source,kind,entries}
    lists.push(list)
    if(ambiguous){list.invalid=true;return} // JSON_KEY already reports both coordinates.
    if(!Array.isArray(rows)){
      list.invalid=true
      add('error','WORLD_FORMAT','世界包清单应为数组',[source],'请核对文件结构，每个条目应含 pack_id 和 version。')
      return
    }
    for(const [i,row] of rows.entries()){
      const uuid=idOf(row?.pack_id)
      const version=Array.isArray(row?.version)?versionOf(row.version):''
      const at=source+' · ['+i+']'
      const entry={uuid,version,status:'invalid'}
      entries.push(entry)
      if(!isUuid(uuid)||!version){
        add('error','WORLD_FORMAT','世界清单条目格式不完整',[at],
          '核对 pack_id 的包头 UUID 和 version 的三段非负整数数组。')
        continue
      }
      if(seen.has(uuid))add('warn','WORLD_DUP','世界清单重复列出同一包 · '+uuid,
        [seen.get(uuid),at],'确认是否保留了同一包的多个条目。')
      else seen.set(uuid,at)
      if(!packs.length&&!emptyPreview){entry.status='unknown';continue}
      const matches=byID.get(uuid)||[]
      const expected=kind==='behavior'?'行为包':'资源包'
      if(!matches.length){
        entry.status='missing'
        add('warn','WORLD_MISSING','所选文件中未见世界清单引用的'+expected+' · '+uuid,[at],
          '一起添加对应的包再检查。本次未选入并不代表世界中没有安装。')
        continue
      }
      if(matches.length>1){
        entry.status='ambiguous' // The duplicate-header error already includes all paths.
        continue
      }
      const pack=matches[0]
      entry.name=pack.name
      entry.actual=pack.version
      const where=[at+' · '+uuid,pack.source+pack.root+'manifest.json']
      const compatible=kind==='resource'?pack.types.includes('resources'):
        pack.types.some(t=>t==='data'||t==='script')
      if(!compatible){
        entry.status='wrongType'
        add('warn','WORLD_TYPE',pack.name+' · 清单期望'+expected+'，所选包类型不符',where,
          '核对世界清单种类、pack_id 和目标包 modules 下的 type。')
      }else if(!pack.version)entry.status='unknown'
      else if(version!==pack.version){
        entry.status='mismatch'
        add('warn','WORLD_VERSION',pack.name+' · 世界清单 '+version+'，所选包 '+pack.version,
          where,'请核对是否选中了同一版本的世界清单和模组。此结果不能确认实际加载版本。')
      }else entry.status='matched'
    }
  }
  return {register,lists}
}
module.exports={worldKind,worldIndex}
