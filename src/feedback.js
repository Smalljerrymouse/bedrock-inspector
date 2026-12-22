'use strict'
// Feedback never accepts a report object. Only fixed UI codes and a user-written note
// are eligible. The external link is constant and is never populated from a draft.
const feedbackCodes=new Set([
  'READ','JSON_KEY','JSON','EMPTY','UNSCANNED','ORPHAN','DUP','SPAWN_EGG','EXTERNAL','REF',
  'MANIFEST','ANIMATION_LIMIT','WORLD_FORMAT','VERSION','TYPE','RECIPE_LAYOUT','GROUP',
  'ANIMATION_ALIAS','SCRIPT_ENTRY','SCRIPT_EMPTY','SCRIPT_CASE','MODULE_UUID','SELF_DEP',
  'DEP_VERSION','RECIPE_FORMAT','RECIPE','LANG_DUP','UI_PATH','LANG_SLOTS','LANG_KEYS',
  'CASE','TEXTURE','EMPTY_IMAGE','WORLD_DUP','WORLD_MISSING','WORLD_TYPE','WORLD_VERSION'
])
const prompts={
  confusing:'哪一步或哪句话让你困惑？',falseAlarm:'预期是什么？你是怎样核实的？',
  missed:'怎样复现？你期待发现什么？',helpful:'它帮你解决了什么？',idea:'你想完成什么？'
}
function maskNote(note){
  const hidden='['+t('已遮盖')+']'
  return note
    .replace(/(?:https?:\/\/|file:\/+|[a-z]:[\\/]|\\\\|\/(?:home|users|storage|sdcard|private|var|mnt|data)\/)[^\r\n]*/gi,hidden)
    .replace(/\b[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}\b/gi,hidden)
    .replace(/[^\s@]+@[^\s@]+\.[^\s@]+/g,hidden)
    .replace(/\b(?:\d{1,3}\.){3}\d{1,3}\b/g,hidden)
    .replace(/(?:github_pat_|gh[pousr]_)[\w-]+/g,hidden)
    .replace(/\S+\.(?:mcaddon|mcpack|mcworld|zip|json|js|png)\b/gi,hidden)
}
function feedbackButtons(code){
  const nav=element('div','','responses')
  for(const [key,title,cls] of [['helpful','有帮助','helpful'],['falseAlarm','报告误报','reportProblem']]){
    const button=element('button',t(title),cls)
    button.onclick=()=>openFeedback(key,code)
    nav.append(button)
  }
  return nav
}
let feedbackContext=''
function refreshDraft(){
  const choice=$('feedbackType')
  $('noteLabel').textContent=t(prompts[choice.value])
  $('draft').value=[feedbackContext,choice.selectedOptions[0].textContent,
    maskNote($('feedbackNote').value.trim().slice(0,1500))].filter(Boolean).join('\n')
  $('copyState').textContent=''
}
function openFeedback(type,code){
  const mode=upgrading?'升级差异':payload?.kind==='preview'?'卸载预演':'检查'
  feedbackContext=['Bedrock Inspector '+$('version').textContent,t(mode),
    demoActive&&report?t('虚构示例'):'',feedbackCodes.has(code)?code:''].filter(Boolean).join(' · ')
  $('feedbackType').value=type
  $('feedbackNote').value=''
  refreshDraft()
  $('feedbackBox').showModal()
}
$('feedback').onclick=()=>openFeedback('confusing')
$('feedbackType').onchange=$('feedbackNote').oninput=refreshDraft
function discardFeedback(){
  feedbackContext=''
  $('draft').value=$('feedbackNote').value=$('copyState').textContent=''
}
$('closeFeedback').onclick=()=>{discardFeedback();$('feedbackBox').close()}
$('feedbackBox').oncancel=discardFeedback
$('copyDraft').onclick=async()=>{
  const value=$('draft').value
  try{
    await navigator.clipboard.writeText(value)
    if(value===$('draft').value)$('copyState').textContent=t('已复制，尚未发送。')
  }catch{
    if(!$('feedbackBox').open)return
    $('draft').focus()
    $('draft').select()
    $('copyState').textContent=t('已选中草稿，请按 Ctrl+C 或长按复制。')
  }
}
