const storageKey='word-rush-progress-v1'
// 这三个旧词不在本轮清单中，继续保留存档和 XP，不加入复习队列。
const retiredKeys=['diligent','satisfied','surprised']
const retiredBook=Object.create(null)
let historyBook=Object.create(null), saved=true
const dayNumber=(date=new Date())=>Math.floor(Date.UTC(date.getFullYear(),date.getMonth(),date.getDate())/86400000)
const intervals=[1,3,7,15,30]
const dueToday=(r,today=dayNumber())=>!!r&&(r.miss||r.due<=today)
const mastered=r=>r?.box>=3&&!r.miss
try{
  const data=JSON.parse(localStorage.getItem(storageKey))
  if(data && typeof data==='object' && !Array.isArray(data)){
    for(const en of [...wordIndex.keys(),...retiredKeys]){
      const r=data[en]
      if(r && Number.isSafeInteger(r.total) && r.total>0 && Number.isSafeInteger(r.right) && r.right>=0 && r.right<=r.total){
        if(!wordIndex.has(en)){retiredBook[en]=r;continue}
        historyBook[en]={total:r.total,right:r.right,miss:!!r.miss,
          box:Number.isInteger(r.box)&&r.box>0&&r.box<=intervals.length?r.box:0,
          due:Number.isInteger(r.due)&&r.due<=dayNumber()+30?r.due:0,
          last:Number.isInteger(r.last)?r.last:0}
      }
    }
  }
}catch{saved=false}
function saveBook(){
  try{localStorage.setItem(storageKey,JSON.stringify({...retiredBook,...historyBook}));saved=true}
  catch{saved=false}
}
function learn(w,ok){
  const r=historyBook[w.en]??={total:0,right:0,box:0,due:0}
  const today=dayNumber()
  r.total++
  r.last=today
  if(ok){
    r.right++
    // 只在首次或到期后晋级。同一天连续答对同一词不会跳过间隔。
    if(dueToday(r,today)){
      r.box=Math.min(intervals.length,r.box+1)
      r.due=today+intervals[r.box-1]
    }
  }else{r.box=0;r.due=today}
  r.miss=!ok
}
function recordMatch(){
  const mistakes=new Set()
  players.forEach((p,i)=>{
    if(i && config.play!=='双人对战')return
    for(const [word,ok] of p.log) learn(word,ok)
    for(const [w,corrected] of p.misses) if(!corrected) mistakes.add(w)
  })
  for(const w of mistakes) Object.assign(historyBook[w.en],{miss:true,box:0,due:dayNumber()})
  saveBook()
}
function wrongList(p){
  if(!p.misses.size) return '<p>本局没有错词</p>'
  return `<div class="wrongList">${[...p.misses].map(([w,ok])=>
    `<div><b>${w.en}</b>　${w.zh}<span class="${ok?'fixed':''}">${ok?(p.corrected.has(w)?'回炉改对':'后来答对了'):'还需练习'}</span></div>`).join('')}</div>`
}

// 生词与到期词交错出题，错过的优先。其余词保留在牌堆里，局内仍可正常回炉。
function dailyWords(source,limit=10){
  const today=dayNumber()
  const shuffledList=shuffled(source)
  const due=shuffledList.filter(w=>dueToday(historyBook[w.en],today)).sort((a,b)=>{
    const x=historyBook[a.en],y=historyBook[b.en]
    return Number(y.miss)-Number(x.miss)||x.due-y.due||x.box-y.box
  })
  const fresh=shuffledList.filter(w=>!historyBook[w.en])
  const result=[]
  while((due.length||fresh.length)&&result.length<limit){
    result.push((!due.length||(fresh.length&&result.length%3===2)?fresh:due).shift())
  }
  return result
}
function learningDeck(p){
  const deck=shuffled(pool)
  if(config.priority!=='复习优先'||campaign()||solo()&&p===players[1])return deck
  const urgent=dailyWords(pool,9)
  return deck.filter(w=>!urgent.includes(w)).concat(urgent.reverse())
}
function learningSummary(){
  const learned=Object.values(historyBook),today=dayNumber()
  return {total:learned.length,wrong:learned.filter(r=>r.miss).length,due:learned.filter(r=>dueToday(r,today)).length,
    today:learned.filter(r=>r.last===today).length,solid:learned.filter(mastered).length,
    xp:learned.concat(Object.values(retiredBook)).reduce((v,r)=>v+Math.min(5,r.right),0)}
}
function levelBar(stats){
  const next=(Math.floor(stats.xp/50)+1)*50
  return `<div class="levelBar"><div><b>Lv. ${next/50}</b>　${stats.xp} XP<span>距升级 ${next-stats.xp} XP</span></div>
    <progress value="${stats.xp%50}" max="50"></progress></div>`
}
function library(filter='全部词汇'){
  const stats=learningSummary()
  const daily=dailyWords(words)
  const badges=[['初次出击',stats.total>=1],['今日十词',stats.today>=10],['百词挑战',stats.total>=100],['稳记五十',stats.solid>=50]]
  const choices=[...studyGroups.keys(),'待复习','今日到期','已巩固']
  page(`${heading('高考词库','home()')}<section class="panel libraryPanel">
    <div class="bookHead"><div><small>WORD BANK</small><h2>练过 ${stats.total} / ${words.length} 词　待复习 ${stats.wrong} 词</h2></div>
    <div class="drillButtons">${stats.wrong?'<button onclick="practice()">练习错词</button>':''}
    <button class="gold" id="daily">${daily.length?'今日练习 · '+daily.length+' 词':'自由练习'}</button></div></div>
    <div class="learning"><div>${levelBar(stats)}
      <div class="badges">${badges.map(([title,ok])=>`<span class="${ok?'earned':''}">${ok?'★':'☆'} ${title}</span>`).join('')}</div></div>
      <div class="progressStats">${[['今日练过',stats.today],['到期含错词',stats.due],['已巩固',stats.solid]].map(([k,v])=>`<div><strong>${v}</strong>${k}</div>`).join('')}</div></div>
    <details class="learnInfo"><summary>复习安排与词库来源</summary><p>到期后答对，依次间隔 1、3、7、15、30 天复习。连续通过 3 次到期学习记为已巩固，答错会重新安排。每词前五次答对各得 1 XP，每 50 XP 升一级。今日练习优先安排错词和到期词，穿插生词。</p>
    <p>全部词汇共 3,735 词。3,000 个课标词头依据《普通高中英语课程标准》（2017 年版 2020 年修订）附录 2 整理，另有 735 个拓展词汇来自补充词表。释义为自编常见义。部分词采用美式拼写，搜索也支持课标中的其他写法。</p></details>
    <p>${saved?'学习记录保存在本机，同屏双人共用。':'浏览器存储不可用，进度仅本次有效。'}</p>
    <div class="filters"><input class="search" type="search" placeholder="搜索单词、其他拼写或释义" aria-label="搜索单词或释义">
    <select aria-label="筛选词汇">${choices.map(t=>`<option ${filter===t?'selected':''}>${t}</option>`).join('')}</select></div>
    <div class="wordList"></div><div class="listFoot"><span id="wordCount"></span><button hidden id="loadMore">显示更多</button></div></section>`)
  $('#daily').onclick=()=>practice(daily.length?daily:shuffled(words).slice(0,10),'今日练习')
  const refresh=()=>{
    const q=$('.search').value.trim().toLowerCase(),f=$('select').value
    const list=(studyGroups.get(f)||words).filter(w=>{
      const r=historyBook[w.en]
      if(f==='待复习'&&!r?.miss||f==='今日到期'&&!dueToday(r)||f==='已巩固'&&!mastered(r))return false
      return !q||w.en.toLowerCase().includes(q)||w.zh.includes(q)||w.aliases.toLowerCase().includes(q)
    })
    const area=$('.wordList')
    area.innerHTML=list.length?'':'<p>没有符合条件的词</p>'
    let shown=0
    function more(){
      const batch=list.slice(shown,shown+60)
      area.insertAdjacentHTML('beforeend',batch.map(w=>{
        const r=historyBook[w.en]
        const status=!r?'':r.miss?'待复习':dueToday(r)?'已到期':(r.due-dayNumber())+' 天后'
        return `<div><b>${w.en}</b>${w.zh}<small>${r?status+' · '+r.right+'/'+r.total:''}</small>
          <span>${w.band}${w.aliases?' · '+w.aliases.split(',').join(' / '):''}</span></div>`
      }).join(''))
      shown+=batch.length
      $('#wordCount').textContent=`显示 ${shown} / ${list.length} 词`
      $('#loadMore').hidden=shown>=list.length
    }
    $('#loadMore').onclick=more
    more()
    area.scrollTop=0
  }
  $('.search').oninput=$('select').onchange=refresh
  refresh()
}
function practice(list=shuffled(words.filter(w=>historyBook[w.en]?.miss)),title='错词复习'){
  let index=0,correct=0
  const retry=[]
  function show(){
    const w=list[index]
    if(!w){
      const stats=learningSummary()
      page(`${heading('复习完成','library()')}<section class="panel drill">
        <h2>答对 ${correct} / ${list.length}</h2>${levelBar(stats)}
        <p>今天已练 ${stats.today} 词　·　已巩固 ${stats.solid} 词</p>
        ${retry.length?'<button id="again">再练错词</button>':''}
        <button class="gold" onclick="library()">回到词库</button></section>`)
      if(retry.length)$('#again').onclick=()=>practice(shuffled(retry))
      return
    }
    const options=shuffled([w.zh,...distractors(w,'zh',words)])
    page(`${heading(title,'library()')}<section class="panel drill"><small>${index+1} / ${list.length}　·　${w.band}</small>
      <h2>${w.en}</h2><div class="answers">${options.map(v=>`<button>${v}</button>`).join('')}</div><p aria-live="polite"></p>
      <button class="gold" hidden>${index===list.length-1?'查看结果':'下一题'}</button></section>`)
    $$('.answers button').forEach(b=>b.onclick=()=>{
      if(b.disabled)return
      const ok=b.textContent===w.zh
      if(ok)correct++
      else retry.push(w)
      learn(w,ok)
      saveBook()
      $$('.answers button').forEach(el=>{
        el.disabled=true
        if(el.textContent===w.zh)el.classList.add('good')
        else if(el===b)el.classList.add('bad')
      })
      $('.drill p').textContent=(ok?'答对了！':'再记一次　')+w.en+' · '+w.zh+
        (ok?'　'+(historyBook[w.en].due-dayNumber())+' 天后复习':'')
      $('.drill .gold').hidden=false
      $('.drill .gold').onclick=()=>{index++;show()}
    })
  }
  show()
}
