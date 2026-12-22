'use strict'

// Scan before JSON.parse collapses duplicate names. Positions refer to the original text.
// Only comments and trailing commas are stripped. JSON.parse still checks the grammar.
function parseDocument(text){
  const stack=[],duplicates=[],parts=[]
  let comma=-1,commaPart=-1,i=0,line=1,begin=0,start=0,relaxed=false,last=''
  function advance(){
    const c=text[i++]
    if(c==='\n'||(c==='\r'&&text[i]!=='\n')){line++;begin=i}
  }
  function omit(from){
    if(last===','&&start<=comma){
      parts.push(text.slice(start,comma),',')
      commaPart=parts.length-1
      start=comma+1
    }
    parts.push(text.slice(start,from),' ')
    start=i
    relaxed=true
  }
  if(text[0]==='\uFEFF'){i++;omit(0)}
  while(i<text.length){
    const c=text[i]
    if(' \r\n\t'.includes(c)){advance();continue}
    const from=i
    if(c==='/'&&text[i+1]==='/'){
      while(i<text.length&&text[i]!=='\n'&&text[i]!=='\r')advance()
      omit(from);continue
    }
    if(c==='/'&&text[i+1]==='*'){
      i+=2
      while(i<text.length&&!(text[i]==='*'&&text[i+1]==='/'))advance()
      if(i>=text.length)throw SyntaxError()
      i+=2;omit(from);continue
    }
    if(c==='"'){
      const pos=line+':'+(i-begin+1)
      i++
      while(i<text.length&&text[i]!=='"'){
        if(text[i]==='\\')i++
        i++
      }
      if(i>=text.length)throw SyntaxError()
      i++
      const keys=stack.at(-1)
      if(keys&&(last==='{'||last===',')){
        const name=JSON.parse(text.slice(from,i))
        if(keys.has(name))duplicates.push({name,first:keys.get(name),second:pos})
        else keys.set(name,pos)
      }
    }else{
      i++
      if(c==='{'||c==='['){
        if(stack.length>=128)throw RangeError()
        stack.push(c==='{'?new Map():null)
      }else if(c==='}'||c===']'){
        stack.pop()
        if(last===','){
          if(start<=comma){
            parts.push(text.slice(start,comma),' ')
            start=comma+1
          }else parts[commaPart]=' '
          relaxed=true
        }
      }else if(c===','){
        if(!last||'{[,:'.includes(last))throw SyntaxError()
        // Keep an offset only. Split the string only when removing comments or a trailing comma.
        comma=from
      }
    }
    last=c
  }
  const value=JSON.parse(relaxed?parts.join('')+text.slice(start):text)
  if(!value||typeof value!=='object')throw SyntaxError()
  return {value,relaxed,duplicates}
}
module.exports={parseDocument}
