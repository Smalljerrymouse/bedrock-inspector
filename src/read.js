'use strict'
// No extraction, no pack code execution. Browser and Node share the same limits.
const decoder = new TextDecoder('utf-8',{fatal:true})
const jsonDecoder=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}) // Report BOMs in the syntax scanner.
const MiB=1048576,maxFiles=50000
const archiveRE=/\.(zip|mcpack|mcaddon)$/i
const crcTable=Array.from({length:256},(_,n)=>{
  for(let i=0;i<8;i++) n=(n>>>1)^((n&1)?0xedb88320:0)
  return n
})
function checksum(bytes){
  let n=-1
  for(const b of bytes)n=(n>>>8)^crcTable[(n^b)&255]
  return (n^-1)>>>0
}
function check(ok,msg='压缩包目录损坏或格式不支持'){
  if(!ok)throw Error(msg)
}
function safePath(s){
  const path=s.replaceAll('\\','/')
  check(path.length<=512&&!/[:\x00-\x1f\u202a-\u202e\u2066-\u2069]/.test(path)&&
    !path.split('/').some(x=>!x||x==='.'||x==='..'),'文件路径异常')
  return path
}
function directory(a){
  const v=new DataView(a.buffer,a.byteOffset,a.byteLength)
  const u=i=>v.getUint32(i,true),s=i=>v.getUint16(i,true)
  let end=a.length-22
  while(end>=Math.max(0,a.length-65557)&&(u(end)!==0x06054b50||end+22+s(end+20)!==a.length))end--
  check(end>=Math.max(0,a.length-65557))
  check(!s(end+4)&&!s(end+6)&&s(end+8)===s(end+10)&&s(end+10)<65535,'不支持分卷或 ZIP64')
  let at=u(end+16)
  check(at+u(end+12)===end)
  const files=[],seen=new Set()
  for(let i=0;i<s(end+10);i++){
    check(u(at)===0x02014b50)
    const off=u(at+42),method=s(at+10),size=u(at+24),len=u(at+20),crc=u(at+16)
    check(!(s(at+8)&1)&&[0,8].includes(method),'暂不支持加密包或特殊压缩方式')
    const name=decoder.decode(a.subarray(at+46,at+46+s(at+28)))
    at+=46+s(at+28)+s(at+30)+s(at+32)
    check(at<=end&&u(off)===0x04034b50&&s(off+8)===method)
    if(name.endsWith('/'))continue
    const path=safePath(name)
    check(!seen.has(path),'包内有完全同名的文件')
    seen.add(path)
    const start=off+30+s(off+26)+s(off+28)
    check(start+len<=u(end+16)&&decoder.decode(a.subarray(off+30,off+30+s(off+26)))===name)
    files.push({path,size,async read(){
      const raw=a.subarray(start,start+len)
      let result=raw
      if(method===8){
        const stream=new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw'))
        result=new Uint8Array(size)
        let pos=0
        const reader=stream.getReader()
        try{
          for(;;){
            const {value,done}=await reader.read()
            if(done)break
            check(pos+value.length<=size,'展开长度异常')
            result.set(value,pos);pos+=value.length
          }
          check(pos===size)
        }finally{await reader.cancel().catch(()=>{})}
      }
      check(result.length===size&&checksum(result)===crc,'文件校验失败')
      return result
    }})
  }
  check(at===end)
  return files
}
async function collect(inputs,{compareImages=false}={}){
  const docs=[],warnings=[],pictures=new Map()
  let count=0,archived=0,budget=192*MiB
  async function visit(files,source,depth){
    for(const file of files){
      check(++count<=maxFiles,'输入超过 '+maxFiles+' 个文件，请按模组和依赖分批检查')
      if(depth)check(++archived<=30000,'压缩包内文件合计超过 30000 个，请分批检查')
      const path=safePath(file.path)
      if(path.startsWith('__MACOSX/'))continue
      const zip=archiveRE.test(path)
      function failed(message){
        warnings.push(source+path+' '+message)
        // Keep the boundary even if this nested manifest cannot be read.
        if((compareImages&&textFile)||/(^|\/)(manifest\.json|loot_tables\/.+\.json)$/i.test(path))docs.push({source,path,unreadable:true})
      }
      const textFile=/\.jsonc?$/i.test(path)||/(^|\/)(?:texts\/[^/]+\.lang|materials\/.+\.material)$/i.test(path)
      if(!zip&&!textFile){
        const doc={source,path,size:file.size}
        docs.push(doc)
        // Paths can be prefixed by different pack roots. Group only potential collisions.
        const picture=path.match(/(?:^|\/)(textures\/.+\.(?:png|tga|jpe?g))$/i)?.[1]
        if(picture&&file.size>0){
          if(!pictures.has(picture))pictures.set(picture,[])
          pictures.get(picture).push({doc,file})
        }
        continue
      }
      if(zip&&depth>=3){warnings.push(source+path+' 嵌套过深');continue}
      const cap=zip?96:/(^|\/)animations\/.+\.jsonc?$/i.test(path)?16:4
      if(file.size>cap*MiB){failed('文件超过 '+cap+' MiB 上限');continue}
      budget-=file.size
      check(budget>=0,'读取内容超过 192 MiB，请分批检查')
      let bytes
      try{
        bytes=await file.read()
        check(bytes.length===file.size)
        if(!zip)docs.push({source,path,text:(/\.lang$/i.test(path)?decoder:jsonDecoder).decode(bytes)})
      }catch(e){failed('读取失败，请检查 UTF-8 编码和压缩包完整性');continue}
      if(zip){
        let inner
        try{inner=directory(bytes)}catch(e){warnings.push(source+path+' 无法读取 ZIP，请检查编码、加密或损坏情况');continue}
        if(!inner.length)warnings.push(source+path+' 空压缩包')
        await visit(inner,source+path+' › ',depth+1)
      }
    }
  }
  for(let i=0;i<inputs.length;i++)await visit(inputs[i],(i+1)+' · ',0)
  // Upgrades may compare a single texture with another archive. Don't decode bitmap pixels.
  let comparisonBudget=Math.min(budget,48*MiB)
  for(const group of pictures.values()){
    if((!compareImages&&group.length<2)||!globalThis.crypto?.subtle)continue
    if(group.some(x=>x.doc.size>16*MiB)||group.reduce((s,x)=>s+x.doc.size,0)>comparisonBudget)continue
    if(!compareImages&&group.some(x=>x.doc.size!==group[0].doc.size))continue
    for(const {doc,file} of group){
      comparisonBudget-=doc.size
      try{
        const bytes=await file.read()
        check(bytes.length===doc.size)
        const hash=await globalThis.crypto.subtle.digest('SHA-256',bytes)
        doc.digest=Array.from(new Uint8Array(hash),b=>b.toString(16).padStart(2,'0')).join('')
      }catch{warnings.push(doc.source+doc.path+' 贴图读取失败，无法比较内容')}
    }
  }
  return {docs,warnings}
}
if(typeof module!=='undefined')module.exports={collect,archiveRE,maxFiles}
