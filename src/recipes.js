'use strict'

const names={shaped:'有序合成',shapeless:'无序合成',furnace:'熔炉加工'}
const nonempty=x=>typeof x==='string'&&x.trim().length>0
const entries=x=>Array.isArray(x)?x:[x]
const plain=x=>typeof x==='string'?{item:x}:x

// Array order may be meaningful (especially for multiple results). Object order is not.
function canonical(x){
  return JSON.stringify(x,(_,v)=>v&&typeof v==='object'&&!Array.isArray(v)
    ?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v)
}
function since(version,minor,patch=0){
  const [a,b,c=0]=String(version).split('.').map(Number)
  return a>1||(a===1&&(b>minor||(b===minor&&c>=patch)))
}
function need(value,why){if(!value)throw new TypeError(why)}
function part(raw,legacy,output=false){
  const input=plain(raw)
  need(input&&typeof input==='object'&&!Array.isArray(input),'材料或产出格式无效')
  const {item,tag,count=1,data=0,...rest}=input
  need((nonempty(item)&&tag===undefined)||(!output&&nonempty(tag)&&item===undefined),'请提供明确的物品 ID 或材料标签')
  need(Number.isSafeInteger(count)&&count>0,'物品数量需要是正整数')
  return {token:canonical([item?'item':'tag',item||tag,legacy?data:0,rest]),count}
}

function unordered(list,legacy){
  need(Array.isArray(list)&&list.length,'缺少 ingredients 材料')
  const totals=new Map()
  for(const raw of list){
    const {token,count}=part(raw,legacy)
    const n=(totals.get(token)||0)+count
    need(Number.isSafeInteger(n),'材料总数超出可比较范围')
    totals.set(token,n)
  }
  return [Array.from(totals.keys()).sort().map(t=>[t,totals.get(t)])]
}

function shaped(r,legacy,version){
  const {pattern,key}=r
  need(Array.isArray(pattern)&&pattern.length&&pattern.length<=3&&pattern.every(
    s=>typeof s==='string'&&s.length>0&&s.length<=3),
    'pattern 需要 1–3 行，每行 1–3 格')
  const grid=pattern.map(row=>Array.from(row,c=>{
    if(c===' ')return null
    need(key&&Object.hasOwn(key,c),'布局中的符号 '+c+' 在 key 中没有材料')
    return part(key[c],legacy)
  }))
  // Count only after validating the keys. Never guess padding on a short row.
  if(pattern.some(s=>s.length!==pattern[0].length))return null
  while(grid.length&&!grid[0].some(Boolean))grid.shift()
  while(grid.length&&!grid.at(-1).some(Boolean))grid.pop()
  need(grid.length,'布局没有材料')
  while(grid.every(row=>!row[0]))for(const row of grid)row.shift()
  while(grid.every(row=>!row.at(-1)))for(const row of grid)row.pop()
  const forms=[grid]
  if(r.assume_symmetry===true&&since(version,20,80))forms.push(grid.map(row=>row.slice().reverse()))
  return forms
}

function inputLabel(type,form){
  function material({token,count}){
    const [kind,id,data]=JSON.parse(token)
    return (kind==='tag'?'#':'')+id+(Number.isInteger(data)&&data!==0?':'+data:'')+(count>1?' × '+count:'')
  }
  if(type==='shaped')return '共同摆法（逐行） '+form.map(row=>row.map(cell=>cell?material(cell):'空').join(' | ')).join(' / ')
  if(type==='furnace')return '共同原料 '+material(form)
  const result=form.slice(0,12).map(([token,count])=>material({token,count})).join(' + ')
  return '共同材料 '+result+(form.length>12?' …':'')
}

function recipeIndex(add,ref){
  const byInput=new Map()
  let id=0
  function register(key,r,loc,version){
    const type=key.slice('minecraft:recipe_'.length)
    const ing=Array.isArray(r.ingredients)?r.ingredients:[]
    const out=entries(r.result??r.output)
    const symbols=type==='shaped'&&Array.isArray(r.pattern)?new Set(r.pattern.filter(s=>typeof s==='string').join('')):null
    const keys=r.key&&typeof r.key==='object'?Object.entries(r.key)
      .filter(([k])=>!symbols||(k!==' '&&symbols.has(k))).map(([,v])=>v):[]
    for(const v of [...ing,...keys,r.input,...out,...entries(r.unlock)]){
      const item=plain(v)?.item
      if(typeof item==='string')ref(item.replace(/^([^:]+:[^:]+):-?\d+$/,'$1'),loc)
    }
    if(!Object.hasOwn(names,type))return
    let forms,result,stations,legacy
    try{
      need(version==null||typeof version==='string'||typeof version==='number','format_version 应为版本号')
      need(r.description?.identifier==null||nonempty(r.description.identifier),'配方 ID 应为非空字符串')
      need(r.priority==null||Number.isSafeInteger(r.priority),'priority 应为整数')
      legacy=type==='furnace'||!since(version,20)
      stations=r.tags===undefined?['工作台未声明']:r.tags
      need(Array.isArray(stations)&&stations.length&&stations.every(nonempty),'工作台 tags 无效')
      need(stations.length<=128,'工作台过多，未参与比较')
      forms=type==='shaped'?shaped(r,legacy,version):type==='shapeless'?
        unordered(r.ingredients,legacy):[part(r.input,legacy)]
      need(out.length&&(type==='furnace'?r.output:r.result),'缺少产出')
      result=canonical(out.map(v=>part(v,legacy,true)))
      if(!forms){
        add('note','RECIPE_LAYOUT','有序配方行宽不同，未推断摆法',[loc],
          '各行长度为 '+r.pattern.map(s=>s.length).join('、')+'。请在游戏内核实空格位置。本张未参与碰撞、路径和材料计算。')
        return
      }
    }catch(e){
      add('warn','RECIPE_FORMAT',names[type]+'未参与碰撞比较 · '+e.message,[loc],
        '按当前配方类型检查材料、布局与产出。')
      return
    }
    const to=out.map(v=>{
      const {item,count=1}=plain(v)
      return item+(count===1?'':' × '+count)
    }).join(' + ')
    const title=r.description?.identifier??'未命名配方'
    const where=loc+' · '+title+' → '+to+(r.priority!=null?' · 优先级 '+r.priority:'')
    const record={id:id++,result,where}
    for(const form of new Set(forms.map(canonical))){
      const key=type+'|'+form
      if(!byInput.has(key))byInput.set(key,new Map())
      const buckets=byInput.get(key)
      for(const station of new Set(stations)){
        if(!buckets.has(station))buckets.set(station,[])
        buckets.get(station).push(record)
      }
    }
    const slots=type==='shaped'?Array.from(r.pattern.join('')).filter(s=>s!==' ').map(s=>r.key[s]):null
    return {inputs:type==='shaped'?keys:type==='furnace'?[r.input]:ing,out,legacy,slots}
  }
  function report(){
    // The same group can overlap at several stations or in both mirror orientations.
    const groups=new Map()
    for(const [key,buckets] of byInput){
      for(const [station,rows] of buckets){
        if(rows.length<2||rows.every(r=>r.result===rows[0].result))continue
        const ids=rows.map(r=>r.id).join(',')
        if(!groups.has(ids)){
          const i=key.indexOf('|'),type=key.slice(0,i)
          groups.set(ids,{rows,stations:new Set(),type,input:inputLabel(type,JSON.parse(key.slice(i+1)))})
        }
        groups.get(ids).stations.add(station)
      }
    }
    for(const {rows,stations,type,input} of groups.values()){
      add('warn','RECIPE',names[type]+' · '+[...stations].join('、')+' 存在相同输入、不同产出',
        rows.map(r=>r.where),input+'。'+(type==='furnace'?'检查加工设备标签、输入物品和预期产出。可换用不同原料或设备。':
        '核对工作台和优先级。若需要同时保留两份配方，可更换材料或调整摆法。实际生效结果需在游戏内确认。'))
    }
  }
  return {register,report}
}
module.exports={recipeIndex,canonical,since}
