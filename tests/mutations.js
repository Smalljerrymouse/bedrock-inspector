'use strict'
// Targeted behavioral regressions in a private scratch directory. Never touch src/ or dist/.
const fs=require('node:fs'),path=require('node:path'),{spawnSync}=require('node:child_process')
const root=path.resolve(__dirname,'..')
const mutations=[
 ['L1','analyze','ambiguousJSON.has(d)?undefined:j','true','collapse all loot definitions to existence flags'],
 ['L2','analyze','known.every(x=>canonical(x.value)===first)','false','warn on identical loot'],
 ['L3','analyze','known.every(x=>canonical(x.value)===first)','known.slice(0,2).every(x=>canonical(x.value)===first)','ignore third provider'],
 ['L4','analyze','ambiguousJSON.has(d)?undefined:j','j','trust last duplicate JSON key'],
 ['S1','packs','const index=scripts.get(pack)\n      const exact','const index=[...scripts.values()][0]\n      const exact','borrow script from another pack'],
 ['S2','packs','if(other)add','if(false)add','lose case-only match'],
 ['S3','packs','if(mod?.type===\'script\')entries.push','if(mod?.type===\'script\'&&mod.entry)entries.push','ignore missing entry field'],
 ['S5','packs','if(exact.size===0)','if(false)','ignore empty script entry'],
 ['A1','resources','if(type)refs.push([type,id,loc','if(false)refs.push([type,id,loc','skip client references'],
 ['A2','resources',"if(pack.types.includes('resources'))","if(true)",'let server animations satisfy client references'],
 ['A3','resources',"const kind=field==='animations'","const kind=true",'mistake controllers for animations'],
 ['A4','resources','aliases.has(name)||missing.has(name)','true','silence missing local aliases'],
 ['A6','resources','if(!use.aliases.has(alias))add','if(false)add','skip controller state checks'],
 ['A7','resources','if(!list||list.length!==1)continue','if(!list)continue','guess which controller is active'],
 ['A8','resources','for(const alias of typeof step===\'string\'?[step]:Object.keys(objectMap(step)))',"for(const alias of typeof step==='string'?[step]:[])",'skip conditional state aliases'],
 ['M1','resources','undefined:{parent,body}','undefined:{parent}','discard material changes'],
 ['M2','resources',"define('材质',name,","define('材质',parent,",'index by parent instead of child'],
 ['M3','resources','undefined:{parent,body}','undefined:{body}','ignore inheritance'],
 ['W1','worlds','if(version!==pack.version)','if(false)','ignore world version mismatch'],
 ['W2','worlds','if(!compatible)','if(false)','ignore world pack type'],
 ['W4','worlds','if(seen.has(uuid))','if(false)','allow repeated world selection'],
 ['W5','worlds','if(matches.length>1)','if(false)','choose the first ambiguous version'],
 ['W7','worlds','if(ambiguous){list.invalid=true;return}','if(false){list.invalid=true;return}','trust duplicate world keys'],
 ['W8','worlds','if(!packs.length&&!emptyPreview){entry.status','if(false){entry.status','claim missing packages with no inputs'],
 ['J2','syntax','if(keys.has(name))duplicates.push','if(false)duplicates.push','skip duplicate keys','history'],
 ['R6','recipes','result=canonical(out.map(v=>part(v,legacy,true)))','result=JSON.stringify(out)','compare raw result key order','history'],
 ['T6','resources',"add(different?'warn':'note','DUP'","add('warn','DUP'",'warn on byte-identical images','history'],
 ["P01","changes","!removed.has(base.owners.get(d))","true","ignore disabled pack selection","changes"],
 ["P02","changes","after.length?'retained':'lost'","'lost'","ignore a backup provider","changes"],
 ["P03","changes","detached?'detached':'gone'","'gone'","count removed owner errors as resolved","changes"],
 ["P04","changes","!removed.has(base.owners.get(d))","![...removed].some(p=>p.uuid===base.owners.get(d)?.uuid)","disable all UUID copies","changes"],
 ["P05","changes","emptyPreview:removed.size===packs.length","emptyPreview:false","hide world impact of disabling the last pack","changes"],
 ["P06","changes","!Number.isInteger(id)","false","accept fractional selectors","changes"],
 ["P07","changes","next.users.get(key)","null","drop remaining users","changes"],
 ["P08","changes","'贴图|'+relative","'贴图|'+d.source","hide missing texture paths","changes"],
 ["P09","changes","counts[name]++","if(counts[name]<maxRows)counts[name]++","stop counting when rows are capped","changes"],
 ["U01","changes","if(!old.definitions.has(key))b.put('introduced'","if(false)b.put('introduced'","miss new identifiers","changes"],
 ["U02","changes","old.content.get(a)===next.content.get(z)","a.text===z.text","compare JSON text instead of values","changes"],
 ["U03","changes","pair.version==='same'&&pair.files>0","false","skip unchanged-version edits","changes"],
 ["U04","changes","old[i]<next[i]","String(old[i])<String(next[i])","sort numeric versions lexically","changes"],
 ["U05","changes","||after.length>1","","guess matches for duplicate headers","changes"],
 ["U06","changes","next.definitions.get(key)||[]","[]","miss an ID transferred between packages","changes"],
 ["U07","changes","return 'unchecked'\n}\nfunction compare","return ''\n}\nfunction compare","pretend unreadable JSON is equal","changes"],
 ["U08","read","(!compareImages&&group.length<2)","(group.length<2)","skip same-size cross-archive texture comparisons","changes"],
 ["U09","changes","removed:[...before].filter(k=>!after.has(k))","removed:[]","lose removed dependencies","changes"],
 ["U10","read","(compareImages&&textFile)||","","count unreadable files as removed","changes"],
 ["U11","changes","old.ambiguous.has(a)||next.ambiguous.has(z)||","","trust repeated manifest keys","changes"],
 ["U12","changes",".map(d=>(d.uuid||d.module_name)",".map(d=>(d.uuid||'?')","discard script module names","changes"],
 ["U13","changes",",'WORLD_FORMAT','VERSION'",",'VERSION'","ignore broken world lists","changes"],
 ["U14","changes","value===next.values.get(key)","true","miss an edit under a stable ID","changes"],
 ["U15","changes","!next.content.has(documentAt(next,z))","false","trust ambiguous definitions","changes"],
 ["U16","changes","p.status==='matched'","true","compare IDs across conflicting pack roles","changes"],
 ["F01","routes","const left=rules.map(r=>r.inputs.length)","const left=rules.map(r=>Math.min(1,r.inputs.length))","treat any one material as sufficient","reach"],
 ["F02","routes","at<queue.length","at<1&&at<queue.length","stop propagation after one item","reach"],
 ["F03","reach","if(manual.has(id))","if(false)","ignore manual starts","reach"],
 ["F04","routes","if(group.length<2)","if(group.length<3)","miss a self dependency","reach"],
 ["F05","recipes","inputs:type==='shaped'?keys:","inputs:type==='shaped'?Object.values(r.key):","include unused shaped symbols","reach"],
 ["F06","reach","common&&commonIDs.has(id)","common&&id.startsWith('minecraft:')","trust every vanilla ID","reach"],
 ["F07","reach","common&&commonIDs.has(id)","commonIDs.has(id)","ignore manual-only mode","reach"],
 ["F08","analyze","const usable=p.types.includes('data')","const usable=true","accept resource-pack recipes","reach"],
 ["F09","sources","(name,loc)=>enqueue(name,{at:loc,parent:source})","()=>{}","ignore nested tables","reach"],
 ["F10","sources","if(!t||seen.has(path))continue","if(true)continue","drop orphan table evidence","reach"],
 ["F11","sources","inputs:wants.map","inputs:wants.slice(0,1).map","ignore the second trade input","reach"],
 ["F12","sources","if(!positive(t?.max_uses))","if(false)","allow zero-stock trades","reach"],
 ["F13","sources","list(block.permutations)","[]","ignore loot in block permutations","reach"],
 ["F14","sources","if(!usable||tables.has(path))","if(!usable)","pick the last of two competing tables","reach"],
 ["F15","changes","if(from!==to)b.put","if(false)b.put","skip preview path changes","reach"],
 ["F16","changes","if(from!==to)b.put","if(from!==to&&to!=='none')b.put","hide removed targets","reach"],
 ["F17","reach","id.replace(/^([^:]+:[^:]+):-?\\d+$/,'$1')","id.replace(/:-?\\d+$/,'')","strip numeric names as data values","reach"],
 ["F18","reach","if(typeof x==='string')return identifier.test(x)?x:null","if(typeof x==='string')return identifier.test(x)?x.replace(/^([^:]+:[^:]+):-?\\d+$/,'$1'):null","merge data variants","reach"],
 ["F19","presentation","const hints=clues.get(current)||[]","const hints=[]","omit unresolved source paths","reach"],
 ["F20","reach","if(count>1)return","if(false)return","accept duplicate definitions","reach"],
 ["F21","reach","if(id.startsWith('#'))usedTags.add(id)","if(false)usedTags.add(id)","omit explicit item tag members","reach"],
 ["F22","reach","||!since(j.format_version,20,50)","","ignore tag format version","reach"],
 ["F23","reach","recipeCounts.get(r.recipe)>1","false","trust ambiguous recipe IDs","reach"],
 ["F24","routes","if(r.outputs.every(id=>['missing','duplicate'].includes(byID.get(id).reason)))return","","trust invalid recipe outputs","reach"],
 ["F25","reach","truncated=true;return","return","hide a graph cutoff","reach"],
 ["F26","routes","for(const w of back[v])","for(const w of [])","ignore a graph component","reach"],
 ["F27","reach","rules.push({...entry","if(rules.some(r=>r.outputs.some(id=>outputs.includes(id))))return\n    rules.push({...entry","ignore the additional seed","reach"],
 ["F28","analyze","if(earlier){uncertain.add(earlier);uncertain.add(p)}","if(earlier){uncertain.add(p)}","select the first duplicate UUID","reach"],
 ["C01","reach","parsed.slots||parsed.inputs","parsed.inputs","count shaped keys only once","production"],
 ["C02","reach","(sums.get(id)||0)+amount","amount","discard repeated counts","production"],
 ["C03","plan","BigInt(n)+BigInt(amount)-1n","BigInt(n)","round batches down","production"],
 ["C04","plan","n-=take(left,id,n)","n-=0","discard surplus between branches","production"],
 ["C05","plan","const fromStock=take(initial,id,n)","const fromStock=0","ignore limited inventory","production"],
 ["C06","plan","const reused=Math.min(q,outputs.get(part)||0)","const reused=0","multiply reusable tools by batch count","production"],
 ["C07","plan","rawUnits>budget","rawUnits>=budget","flag an exact budget as exceeded","production"],
 ["C08","plan","missing.length?'blocked'","missing.length?'ready'","present unknown input as a complete plan","production"],
 ["C09","plan","if(!Number.isSafeInteger(n)||n<0)throw limit","if(n<0)throw limit","allow unsafe arithmetic","production"],
 ["C10","plan","stations:row.stations||[]","stations:[]","strip station evidence","production"],
 ["C11","reach","x.quantity===undefined?1:x.quantity","1","ignore trade quantities","production"],
 ["C12","plan","if(!via.batch){gap(id,n,via.type);continue}","if(!via.batch)continue","treat random trades or loot as free","production"],
 ["C13","plan","tag?.type==='tag'?tag.inputs[0]:id","id","charge an unresolved tag instead of the chosen member","production"],
 ["C14","plan","changes.set(x.id,-x.count)","changes.set(x.id,x.count)","invert the cost delta for removed inputs","production"],
 ["C15","plan","needs.set(part,safe(q+(q-reused)*(batches-1)","needs.set(part,safe(q+q*(batches-1)","miss partial returns","production"],
 ["C16","plan","item.reason==='manual'){add(materials,id,n)","item.reason==='manual'){add(materials,id.split(':').slice(0,2).join(':'),n)","charge a generic variant","production"],
 ["C17","production","if(finish<=start)return","if(finish<start)return","flag reversible packing","production"],
 ["C18","production","const scale=need/gcd(need,produced)","const scale=1n","skip matching adjacent batches","production"],
 ["C19","production","['shaped','shapeless'].includes(r.type)","['shaped','shapeless','furnace'].includes(r.type)","treat fuel processing as costless","production"],
 ["C20","production","seed:inputs,gain","seed:[],gain","lose initial stock for a gain","production"],
 ["C21","production","const common=p*q/gcd(p,q)","const common=p","compare unequal output","production"],
 ["C22","production","if(signs.size!==1)return","if(signs.size>1)return","flag equivalent costs","production"],
 ["C23","plan","if(request.stock.length){","if(false){","disregard inventory when establishing a route","production"],
 ["C24","plan","if(item.via!==undefined&&items.get(item.id).via===undefined)","if(!item.id.startsWith(\"#\")&&item.via!==undefined&&items.get(item.id).via===undefined)","drop stocked tag evidence","production"],
 ["C25","plan","gap(id,n,'self')","gap(id,n,'missing')","confuse self input with a missing definition","production"],
 ["C26","plan","const reused=Math.min(q,inputs.get(part)||0)","const reused=0","multiply explicit returns a second time","production"],
 ["C27","production","if(finish<=start)return","if(finish<=start+1n)return","miss one-unit gains","production"],
 ["C28","plan","first.concat(rest)","rest.concat(first)","charge a raw input before producing a coproduct","production"],
 ["C29","plan","for(const x of members.get(id)||[])","for(const x of [])","ignore a stocked substitute for a tag","production"],
 ["C30","production","truncated:truncated||overflow>0","truncated","silently skip a witness beyond integer range","production"],
 ["M01","plan","n-=take(left,id,n)","n-=0","discard excess between goals","multi"],
 ["M02","plan","eligibleTarget(item)?take(fresh,id,n):0","0","ignore delivered coproducts","multi"],
 ["M03","plan","const fromStock=take(initial,id,n)","const fromStock=0","ignore the finite shared store","multi"],
 ["M04","plan","part.count-(job.refunds.get(part.id)||0)","part.count","count old tools as fresh output","multi"],
 ["M05","plan","!pins.has(id)||pins.get(id)===row","true","ignore origin of pinned output","multi"],
 ["M06","optimize","for(let i=1;i<targets.length;i++)","for(let i=1;i<0;i++)","never reorder targets","multi"],
 ["M07","optimize","shortlist.slice(1)","shortlist.slice(0)","repeat the winner as a fallback","multi"],
 ["M08","plan","if(other)branch(id,selected,other)","if(root&&other)branch(id,selected,other)","skip intermediate substitutions","multi"],
 ["M09","optimize","mode==='batches'?","false?","ignore batch priority","multi"],
 ["M10","plan","branch(id,member,members.get(id)||[])","void member","never branch at a tag","multi"],
 ["M11","optimize","if(row===selected)continue","if(row!==selected)continue","suppress all alternate routes","multi"],
 ["M12","plan","const run=r=>calculate(r,request)","const run=r=>calculate(report.after||r,request)","reuse the new catalog for both sides","multi"],
 ["M13","plan","rows.length>16","rows.length>17","accept an oversized plan","multi"],
 ["M14","optimize","maxPlans=96","maxPlans=180","exceed the exploration limit","multi"],
 ["M15","optimize","overrides.has(id)||branched.has(id)","overrides.size>0||branched.has(id)","only allow one substitution","multi"],
 ["M16","plan","const rawUnits=missing.length?null:","const rawUnits=false?null:","quote a total despite one broken goal","multi"],
 ["M17","optimize","x[second]-y[second]","0","discard objective tie break","multi"],
 ["M18","plan","if(take(left,id,shared)!==shared)throw limit","if(false)throw limit","reuse output already delivered","multi"],
 ["M19","plan","if(eligible(id,job.row))returnCredit(job.demand,n)","if(false)returnCredit(job.demand,n)","forget the origin of a returned new tool","multi"],
 ["M20","optimize","ready:0,conditional:1","ready:1,conditional:0","favor conditional paths","multi"],
 ["M21","plan","take(fresh,id,spent)","take(fresh,id,0)","ignore depletion of new items","multi"],
 ["M22","plan","const merge=prev&&","const merge=false&&","miss compatible repeated operations","multi"],
 ["M23","plan","lastOutput.get(x.id)>prev.index","false","move a batch ahead of required inputs","multi"],
 ["M24","plan","branch(id,null,recipes.get(id)||[])","void id","never craft a common input","multi"],
 ["M25","optimize","used:x.used.slice(0,12)","used:[]","hide the inventory needed for a fallback","multi"],
 ["M26","optimize","if(combined.size)enqueue(targets,combined)","void combined","exhaust search on isolated substitutions","multi"],
 ["V01","read","maxFiles=50000","maxFiles=51000","lose aggregate input limit","field"],
 ["V02","read","test(path)?16:4","test(path)?4:4","skip supported large animation tables","field"],
 ["V03","resources","new Set(['flowing_water'])","new Set()","flag a known bare vanilla water placement","field"],
 ["V04","resources","const client=wearable||","const client=false||","skip wearable resource references","field"],
 ["V05","resources","if(Array.isArray(client?.render_controllers)){","if(false){","skip conditional render controllers","field"],
 ["V06","resources","length:10},(_,n)","length:11},(_,n)","whitelist an unverified destruction stage","field"],
 ["V07","analyze","if(level==='note')return","if(level!=='warn')return","hide late errors","field"],
 ["V08","recipes","add('note','RECIPE_LAYOUT'","add('warn','RECIPE_LAYOUT'","treat uncertain layout as a known defect","field"],
 ["V09","analyze","index=slots.note.pop()","index=undefined","discard a late warning behind notes","field"],
 ["V10","resources","if(file.size===0)add","if(false)add","ignore a broken texture overriding vanilla","field"],
 ["V11","analyze","actor?.is_spawnable===true","actor?.is_spawnable===false","guess that disabled entities generate eggs","field"],
 ["V12","syntax","return {value,relaxed,duplicates}","return {value,relaxed:false,duplicates}","hide a relaxed parse with comments","field"],
 ["V13","recipes","'warn','RECIPE_FORMAT'","'note','RECIPE_FORMAT'","downgrade an actual layout error","field"]
]
function changeOnce(text,from,to){
 if(from===to||!from||text.split(from).length!==2)throw Error('Stale or ambiguous mutation anchor: '+from)
 return text.replace(from,()=>to)
}
function events(p){
 if(!p.stdout?.trim())return []
 try{return p.stdout.trim().split(/\r?\n/).map(s=>JSON.parse(s))}catch{return []}
}
function killed(p,id){
 if(p.status!==1||p.error||p.signal)return false
 const rows=events(p)
 return rows.length===1&&rows[0].name.startsWith(id+' ')&&rows[0].result==='fail'&&rows[0].code==='ERR_ASSERTION'
}
function run(){
 const generated=path.join(__dirname,'generated')
 fs.mkdirSync(generated,{recursive:true})
 if(fs.realpathSync(generated)!==path.join(fs.realpathSync(__dirname),'generated'))throw Error('Unexpected test output path')
 const scratch=fs.mkdtempSync(path.join(generated,'mutate-'))
 const dirs=['src','tests'].map(d=>path.join(scratch,d)),created=[]
 const runTests=(file,id)=>spawnSync(process.execPath,[
  '--test','--test-reporter='+require('node:url').pathToFileURL(path.join(__dirname,'mutation-reporter.cjs')).href,
  ...(id?['--test-name-pattern=^'+id+' ']:[]),'tests/'+file+'.test.js'
 ],{cwd:scratch,encoding:'utf8',timeout:15000})
 const copy=relative=>{
  const dest=path.join(scratch,relative)
  fs.copyFileSync(path.join(root,relative),dest,fs.constants.COPYFILE_EXCL)
  created.push(dest)
 }
 let detected=0
 try{
  for(const dir of dirs)fs.mkdirSync(dir)
  for(const name of fs.readdirSync(path.join(root,'src')))if(name.endsWith('.js'))copy('src/'+name)
  copy('tests/workshop.js')
  for(const suite of ['counterexamples','history','changes','reach','production','multi','field']){
   copy('tests/'+suite+'.test.js')
   const baseline=runTests(suite)
   const results=events(baseline)
   if(baseline.status!==0||results.some(r=>r.result!=='pass')||!results.length)
    throw Error('Bad baseline: '+baseline.stdout+' '+baseline.stderr)
   for(const [id,,,,,file='counterexamples'] of mutations){
    if(file===suite&&results.filter(r=>r.name.startsWith(id+' ')).length!==1)throw Error('Missing or duplicate test '+id)
   }
   console.log('Baseline '+suite+' '+results.length+' passed')
  }
  for(const [id,mod,from,to,label,file='counterexamples'] of mutations){
   const dest=path.join(scratch,'src',mod+'.js')
   const original=fs.readFileSync(dest,'utf8')
   const changed=changeOnce(original.replace(/\r\n/g,'\n'),from,to)
   try{
    fs.writeFileSync(dest,changed)
    const p=runTests(file,id)
    if(killed(p,id)){
     detected++;console.log('CAUGHT '+id+' '+label)
    }else{
     console.error(p.status===0?'SURVIVED':'INVALID',id,label,p.error||p.stderr||p.stdout)
    }
   }finally{fs.writeFileSync(dest,original)}
  }
  console.log('Targeted mutations: '+detected+'/'+mutations.length+' caught')
  if(detected!==mutations.length)process.exitCode=1
 }finally{
  // Only unlink the files we created. A foreign file prevents directory removal.
  for(const file of created)fs.unlinkSync(file)
  for(const dir of dirs)if(fs.existsSync(dir))fs.rmdirSync(dir)
  fs.rmdirSync(scratch)
 }
}
module.exports={killed,changeOnce}
if(require.main===module)run()
