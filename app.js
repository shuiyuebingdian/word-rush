const app = document.querySelector('#app')
let pool, players, phase, frame, last, countdown, skillTime
const rushMs=5000, clashMs=120, chaseMs=800, rushDamage=300
let rush, rushPlayed, rushReport, finalDuel
const $ = s => app.querySelector(s)
const $$ = s => [...app.querySelectorAll(s)]
const reducedMotion=matchMedia('(prefers-reduced-motion: reduce)')
const portrait=matchMedia('(orientation: portrait)')
// 两个视角共用题卡、计时和判定。转屏时只增减战场，不重建玩家输入。
function syncView(){
  const stage=$('.duel .stadium')
  if(!stage)return
  const top=$('.stadium.opposite')
  if(!portrait.matches){
    top?.remove()
  }else if(!top){
    const copy=stage.cloneNode(true)
    copy.classList.add('opposite')
    copy.querySelector('.pause').setAttribute('aria-label','P1 暂停')
    copy.querySelector('.rushBanner').removeAttribute('role')
    copy.querySelectorAll('.points,.impact,.hitTag').forEach(el=>el.remove())
    stage.after(copy)
  }
}
portrait.addEventListener?.('change',syncView)
function showScene(html){
  $('.overlay').innerHTML=solo()?html:`<div class="scene opposite" aria-hidden="true">${html}</div><div class="scene">${html}</div>`
}
function newMatch(){
  scores.fill(0)
  start()
}
function start(){
  cancelAnimationFrame(frame)
  window.scrollTo(0,0)
  window.speechSynthesis?.cancel()
  pool = studyGroups.get(config.topic)
  players = sides.map(()=>({
    deck:[],retry:[],misses:new Map(),corrected:new Set(),log:[],
    hp:config.hp,guardUsed:false,guard:false,combo:0,max:0,energy:0,total:0,hits:0,damage:0,lock:0,
    ward:0,wardTime:0,cast:null,action:null,fast:0,casts:0,blocks:0
  }))
  beginDuel()
  players.forEach(newQuestion)
  rush=null
  rushPlayed=false
  rushReport='本局未触发抢答'
  finalDuel=false
  app.innerHTML = `<div class="battle ${solo()?'solo':'duel'}${tactical()?' tactics':''}">
    <div class="stadium"><div class="hud">${hud(0)}<div class="centerHud"><button class="pause" aria-label="暂停" onclick="pause()">Ⅱ</button>${series()?`<div class="score">${scoreText()}</div>`:''}</div>${hud(1)}</div>
    <div class="racers">${sides.map((s,i)=>`<div class="racer ${s}">${sprite(heroId(i))}<div class="guardLabel"></div></div>`).join('')}</div>
    <div class="rushBanner" role="status"></div><div class="finalFlag">决 胜</div><div class="rushMeter"></div></div>
    <div class="duo boards">${players.map(station).join('')}</div>
    <div class="rules">${campaign()?`第 ${stage} / ${courses.length} 关 · ${config.name}　·　`:''}${tactical()?'满三格任选一次　·　大招攻击对手　·　屏障 4 秒抵挡 360　·　回炉改对 +40':'连对 100 → 150 → 220　·　答错或超时给对方回血 100　·　答对 3 题放大招'}</div>
    <div class="overlay"></div></div>`
  syncView()
  phase='count'
  battleMusic.currentTime=0
  battleMusic.playbackRate=1
  setMusicVolume(musicVolume)
  syncMusic()
  countdown=3000
  skillTime=0
  updateHud()
  $('.overlay').textContent='3'
  $('.overlay').setAttribute('data-count','3')
  countdownSound(3)
  last=performance.now()
  frame=requestAnimationFrame(tick)
}
function station(p,i){
  if(!tactical()) return card(p,i)
  const [attack,defend]=skillKeys[i]
  return `<div class="station ${sides[i]}">${card(p,i)}
    <div class="skillBar">
      <button disabled data-side="${i}" data-action="attack" aria-label="P${i+1} 大招"><kbd>${attack}</kbd>${hero(i)[2]}</button>
      <button disabled data-side="${i}" data-action="defend" aria-label="P${i+1} 屏障"><kbd>${defend}</kbd>屏障</button>
    </div></div>`
}
function queueSkill(i,action){
  if(!tactical()||phase!=='live'||rush) return
  const p=players[i]
  if(p.energy===3&&!p.cast&&!p.action) p.action=action
}
function pressButton(button){
  const {side,action,option}=button.dataset
  if(action) queueSkill(+side,action)
  else submit(+side,+option)
}
function submit(i,j){
  const player=players[i]
  if(phase!=='live'||(i===1&&solo())) return
  if(rush) return submitRush(i,j)
  if(player.pick!==null) return
  player.pick=j
}
app.addEventListener('click',e=>{
  const button=e.target.closest('[data-option],[data-action]')
  if(button && (e.pointerType!=='touch'||!button.closest('.duel'))) pressButton(button)
})
app.addEventListener('pointerup',e=>{
  if(e.pointerType!=='touch') return
  const button=e.target.closest('.duel :is([data-option],[data-action]):enabled')
  // 触点离开原按钮或题板已换题时，不提交这次触摸。
  if(button?.hasPointerCapture(e.pointerId) && button.contains(document.elementFromPoint(e.clientX,e.clientY))){
    pressButton(button)
  }
})
document.addEventListener('keydown',e=>{
  if(e.repeat||e.ctrlKey||e.altKey||e.metaKey||e.target.matches?.('input,textarea')) return
  const code=e.code==='Semicolon'?';':e.code.replace(/^Key/,'')
  if(tactical()&&phase==='live') skillKeys.forEach(([attack,defend],i)=>{
    if(code===attack||code===defend){
      e.preventDefault()
      queueSkill(i,code===attack?'attack':'defend')
    }
  })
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
function resolve(i,low,recovered=false){
  const p=players[i], ok=p.pick===p.correct
  const correction=ok&&p.review&&!p.corrected.has(p.word)
  recordAnswer(p,p.word,ok)
  p.lock=ok?560:1050
  const other=players[1-i]
  const board=$$('.board')[i], feedback=board.querySelector('.feedback')
  if(ok){
    duel.normalHits++
    p.energy=Math.min(3,p.energy+1)
    p.combo++
    p.max=Math.max(p.max,p.combo)
    const quick=p.elapsed<=quickLimit(p)
    if(quick) p.fast++
    if(correction) p.corrected.add(p.word)
    const bonus=correction&&tactical()?40:0
    const parry=finalDuel&&other.cast&&!other.cast.parried
    if(parry){other.cast.parried=true;highlight(i,'答对 '+p.word.en+' · 反制大招')}
    if(bonus) highlight(i,p.word.en+' 回炉改对 · 追击 +40')
    const grade=parry?'parry':correction?'review':low?'counter':p.combo>=3?'combo':quick?'quick':'hit'
    const labels={parry:'决胜反制',review:bonus?'回炉反击 +40':'回炉改对',counter:'绝地反击',combo:'连击爆发',quick:'闪答',hit:'命中'}
    const message=recovered?'逆风回击 · 回血 '+rallyHealth():(grade==='combo'?p.combo+' 连击！':labels[grade]+(p.combo>1?' · '+p.combo+' 连击':''))+
      (grade==='quick'?' · '+(p.elapsed/1000).toFixed(2)+' 秒':'')
    feedback.classList.add(grade)
    feedback.textContent=message+(p.energy===3&&tactical()?' · 能量已满':'')
    if(recovered) hitTag(i,'review','逆风回击')
    else if(grade!=='hit') hitTag(i,grade,grade==='combo'?'×'+p.combo+' 连击':labels[grade])
    if(grade==='quick') tone(988,.12,1568)
    if(grade==='review'||grade==='counter'||grade==='parry') tone(392,.26,grade==='review'?1319:1047)
    damage(i,[100,150,220][Math.min(2,p.combo-1)]+bonus,false,labels[grade])
  }else{
    wrongSound()
    p.combo=0
    const heal=Math.min(100,config.hp-other.hp)
    other.hp+=heal
    if(heal) float(1-i,'+'+heal)
    feedback.textContent=(p.pick===-1?'超时':'答错')+' · '+p.word.en+' '+p.word.zh
  }
  markAnswer(board,p.correct,p.pick)
}
function rushBanner(title,detail){
  for(const banner of $$('.rushBanner'))banner.innerHTML=`<b>${title}</b><span>${detail}</span>`
}
function prepareRush(){
  rushPlayed=true
  duel.normalHits=0
  const nth=duel.rounds.length+1
  const title=nth===1?'同题抢答':finalDuel?'决胜抢答':'追击抢答'
  const chaser=nth>1?players.findIndex((p,i)=>players[1-i].hp-p.hp>=config.hp/4):-1
  rush={nth,title,chaser,power:nth===1?rushDamage:220,times:[null,null],stage:'ready',until:performance.now()+950,picks:[null,null],rules:$('.rules').textContent}
  window.speechSynthesis?.cancel()
  $('.boards').inert=true
  for(const meter of $$('.rushMeter'))meter.textContent=''
  // 抢答不会触发普通题的回血和开盾，已获得的防护仍然生效。
  updateHud()
  rushBanner(nth===1?'准备抢答':title,chaser>=0?`P${chaser+1} 落后 · 可追平抵消重击`:nth===1?'同一道题 · 每人一次':'第 '+nth+' 次 · 重击 '+rush.power)
  chargeSound()
}
function openRush(){
  const q=rush.question=sharedQuestion()
  rush.stage='open'
  rush.until=rush.deadline=performance.now()+rushMs
  $('.boards').innerHTML=players.map((_,i)=>card(q,i)).join('')
  $('.boards').inert=false
  $('.battle').classList.add('rushing')
  rushBanner(rush.title,`先答对 · 重击 ${rush.power}`)
  $('.rules').textContent='同时答对则攻击抵消　·　保持连击和能量　·　不回血'
  $$('.feedback').forEach(el=>el.textContent='每人一次 · 抢错后对手仍可答题')
  if(rush.chaser>=0){
    $$('.board')[rush.chaser].classList.add('chaser')
    $$('.feedback')[rush.chaser].textContent=`对手先答对？最多还有 ${chaseMs/1000} 秒可追平`
    $$('.feedback')[1-rush.chaser].textContent=`你先答对后，P${rush.chaser+1} 仍可追平`
  }
  tone(784,.22,1568)
  speak(q)
}
function submitRush(i,j){
  // 用输入时刻截断对撞窗口，避免低帧率放宽判定。
  const now=performance.now()
  if(rush.stage!=='open'||rush.picks[i]!==null||now>=rush.until) return
  rush.picks[i]=j
  rush.times[i]=Math.round(now-(rush.deadline-rushMs))
  const board=$$('.board')[i]
  const ok=j===rush.question.correct
  const timer=board.querySelector('.seconds')
  timer.removeAttribute('style')
  timer.classList.remove('urgent')
  timer.textContent=ok?'已锁定':'答错'
  if(ok){
    const counter=rush.chaser===1-i&&rush.picks[1-i]===null
    rush.until=Math.min(rush.until,now+(counter?chaseMs:clashMs))
    if(counter){
      rush.chasing=true
      // 只锁定选项，不向同屏对手揭示正确答案。
      board.querySelectorAll('button').forEach(b=>b.disabled=true)
      board.querySelector('.feedback').textContent='已答对 · 等待对手防守'
      $$('.feedback')[1-i].textContent='现在答对，抵消重击！'
      rushBanner('P'+(2-i)+' 追平机会','立即答对可抵消')
      updateChase(now)
      tone(523,.18,1047)
    }
  }else{
    if(rush.chaser>=0){
      $$('.board')[rush.chaser].classList.remove('chaser')
      rushBanner(rush.title,`答对即可重击 ${rush.power}`)
    }
    markAnswer(board,null,j)
    board.querySelector('.feedback').textContent='抢错了 · 本题机会已用完'
    $$('.feedback')[1-i].textContent='对手抢错 · 你还能答！'
    wrongSound()
  }
  if(rush.picks.every(pick=>pick!==null)) finishRush()
}
function updateChase(now){
  const left=Math.min(chaseMs,Math.max(0,rush.until-now))
  const timer=$$('.seconds')[rush.chaser]
  timer.style.setProperty('--time',left/chaseMs)
  timer.classList.add('urgent')
  const text=(Math.ceil(left/100)/10).toFixed(1)+' s'
  if(timer.textContent!==text)timer.textContent=text
}
function finishRush(){
  const {word,correct}=rush.question
  const winner=rush.picks.indexOf(correct)
  const clash=rush.picks.every(pick=>pick===correct)
  const parry=clash&&rush.chaser>=0&&Math.abs(rush.times[0]-rush.times[1])>=clashMs
  rush.stage='result'
  rush.until=performance.now()+1300
  window.speechSynthesis?.cancel()
  $$('.board').forEach((board,i)=>{
    board.classList.remove('chaser')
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
    rushBanner(parry?'追平成功':'攻击对撞',parry?`P${rush.chaser+1} 抵消重击 · 双方不扣血`:'势均力敌 · 伤害抵消')
    strikeSound(3,true,true,.1)
    if(!reducedMotion.matches) for(const field of $$('.racers'))field.insertAdjacentHTML('beforeend',
      '<div class="impact clash" aria-hidden="true"><i class="trail"></i><i class="trail"></i><i class="shock"></i><i class="flash"></i></div>')
  }else if(winner>=0){
    const hp=players[1-winner].hp
    damage(winner,rush.power,true,'抢答重击')
    const loss=hp-players[1-winner].hp
    rushBanner('P'+(winner+1)+' 抢中！',loss?`P${2-winner} 失去 ${loss} 血`:'重击被完全格挡')
    updateHud()
  }else{
    rushBanner(rush.picks.includes(null)?'时间到':'双方抢错','无人得分')
    tone(330,.3,165)
  }
  const outcome=$('.rushBanner b').textContent
  const victor=clash?-1:winner
  const recap=parry?`P${rush.chaser+1} 追平成功 · 抵消重击`:outcome
  duel.rounds.push({en:word.en,zh:word.zh,title:rush.title,winner:victor,times:rush.times,outcome,recap})
  highlight(victor,rush.title+' · '+word.en+' · '+recap)
  rushReport=duel.rounds.map(r=>`<span>${r.en} · ${r.zh}　${r.recap}</span>`).join('　')
  trackDuel()
}
function tickRush(now){
  if(now>=rush.until){
    if(rush.stage==='ready') openRush()
    else if(rush.stage==='open') finishRush()
    else{
      $('.rules').textContent=rush.rules
      rush=null
      for(const banner of $$('.rushBanner'))banner.replaceChildren()
      for(const clash of $$('.clash'))clash.remove()
      $('.battle').classList.remove('rushing')
      if(players.some(p=>!p.hp)) return knockout()
      // 已结算的普通题换新，未作答的保留原题与剩余时间。
      players.forEach(p=>{
        if(p.lock){p.lock=0;newQuestion(p)}
        speak(p)
      })
      $('.boards').innerHTML=players.map(station).join('')
      updateHud()
      return
    }
  }
  if(rush.stage==='open'){
    if(rush.chasing)return updateChase(now)
    const left=Math.max(0,Math.min(rushMs,rush.until-now))
    $$('.seconds').forEach((el,i)=>{if(rush.picks[i]===null)showTimer(el,left,rushMs)})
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
function addWard(p,value){
  p.ward=Math.max(p.ward,value)
  p.wardTime=4000
  tone(520,.32,1340)
}
function beginSkills(dt){
  // 双方先按同一份血量判断反击，再应用恢复与屏障。所有时长只消耗普通对战时间。
  const health=players.map(p=>p.hp)
  players.forEach((p,i)=>{
    p.wardTime=Math.max(0,p.wardTime-dt)
    if(!p.wardTime) p.ward=0
    if(p.cast) p.cast.left-=dt
    if(!p.action) return
    p.energy=0
    if(p.action==='defend'){
      addWard(p,360)
      p.blocks++
      highlight(i,'开启屏障 · 360')
    }else{
      const skill=skillFor(i)
      const extra=(health[i]<health[1-i]?skill.comeback||0:0)+(skill.chain||0)*Math.min(p.combo,3)
      p.cast={left:skill.delay||800,power:skill.power+extra,parried:false}
      p.casts++
      if(skill.ward) addWard(p,skill.ice&&health[i]<=config.hp/2?skill.ice:skill.ward)
      if(skill.refund) p.energy=skill.refund
      if(skill.heal){
        const heal=Math.min(config.hp-p.hp,skill.heal)
        p.hp+=heal
        if(heal) float(i,'+'+heal)
      }
      tone(180,p.cast.left/1000,880)
    }
    p.action=null
  })
}
function landSkills(){
  players.forEach((p,i)=>{
    if(!p.cast||p.cast.left>0) return
    if(players[1-i].hp>0) hitTag(i,'special',hero(i)[2])
    damage(i,p.cast.power,true,hero(i)[2],skillFor(i).pierce,p.cast.parried)
    p.cast=null
  })
}
function tick(now){
  const dt=Math.max(0,now-last)
  last=now
  if(phase==='live'||phase==='skill') duel.ms+=dt
  if(phase==='ko'){
    skillTime-=dt
    if(skillTime<=0){end();return}
  }else if(phase==='skill'){
    skillTime-=dt
    if(skillTime<=0){
      $('.overlay').innerHTML=''
      players.forEach((p,i)=>{
        if(p.energy===3){damage(i,300,true,hero(i)[2]);p.energy=0}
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
      $('.overlay').setAttribute('data-count',label)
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
    if(tactical()) beginSkills(dt)
    players.forEach((p,i)=>{
      if(p.lock>0){
        p.lock=Math.max(0,p.lock-dt)
        if(!p.lock){
          newQuestion(p)
          speak(p)
          $$('.board')[i].outerHTML=card(p,i)
        }
      }else{
        p.elapsed+=dt
        if(config.seconds){
          p.time=Math.max(0,p.time-dt)
          if(!p.time && p.pick===null) p.pick=-1
        }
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
    const low=players.map(p=>p.hp<=config.hp*.35)
    // 双方按同一帧初血差判断，先回复再处理本帧的普通攻击，避免先手偏差。
    const recovered=players.map((p,i)=>!p.lock&&p.pick===p.correct&&comebackReady(i))
    recovered.forEach((ok,i)=>{if(ok)rally(i)})
    players.forEach((p,i)=>{if(!p.lock && p.pick!==null) resolve(i,low[i],recovered[i])})
    if(tactical()) landSkills()
    updateHud()
    const full=players.some(p=>p.energy===3)
    if(full&&!tactical()){
      phase='skill'
      skillTime=1080
      chargeSound()
      showScene(players.map((p,i)=>p.energy===3?
        `<div class="burst ${sides[i]}" style="--accent:${hero(i)[3]}">${sprite(heroId(i))}<div><small>P${i+1} / ${hero(i)[1]}　 +300</small>${hero(i)[2]}</div></div>`:'').join(''))
    }else if(players.some(p=>!p.hp)) knockout()
    else if(nextRush(full)) prepareRush()
  }
  if(phase==='live'||phase==='skill'||phase==='ko') trackDuel()
  mixMusic(dt)
  frame=requestAnimationFrame(tick)
}
function hud(i){
  return `<div class="status ${sides[i]}"><div class="line"><b>P${i+1}　${coaching(i)?'让分 · ':''}${playerName(i)}</b><span class="hp"></span></div><div class="track"><div></div></div><div class="line"><strong></strong><em></em></div></div>`
}
const canGuard=p=>!p.guardUsed && p.hp>0 && p.hp<=config.hp*.35
function updateSkills(p,i){
  const station=$$('.station')[i]
  const ready=p.energy===3&&!p.cast
  station.classList.toggle('ready',ready)
  for(const button of station.querySelectorAll('[data-action]')){
    if(button.disabled===ready) button.disabled=!ready
  }
  const enemy=players[1-i].cast
  const signal=station.querySelector('.signal')
  const text=enemy?(enemy.parried?'已反制':finalDuel?'答对反制':'大招来袭')+' '+(Math.ceil(enemy.left/100)/10).toFixed(1)+'s':
    p.cast?hero(i)[2]+' 蓄力':ready?'满能量':''
  if(signal.textContent!==text) signal.textContent=text
  station.classList.toggle('incoming',!!enemy&&!enemy.parried)
  station.classList.toggle('casting',!!p.cast)
}
function updateHud(){
  if(!solo()&&!finalDuel&&players.every(p=>p.hp>0&&p.hp<=config.hp*.35)){
    finalDuel=true
    duel.final=true
    highlight(-1,'双方残血 · 进入决胜')
    $('.battle').classList.add('finalDuel')
    const hint=tactical()?'决胜 · 敌方蓄力时答对普通题，本次大招减伤 150':'决胜 · 抓住最后一击！'
    if(rush) rush.rules=hint
    else $('.rules').textContent=hint
    if(soundReady()){
      soundLayer('triangle',110,65,.38,.13)
      soundLayer('triangle',165,82,.48,.12,.18)
    }
  }
  if(tactical()&&!rush){
    const left=(finalDuel?4:rushTarget())-duel.normalHits
    const hint=!duel.rounds.length||duel.rounds.length>=rushLimit()?'':left>0?'再答对 '+left+' 题抢答':'抢答就绪'
    for(const meter of $$('.rushMeter'))if(meter.textContent!==hint)meter.textContent=hint
  }
  if(tactical()&&!rush)players.forEach(updateSkills)
  for(const stage of $$('.stadium')){
    const racers=stage.querySelectorAll('.racer')
    stage.querySelectorAll('.status').forEach((el,i)=>{
      const p=players[i], text=p.hp+' / '+config.hp
      if(el.querySelector('.hp').textContent!==text){
        el.querySelector('.hp').textContent=text
        el.querySelector('.track div').style.width=(100*p.hp/config.hp)+'%'
      }
      const racer=racers[i], label=racer.querySelector('.guardLabel')
      const guardText=p.ward?'屏障 '+p.ward+' · '+Math.ceil(p.wardTime/1000)+'s':
        !rush&&comebackReady(i)?'答对回血 '+rallyHealth():p.guard?'护盾 · 减伤 150':!rush&&canGuard(p)?'答对开启护盾':''
      if(label.textContent!==guardText){
        label.textContent=guardText
        racer.classList.toggle('shielded',p.guard||p.ward>0)
      }
      el.classList.toggle('critical',p.hp<=config.hp*.35)
      const charge='◆'.repeat(p.energy)+'◇'.repeat(3-p.energy)
      if(el.querySelector('strong').textContent!==charge) el.querySelector('strong').textContent=charge
      const combo='COMBO × '+p.combo
      if(el.querySelector('em').textContent!==combo) el.querySelector('em').textContent=combo
    })
  }
}
function damage(i,value,ultimate=false,source='',pierce=0,parried=false){
  const other=players[1-i]
  if(other.hp<=0) return
  if(coaching(i)) value=Math.round(value*.7)
  // 先结算决胜反制，再扣限时屏障，最后使用一次性残血护盾。
  let blocked=parried?Math.min(value,150):0
  // 破防会先消耗对应的防护量，不能把它留给下一次攻击。
  const shattered=Math.min(other.ward,pierce)
  other.ward-=shattered
  pierce-=shattered
  const absorbed=Math.min(other.ward,value-blocked)
  other.ward-=absorbed
  blocked+=absorbed
  if(other.guard&&value>blocked){
    blocked+=Math.min(150-pierce,value-blocked)
    other.guard=false
  }
  const amount=Math.min(other.hp,value-blocked)
  other.hp-=amount
  players[i].damage+=amount
  if(!other.hp){players[i].finish=source+' · '+amount;highlight(i,'终结 · '+players[i].finish)}
  else if(ultimate&&source!=='抢答重击') highlight(i,source+' · 伤害 '+amount+(blocked?' · 格挡 '+blocked:''))
  if(blocked) players[1-i].absorbed=(players[1-i].absorbed||0)+blocked
  const delay=reducedMotion.matches?0:105
  strikeSound(players[i].combo,ultimate,blocked,delay/1000)
  if(delay) strikeEffect(i,ultimate,blocked,delay)
  float(1-i,blocked?(amount?(parried?'反制':'格挡')+' · −'+amount:'完全格挡'):'−'+amount,delay,ultimate)
}
function strikeEffect(i,ultimate,blocked,delay,accent=hero(i)[3]){
  for(const field of $$('.racers'))animateStrike(field,i,ultimate,blocked,delay,accent)
}
function animateStrike(field,i,ultimate,blocked,delay,accent){
  const power=ultimate?4:Math.min(3,players[i].combo)
  const direction=i?-1:1
  const fighters=field.querySelectorAll('.racer')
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
  hit.style.setProperty('--accent',blocked?'#69f8ff':accent)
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
  field.append(hit)
}
function addIndicator(node){
  for(const field of $$('.racers')){
    const copy=node.cloneNode(true)
    copy.onanimationend=()=>copy.remove()
    field.append(copy)
  }
}
function float(i,text,delay=0,ultimate=false){
  const box=document.createElement('b')
  box.textContent=text
  box.className='points '+sides[i]+(text.includes('格挡')?' blocked':text.startsWith('+')?' healed':ultimate?' heavy':'')
  box.style.animationDelay=delay+'ms'
  addIndicator(box)
}
function hitTag(i,grade,text){
  const tag=document.createElement('b')
  tag.className='hitTag '+sides[i]+' '+grade
  tag.textContent=text
  tag.setAttribute('aria-hidden','true')
  for(const old of $$('.hitTag.'+sides[i]))old.remove()
  addIndicator(tag)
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
  const both=players.every(p=>!p.hp)
  const i=players[0].hp?0:1
  showScene(`<div class="ko">${both?'DOUBLE KO':'KO!'}<small>${both?'同帧终结 · 平局':'P'+(i+1)+' 终结一击 · '+players[i].finish}</small></div>`)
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
  const beforeXP=learningSummary().xp
  recordMatch()
  const gain=learningSummary().xp-beforeXP
  const awards=solo()?'':duelResult(winner)
  tone(360,.75,1080)
  page(`<div class="finish"><small>${winner<0?'DRAW':solo()&&winner===1?'DEFEAT':'VICTORY'}</small>
    <h1>${heading}</h1>
    ${series()?`<div class="seriesScore">P1　<b>${scoreText()}</b>　P2 <span>三局两胜</span></div>`:''}
    <p>${campaign()?`第 ${stage} / ${courses.length} 关 · ${config.name}`:config.play}　/　${config.topic}　/　${config.mode}</p>${campaign()?stageResult(winner):''}</div>
    <div class="replay">${action}
      ${!solo()&&(!series()||scores.includes(2))?'<button class="revenge" onclick="revenge()">交换英雄再战</button>':''}
      ${gain>0?`<span class="earnedXP">学习 +${gain} XP</span>`:''}</div>
    ${solo()?'':`<div class="matchRecap"><b>${config.battleMode}${tactical()&&config.coach?" · P"+config.coach+" 让分":""}</b> · ${rushReport}${winner>=0?'　/　P'+(winner+1)+' 终结 · '+players[winner].finish:''}</div>`}
    ${awards}<div class="duo results">${players.map((p,i)=>summary(p,i,winner)).join('')}</div>
    <div class="foot">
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
    ${i&&solo()?'':`<p class="highlights">闪答 ${p.fast}　·　回炉改对 ${p.corrected.size}${tactical()?'　·　大招 '+p.casts+'　·　屏障 '+p.blocks:''}</p>`}
    ${wrongList(p)}
  </section>`
}
home()
net.restore()
