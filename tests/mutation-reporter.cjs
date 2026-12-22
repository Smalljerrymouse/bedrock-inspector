'use strict'
// Use typed test events: an exit code alone cannot distinguish a failed assertion from a crash.
module.exports=async function* report(source){
 for await(const {type,data} of source){
  if(type!=='test:pass'&&type!=='test:fail')continue
  if(data.skip||data.todo)continue
  const cause=data.details?.error?.cause
  yield JSON.stringify({name:data.name,result:type.slice(5),code:cause?.code||cause?.name})+'\n'
 }
}
