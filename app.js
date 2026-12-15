const app = document.querySelector('#app')
let pool, players, phase, frame, last, countdown, skillTime
const rushMs=5000, clashMs=120, rushDamage=300
let rush, rushPlayed
const $ = s => app.querySelector(s)
const $$ = s => [...app.querySelectorAll(s)]
const reducedMotion=matchMedia('(prefers-reduced-motion: reduce)')
function newMatch(){
  scores.fill(0)
  start()
}
function start(){
  cancelAnimationFrame(frame)
  window.scrollTo(0,0)
  window.speechSynthesis?.cancel()
  pool = words.filter(w=>config.topic==='全部'||w.topic===config.topic)
  players = sides.map(()=>({deck:[],retry:[],misses:new Map(),log:[],hp:config.hp,guardUsed:false,guard:false,combo:0,max:0,energy:0,total:0,hits:0,damage:0,lock:0}))
  players.forEach(newQuestion)
  rush=null
  rushPlayed=false
  app.innerHTML = `<div class="battle ${solo()?'solo':'duel'}">
    <div class="stadium"><div class="hud">${hud(0)}<div class="centerHud"><button class="pause" aria-label="暂停" onclick="pause()">Ⅱ</button>${series()?`<div class="score">${scoreText()}</div>`:''}</div>${hud(1)}</div>
    <div class="racers">${sides.map((s,i)=>`<div class="racer ${s}">${sprite(heroId(i))}<div class="guardLabel"></div></div>`).join('')}</div>
    <div class="rushBanner" role="status"></div></div>
    <div class="duo boards">${players.map(card).join('')}</div>
    <div class="rules">${campaign()?`第 ${stage} / ${courses.length} 关 · ${config.name}　·　`:''}连对 100 → 150 → 220　·　答错或超时给对方回血 100　·　答对 3 题放大招</div>
    <div class="overlay"></div></div>`
  phase='count'
  battleMusic.currentTime=0
  battleMusic.playbackRate=1
  setMusicVolume(musicVolume)
  syncMusic()
  countdown=3000
  skillTime=0
  updateHud()
  $('.overlay').textContent='3'
  countdownSound(3)
  last=performance.now()
  frame=requestAnimationFrame(tick)
}
function submit(i,j){
  const player=players[i]
  if(phase!=='live'||(i===1&&solo())) return
  if(rush) return submitRush(i,j)
  if(player.pick!==null) return
  player.pick=j
}
app.addEventListener('click',e=>{
  const button=e.target.closest('[data-option]')
  if(button && (e.pointerType!=='touch'||!button.closest('.duel'))) submit(+button.dataset.side,+button.dataset.option)
})
app.addEventListener('pointerup',e=>{
  if(e.pointerType!=='touch') return
  const button=e.target.closest('.duel [data-option]:enabled')
  // 触点离开原按钮或题板已换题时，不提交这次触摸。
  if(button?.hasPointerCapture(e.pointerId) && button.contains(document.elementFromPoint(e.clientX,e.clientY))){
    submit(+button.dataset.side,+button.dataset.option)
  }
})
document.addEventListener('keydown',e=>{
  if(e.repeat||e.ctrlKey||e.altKey||e.metaKey||e.target.matches?.('input,textarea')) return
  const code=e.code==='Semicolon'?';':e.code.replace(/^Key/,'')
  keys.forEach((row,i)=>{
    const j=row.indexOf(code)
    if(j>=0 && phase==='live'){e.preventDefault();submit(i,j)}
  })
})
function recordAnswer(p,word,ok){
  p.total++
  p.log.push([word,ok])
  if(ok){
    p.hits++
    if(p.misses.has(word)) p.misses.set(word,true)
  }else{
    p.misses.set(word,false)
    p.retry.push({word,after:p.total+2})
  }
}
function markAnswer(board,correct,pick){
  board.querySelectorAll('button').forEach((b,j)=>{
    b.disabled=true
    if(j===correct) b.classList.add('good')
    else if(j===pick) b.classList.add('bad')
  })
}
function resolve(i){
  const p=players[i], ok=p.pick===p.correct
  recordAnswer(p,p.word,ok)
  p.lock=ok?560:1050
  const other=players[1-i]
  if(ok){
    p.energy++
    p.combo++
    p.max=Math.max(p.max,p.combo)
    damage(i,[100,150,220][Math.min(2,p.combo-1)])
  }else{
    wrongSound()
    p.combo=0
    const heal=Math.min(100,config.hp-other.hp)
    other.hp+=heal
    if(heal) float(1-i,'+'+heal)
  }
  const board=$$('.board')[i]
  markAnswer(board,p.correct,p.pick)
  board.querySelector('.feedback').textContent=ok?
    (p.combo>1?p.combo+' 连击！':'答对了！')+(p.energy===2?' 再答对一道普通题放大招':''):
    (p.pick===-1?'超时':'答错')+' · '+p.word.en+' '+p.word.zh
}
function rushBanner(title,detail){
  $('.rushBanner').innerHTML=`<b>${title}</b><span>${detail}</span>`
}
function prepareRush(){
  rushPlayed=true
  rush={stage:'ready',until:performance.now()+950,picks:[null,null],rules:$('.rules').textContent}
  window.speechSynthesis?.cancel()
  $('.boards').inert=true
  rushBanner('准备抢答','同一道题 · 每人一次')
  chargeSound()
}
function openRush(){
  const q=rush.question=sharedQuestion()
  rush.stage='open'
  rush.until=rush.deadline=performance.now()+rushMs
  $('.boards').innerHTML=players.map((_,i)=>card(q,i)).join('')
  $('.boards').inert=false
  $('.battle').classList.add('rushing')
  rushBanner('同题抢答',`先答对 · 重击 ${rushDamage}`)
  $('.rules').textContent='同时答对则攻击抵消　·　保持连击和能量　·　不回血'
  $$('.feedback').forEach(el=>el.textContent='每人一次 · 抢错后对手仍可答题')
  tone(784,.22,1568)
  speak(q)
}
function submitRush(i,j){
  // 用输入时刻截断对撞窗口，避免低帧率放宽判定。
  const now=performance.now()
  if(rush.stage!=='open'||rush.picks[i]!==null||now>=rush.until) return
  rush.picks[i]=j
  const board=$$('.board')[i]
  const ok=j===rush.question.correct
  if(ok){
    rush.until=Math.min(rush.until,now+clashMs)
  }else{
    markAnswer(board,null,j)
    board.querySelector('.feedback').textContent='抢错了 · 本题机会已用完'
    $$('.feedback')[1-i].textContent='对手抢错 · 你还能答！'
    wrongSound()
  }
  if(rush.picks.every(pick=>pick!==null)) finishRush()
}
function finishRush(){
  const {word,correct}=rush.question
  const winner=rush.picks.indexOf(correct)
  const clash=rush.picks.every(pick=>pick===correct)
  rush.stage='result'
  rush.until=performance.now()+1300
  window.speechSynthesis?.cancel()
  $$('.board').forEach((board,i)=>{
    const pick=rush.picks[i]
    if(pick!==null) recordAnswer(players[i],word,pick===correct)
    markAnswer(board,correct,pick)
    const timer=board.querySelector('.seconds')
    timer.textContent=pick===null?'未作答':pick===correct?'答对':'答错'
    timer.removeAttribute('style')
    timer.classList.remove('urgent')
    board.querySelector('.feedback').textContent=word.en+' · '+word.zh
  })
  if(clash){
    rushBanner('攻击对撞','势均力敌 · 伤害抵消')
    strikeSound(3,true,true,.1)
    if(!reducedMotion.matches) $('.racers').insertAdjacentHTML('beforeend',
      '<div class="impact clash" aria-hidden="true"><i class="trail"></i><i class="trail"></i><i class="shock"></i><i class="flash"></i></div>')
  }else if(winner>=0){
    rushBanner('P'+(winner+1)+' 抢中！','强力重击')
    damage(winner,rushDamage,true)
    updateHud()
  }else{
    rushBanner(rush.picks.includes(null)?'时间到':'双方抢错','无人得分')
    tone(330,.3,165)
  }
}
function tickRush(now){
  if(now>=rush.until){
    if(rush.stage==='ready') openRush()
    else if(rush.stage==='open') finishRush()
    else{
      $('.rules').textContent=rush.rules
      rush=null
      $('.rushBanner').replaceChildren()
      $('.clash')?.remove()
      $('.battle').classList.remove('rushing')
      if(players.some(p=>!p.hp)) return knockout()
      // 已结算的普通题换新，未作答的保留原题与剩余时间。
      players.forEach(p=>{
        if(p.lock){p.lock=0;newQuestion(p)}
        speak(p)
      })
      $('.boards').innerHTML=players.map(card).join('')
      return
    }
  }
  if(rush.stage==='open'){
    const left=Math.min(rushMs,rush.deadline-now)
    for(const el of $$('.seconds')) showTimer(el,left,rushMs)
  }
}
function showTimer(el,left,duration){
  const text=duration?Math.ceil(left/1000)+' s':'∞'
  if(duration){
    el.style.setProperty('--time',left/duration)
    el.classList.toggle('urgent',left<=2500)
  }
  if(el.textContent!==text) el.textContent=text
}
function tick(now){
  const dt=Math.max(0,now-last)
  last=now
  if(phase==='ko'){
    skillTime-=dt
    if(skillTime<=0){end();return}
  }else if(phase==='skill'){
    skillTime-=dt
    if(skillTime<=0){
      $('.overlay').innerHTML=''
      players.forEach((p,i)=>{
        if(p.energy===3){damage(i,300,true);p.energy=0}
      })
      updateHud()
      phase='live'
      if(players.some(p=>!p.hp)) knockout()
    }
  }else if(phase==='count'){
    countdown-=dt
    const label=countdown>0?String(Math.ceil(countdown/1000)):''
    if($('.overlay').textContent!==label){
      $('.overlay').textContent=label
      if(label) countdownSound(Number(label))
    }
    if(countdown<=0){
      phase='live'
      countdownSound(0)
      players.forEach(speak)
    }
  }else if(phase==='live'&&rush){
    tickRush(now)
  }else if(phase==='live'){
    players.forEach((p,i)=>{
      if(p.lock>0){
        p.lock=Math.max(0,p.lock-dt)
        if(!p.lock){
          newQuestion(p)
          speak(p)
          $$('.board')[i].outerHTML=card(p,i)
        }
      }else if(config.seconds){
        p.time=Math.max(0,p.time-dt)
        if(!p.time && p.pick===null) p.pick=-1
      }
      if(i&&solo()&&!p.lock&&p.pick===null){
        p.think-=dt
        if(p.think<=0) p.pick=Math.random()<[0,.54,.72,.89][level()]?p.correct:(p.correct+1+Math.floor(3*Math.random()))%4
      }
      // 同帧先确定双方护盾，再结算伤害，避免先处理的一方占优。
      if(!p.lock && p.pick===p.correct && canGuard(p)){
        p.guardUsed=p.guard=true
        tone(680,.48,1550)
      }
      showTimer($$('.seconds')[i],p.time,config.seconds*1000)
    })
    players.forEach((p,i)=>{if(!p.lock && p.pick!==null) resolve(i)})
    updateHud()
    if(players.some(p=>p.energy===3)){
      phase='skill'
      skillTime=1080
      chargeSound()
      $('.overlay').innerHTML=players.map((p,i)=>p.energy===3?
        `<div class="burst ${sides[i]}" style="--accent:${hero(i)[3]}">${sprite(heroId(i))}<div><small>P${i+1} / ${hero(i)[1]}　 +300</small>${hero(i)[2]}</div></div>`:'').join('')
    }else if(players.some(p=>!p.hp)) knockout()
    else if(!solo()&&!rushPlayed&&players.every(p=>p.energy===2)) prepareRush()
  }
  mixMusic(dt)
  frame=requestAnimationFrame(tick)
}
function hud(i){
  return `<div class="status ${sides[i]}"><div class="line"><b>P${i+1}　${playerName(i)}</b><span class="hp"></span></div><div class="track"><div></div></div><div class="line"><strong></strong><em></em></div></div>`
}
const canGuard=p=>!p.guardUsed && p.hp>0 && p.hp<=config.hp*.35
function updateHud(){
  $$('.status').forEach((el,i)=>{
    const p=players[i], text=p.hp+' / '+config.hp
    if(el.querySelector('.hp').textContent!==text){
      el.querySelector('.hp').textContent=text
      el.querySelector('.track div').style.width=(100*p.hp/config.hp)+'%'
    }
    const racer=$$('.racer')[i], label=racer.querySelector('.guardLabel')
    const guardText=p.guard?'护盾 · 减伤 150':canGuard(p)?'答对开启护盾':''
    if(label.textContent!==guardText){
      label.textContent=guardText
      racer.classList.toggle('shielded',p.guard)
    }
    el.classList.toggle('critical',p.hp<=config.hp*.35)
    const charge='◆'.repeat(p.energy)+'◇'.repeat(3-p.energy)
    if(el.querySelector('strong').textContent!==charge) el.querySelector('strong').textContent=charge
    const combo='COMBO × '+p.combo
    if(el.querySelector('em').textContent!==combo) el.querySelector('em').textContent=combo
  })
}
function damage(i,value,ultimate=false){
  const other=players[1-i]
  if(other.hp<=0) return
  const blocked=other.guard?Math.min(value,150):0
  other.guard=false
  const amount=Math.min(other.hp,value-blocked)
  other.hp-=amount
  players[i].damage+=amount
  const delay=reducedMotion.matches?0:105
  strikeSound(players[i].combo,ultimate,blocked,delay/1000)
  if(delay) strikeEffect(i,ultimate,blocked,delay)
  float(1-i,blocked?(amount?'格挡 · −'+amount:'完全格挡'):'−'+amount,delay,ultimate)
}
function strikeEffect(i,ultimate,blocked,delay){
  const power=ultimate?4:Math.min(3,players[i].combo)
  const direction=i?-1:1
  const fighters=$$('.racer')
  fighters[i].animate([
    {translate:'0'},
    {translate:direction*(3+power)+'vw -1vh',offset:.3},
    {translate:'0'}
  ],{duration:350,easing:'ease-out'})
  const recoil=direction*(blocked?3:5+power*3)
  fighters[1-i].querySelector('.sprite').animate([
    {filter:'brightness(2.4)',translate:'0'},
    {translate:recoil+'px -3%',offset:.18},
    {translate:-recoil*.35+'px',offset:.46},
    {translate:'0'}
  ],{duration:300,delay})
  const hit=document.createElement('div')
  hit.className='impact '+sides[1-i]+(blocked?' parry':ultimate?' ultimate':'')
  hit.setAttribute('aria-hidden','true')
  hit.style.setProperty('--delay',delay+'ms')
  hit.style.setProperty('--accent',blocked?'#69f8ff':hero(i)[3])
  hit.style.setProperty('--power',.72+power*.18)
  hit.innerHTML='<i class="trail"></i><i class="shock"></i><i class="flash"></i>'
  const count=6+power*3
  for(let n=0;n<count;n++){
    const spark=document.createElement('i')
    spark.className='spark'
    spark.style.rotate=(360*n/count+13)+'deg'
    hit.append(spark)
  }
  hit.onanimationend=e=>{if(e.target===hit) hit.remove()}
  $('.racers').append(hit)
}
function float(i,text,delay=0,ultimate=false){
  const box=document.createElement('b')
  box.textContent=text
  box.className='points '+sides[i]+(text.includes('格挡')?' blocked':text.startsWith('+')?' healed':ultimate?' heavy':'')
  box.style.animationDelay=delay+'ms'
  box.onanimationend=()=>box.remove()
  $('.racers').append(box)
}
function pause(){
  if(phase==='paused'){
    phase='live'
    last=performance.now()
    if(rush){
      rush.until+=last-rush.pausedAt
      if(rush.stage==='open') rush.deadline+=last-rush.pausedAt
    }
    $('.overlay').innerHTML=''
  }else if(phase==='live'){
    phase='paused'
    if(rush) rush.pausedAt=performance.now()
    window.speechSynthesis?.cancel()
    $('.overlay').innerHTML=`<div class="panel pauseMenu"><h2>对战暂停</h2>
      <div class="soundControls">
        <button aria-label="${muted?'打开声音':'静音'}" onclick="toggleSound(this)">${icon(muted?'mute':'sound')}</button>
        <button aria-label="战斗配乐" aria-pressed="${musicEnabled}" onclick="toggleMusic(this)">${musicEnabled?'配乐开':'配乐关'}</button>
      </div>
      <button class="gold" onclick="pause()">继续</button>
      <button onclick="start()">重新开始</button><button onclick="home()">回首页</button></div>`
  }
  syncMusic()
}
document.addEventListener('keydown',e=>{if(e.code==='Escape'&&!e.repeat) pause()})
document.addEventListener('visibilitychange',()=>{
  if(document.hidden&&phase==='live') pause()
  else syncMusic()
})
function knockout(){
  phase='ko'
  syncMusic()
  skillTime=720
  window.speechSynthesis?.cancel()
  if(soundReady()){
    soundLayer('triangle',196,49,.46,.095,.23)
    soundLayer('noise',1200,150,.38,.15,.23)
  }
  $('.overlay').innerHTML='<div class="ko">'+(players.every(p=>!p.hp)?'DOUBLE KO':'KO!')+'</div>'
}
function end(){
  const winner=players[0].hp===players[1].hp?-1:players[0].hp>0?0:1
  let action='<button class="gold next" onclick="newMatch()">再来一局</button>'
  let heading=winner<0?'精彩平局':'P'+(winner+1)+' · '+playerName(winner)+' 获胜！'
  if(series()){
    if(winner>=0) scores[winner]++
    if(scores.includes(2)){
      heading='P'+(winner+1)+' · '+playerName(winner)+' 拿下系列赛！'
      action='<button class="gold next" onclick="newMatch()">再战一场</button>'
    }else{
      action=`<button class="gold next" onclick="start()">${winner<0?'平局加赛':scores.every(Boolean)?'进入决胜局':'下一局'}</button>`
    }
  }
  if(campaign()){
    if(winner!==0) action='<button class="gold next" onclick="start()">重试本关</button>'
    else if(stage<courses.length) action='<button class="gold next" onclick="advance()">继续闯关</button>'
    else action='<button class="gold next" onclick="routeMap()">完成闯关</button>'
  }
  recordMatch()
  tone(360,.75,1080)
  page(`<div class="finish"><small>${winner<0?'DRAW':solo()&&winner===1?'DEFEAT':'VICTORY'}</small>
    <h1>${heading}</h1>
    ${series()?`<div class="seriesScore">P1　<b>${scoreText()}</b>　P2 <span>三局两胜</span></div>`:''}
    <p>${campaign()?`第 ${stage} / ${courses.length} 关 · ${config.name}`:config.play}　/　${config.topic==='全部'?'全部主题':config.topic}　/　${config.mode}</p>${campaign()?stageResult(winner):''}</div>
    <div class="duo results">${players.map((p,i)=>summary(p,i,winner)).join('')}</div>
    <div class="foot">${action}
    ${campaign()?'<button onclick="routeMap()">关卡地图</button>':'<button onclick="setup()">换人换词</button>'}${Object.values(historyBook).some(r=>r.miss)?'<button onclick="practice()">复习错词</button>':''}<button onclick="home()">回首页</button></div>`)
  phase='result'
}

function advance(){
  loadCourse(stage+1)
  start()
}
function summary(p,i,winner){
  const accuracy=p.total?Math.round(100*p.hits/p.total):0
  return `<section class="panel result ${sides[i]} ${winner===i?'won':''}">
    <div class="who">${sprite(heroId(i))}<div><small>P${i+1} ${winner===i?' / WIN':''}</small><h2>${playerName(i)}</h2></div>
    <div class="rate">${accuracy}%<span>正确率</span></div></div>
    <div class="stats">${[['答对',p.hits+' / '+p.total],['最高连击',p.max],['有效伤害',p.damage],['剩余血量',p.hp]].map(([s,n])=>`<div>${s}<strong>${n}</strong></div>`).join('')}</div>
    ${wrongList(p)}
  </section>`
}
home()
