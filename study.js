const storageKey='word-rush-progress-v1'
let historyBook={}, saved=true
try{
  const data=JSON.parse(localStorage.getItem(storageKey))
  if(data && typeof data==='object' && !Array.isArray(data)){
    for(const {en} of words){
      const r=data[en]
      if(r && Number.isSafeInteger(r.total) && r.total>0 && Number.isSafeInteger(r.right) && r.right>=0 && r.right<=r.total){
        historyBook[en]={total:r.total,right:r.right,miss:!!r.miss}
      }
    }
  }
}catch{saved=false}
function saveBook(){
  try{localStorage.setItem(storageKey,JSON.stringify(historyBook));saved=true}
  catch{saved=false}
}
function learn(w,ok){
  const r=historyBook[w.en]??={total:0,right:0}
  r.total++
  if(ok) r.right++
  r.miss=!ok
}
function recordMatch(){
  const mistakes=new Set()
  players.forEach((p,i)=>{
    if(i && config.play!=='双人对战')return
    for(const [word,ok] of p.log) learn(word,ok)
    for(const [w,corrected] of p.misses) if(!corrected) mistakes.add(w)
  })
  for(const w of mistakes) historyBook[w.en].miss=true
  saveBook()
}
function wrongList(p){
  if(!p.misses.size) return '<p>本局没有错词</p>'
  return `<div class="wrongList">${[...p.misses].map(([w,ok])=>
    `<div><b>${w.en}</b>　${w.zh}<span class="${ok?'fixed':''}">${ok?(p.corrected.has(w)?'回炉改对':'后来答对了'):'还需练习'}</span></div>`).join('')}</div>`
}
function library(filter='全部'){
  const learned=Object.values(historyBook), wrong=learned.filter(r=>r.miss).length
  page(`${heading('高考词库','home()')}<section class="panel libraryPanel">
  <div class="bookHead"><div><small>WORD BANK</small><h2>练过 ${learned.length} / ${words.length} 词　待复习 ${wrong} 词</h2></div>
  ${wrong?'<button class="gold" onclick="practice()">练习错词</button>':''}</div>
  <p>${saved?'记录保存在本机浏览器，双人共用。':'浏览器存储不可用，进度仅本次有效。'} 自编高考常见词练习包。</p>
  <div class="filters"><input class="search" type="search" placeholder="搜索单词或释义" aria-label="搜索单词或释义">
  <select aria-label="筛选词汇">${['全部','待复习',...Object.keys(topics)].map(t=>`<option ${filter===t?'selected':''}>${t}</option>`).join('')}</select></div>
  <div class="wordList"></div></section>`)
  const refresh=()=>{
    const q=$('.search').value.trim().toLowerCase(), f=$('select').value
    $('.wordList').innerHTML=words.filter(w=>(f==='全部'||w.topic===f||f==='待复习'&&historyBook[w.en]?.miss)
      && (w.en.includes(q)||w.zh.includes(q))).map(w=>{
      const r=historyBook[w.en]
      return `<div><b>${w.en}</b>${w.zh}<small>${r?(r.miss?'待复习 ':'')+r.right+'/'+r.total:''}</small></div>`
    }).join('')||'<p>没有符合条件的词</p>'
  }
  $('.search').oninput=$('select').onchange=refresh
  refresh()
}
function practice(){
  const list=shuffled(words.filter(w=>historyBook[w.en]?.miss))
  let index=0,correct=0
  function show(){
    const w=list[index]
    if(!w){
      page(`${heading('复习完成','library()')}<section class="panel drill"><h2>答对 ${correct} / ${list.length}</h2><button class="gold" onclick="library()">回到词库</button></section>`)
      return
    }
    const options=shuffled([w.zh,...[...new Set(shuffled(words).map(x=>x.zh).filter(v=>v!==w.zh))].slice(0,3)])
    page(`${heading('错词复习','library()')}<section class="panel drill"><small>${index+1} / ${list.length}</small>
      <h2>${w.en}</h2><div class="answers">${options.map(v=>`<button>${v}</button>`).join('')}</div><p></p>
      <button class="gold" hidden>${index===list.length-1?'查看结果':'下一题'}</button></section>`)
    $$('.answers button').forEach(b=>b.onclick=()=>{
      const ok=b.textContent===w.zh
      if(ok)correct++
      learn(w,ok)
      saveBook()
      $$('.answers button').forEach(el=>{
        el.disabled=true
        if(el.textContent===w.zh)el.classList.add('good')
        else if(el===b) el.classList.add('bad')
      })
      $('.drill p').textContent=(ok?'正确！':'再记一次　')+w.en+' · '+w.zh
      $('.drill .gold').hidden=false
      $('.drill .gold').onclick=()=>{index++;show()}
    })
  }
  show()
}
