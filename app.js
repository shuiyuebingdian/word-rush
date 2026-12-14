const app = document.querySelector('#app')
let pool, players, phase, frame, last, countdown, skillTime
const $ = s => app.querySelector(s)
const $$ = s => [...app.querySelectorAll(s)]
function start(){
  cancelAnimationFrame(frame)
  window.scrollTo(0,0)
  window.speechSynthesis?.cancel()
  tone(440,.28,920)
  pool = words.filter(w=>config.topic==='全部'||w.topic===config.topic)
  players = sides.map(()=>({deck:[],retry:[],misses:new Map(),log:[],hp:config.hp,combo:0,max:0,energy:0,total:0,hits:0,damage:0,lock:0}))
  players.forEach(newQuestion)
  app.innerHTML = `<div class="battle">
    <div class="stadium"><div class="hud">${hud(0)}<button class="pause" aria-label="暂停" onclick="pause()">Ⅱ</button>${hud(1)}</div>
    <div class="racers">${sides.map((s,i)=>`<div class="racer ${s}">${sprite(picks[i])}</div>`).join('')}</div></div>
    <div class="duo boards">${players.map(card).join('')}</div>
    <div class="rules">${campaign()?`第 ${stage} / 3 关　·　`:''}连对伤害 100 → 150 → 220　·　答错或超时给对方回血 100　·　答对 3 题自动放大招</div>
    <div class="overlay"></div></div>`
  phase='count'
  countdown=3000
  skillTime=0
  updateHud()
  $('.overlay').textContent='3'
  last=performance.now()
  frame=requestAnimationFrame(tick)
}
function submit(i,j){
  const player=players[i]
  if(phase!=='live'||player.pick!==null||(i===1&&solo())) return
  player.pick=j
}
app.addEventListener('click',e=>{
  const button=e.target.closest('[data-option]')
  if(button) submit(+button.dataset.side,+button.dataset.option)
})
document.addEventListener('keydown',e=>{
  if(e.repeat||e.ctrlKey||e.altKey||e.metaKey||e.target.matches?.('input,textarea')) return
  const code=e.code==='Semicolon'?';':e.code.replace(/^Key/,'')
  keys.forEach((row,i)=>{
    const j=row.indexOf(code)
    if(j>=0 && phase==='live'){e.preventDefault();submit(i,j)}
  })
})
function resolve(i){
  const p=players[i], ok=p.pick===p.correct
  p.total++
  p.log.push([p.word,ok])
  if(!ok){
    p.misses.set(p.word,false)
    p.retry.push({word:p.word,after:p.total+2})
  }else if(p.misses.has(p.word)) p.misses.set(p.word,true)
  p.lock=ok?560:1050
  const other=players[1-i]
  if(ok){
    tone(530,.2,980)
    p.hits++
    p.energy++
    $$('.racer')[i].animate([{translate:'0'},{translate:(i?'-':'')+'7vw -1vh'},{translate:'0'}],330)
    p.combo++
    p.max=Math.max(p.max,p.combo)
    damage(i,[100,150,220][Math.min(2,p.combo-1)])
  }else{
    tone(220,.26,82)
    p.combo=0
    const heal=Math.min(100,config.hp-other.hp)
    other.hp+=heal
    if(heal) float(1-i,'+'+heal)
  }
  const board=$$('.board')[i]
  board.querySelectorAll('button').forEach((b,j)=>{
    b.disabled=true
    if(j===p.correct) b.classList.add('good')
    else if(j===p.pick) b.classList.add('bad')
  })
  board.querySelector('.feedback').textContent=ok?'正确':(p.pick===-1?'超时':'答错')+' · '+p.word.en+' '+p.word.zh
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
        if(p.energy===3){damage(i,300);p.energy=0}
      })
      updateHud()
      phase='live'
      if(players.some(p=>!p.hp)) knockout()
    }
  }else if(phase==='count'){
    countdown-=dt
    const label=countdown>0?String(Math.ceil(countdown/1000)):''
    if($('.overlay').textContent!==label) $('.overlay').textContent=label
    if(countdown<=0){
      phase='live'
      tone(740,.22,1180)
      players.forEach(speak)
    }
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
      if(!p.lock && p.pick!==null) resolve(i)
      const time=config.seconds?Math.ceil(p.time/1000)+' s':'∞'
      const el=$$('.seconds')[i]
      if(el.textContent!==time) el.textContent=time
    })
    updateHud()
    if(players.some(p=>p.energy===3)){
      phase='skill'
      skillTime=1080
      tone(170,.85,1320)
      $('.overlay').innerHTML=players.map((p,i)=>p.energy===3?
        `<div class="burst ${sides[i]}" style="--accent:${hero(i)[3]}">${sprite(picks[i])}<div><small>P${i+1} / ${hero(i)[1]}　 +300</small>${hero(i)[2]}</div></div>`:'').join('')
    }else if(players.some(p=>!p.hp)) knockout()
  }
  frame=requestAnimationFrame(tick)
}
function hud(i){
  return `<div class="status ${sides[i]}"><div class="line"><b>P${i+1}　${playerName(i)}</b><span class="hp"></span></div><div class="track"><div></div></div><div class="line"><strong></strong><em></em></div></div>`
}
function updateHud(){
  $$('.status').forEach((el,i)=>{
    const p=players[i], text=p.hp+' / '+config.hp
    if(el.querySelector('.hp').textContent!==text){
      el.querySelector('.hp').textContent=text
      el.querySelector('.track div').style.width=(100*p.hp/config.hp)+'%'
    }
    const charge='◆'.repeat(p.energy)+'◇'.repeat(3-p.energy)
    if(el.querySelector('strong').textContent!==charge) el.querySelector('strong').textContent=charge
    const combo='COMBO × '+p.combo
    if(el.querySelector('em').textContent!==combo) el.querySelector('em').textContent=combo
  })
}
function damage(i,value){
  const other=players[1-i], amount=Math.min(other.hp,value)
  other.hp-=amount
  players[i].damage+=amount
  const target=$$('.racer')[1-i].querySelector('.sprite')
  target.animate([{filter:'brightness(2.6)',translate:'-8px'},{translate:'9px'},{translate:'-4px'},{filter:'brightness(1)',translate:'0'}],360)
  float(1-i,'−'+amount)
}
function float(i,text){
  const box=document.createElement('b')
  box.textContent=text
  box.className='points'
  box.onanimationend=()=>box.remove()
  $$('.racer')[i].append(box)
}
function pause(){
  if(phase==='paused'){
    phase='live'
    last=performance.now()
    $('.overlay').innerHTML=''
  }else if(phase==='live'){
    phase='paused'
    window.speechSynthesis?.cancel()
    $('.overlay').innerHTML='<div class="panel"><h2>对战暂停</h2><button aria-label="切换声音" onclick="toggleSound(this)">'+icon(muted?'mute':'sound')+'</button> <button class="gold" onclick="pause()">继续</button> <button onclick="start()">重新开始</button> <button onclick="home()">回首页</button></div>'
  }
}
document.addEventListener('keydown',e=>{if(e.code==='Escape'&&!e.repeat) pause()})
document.addEventListener('visibilitychange',()=>{if(document.hidden&&phase==='live') pause()})
function knockout(){
  phase='ko'
  skillTime=720
  window.speechSynthesis?.cancel()
  $('.overlay').innerHTML='<div class="ko">'+(players.every(p=>!p.hp)?'DOUBLE KO':'KO!')+'</div>'
}
function end(){
  const winner=players[0].hp===players[1].hp?-1:players[0].hp>0?0:1
  let action='<button class="gold next" onclick="start()">再来一局</button>'
  if(campaign()){
    if(winner!==0) action='<button class="gold next" onclick="start()">重试本关</button>'
    else if(stage<3) action='<button class="gold next" onclick="advance()">继续闯关</button>'
    else action='<button class="gold next" onclick="home()">完成闯关</button>'
  }
  recordMatch()
  tone(360,.75,1080)
  page(`<div class="finish"><small>${winner<0?'DRAW':'VICTORY'}</small>
    <h1>${winner<0?'精彩平局':'P'+(winner+1)+' · '+playerName(winner)+' 获胜！'}</h1>
    <p>${campaign()?`闯关进度 ${stage} / 3`:config.play}　/　${config.topic==='全部'?'全部主题':config.topic}　/　${config.mode}</p></div>
    <div class="duo results">${players.map((p,i)=>summary(p,i,winner)).join('')}</div>
    <div class="foot">${action}
    <button onclick="setup()">换人换词</button>${Object.values(historyBook).some(r=>r.miss)?'<button onclick="practice()">复习错词</button>':''}<button onclick="home()">回首页</button></div>`)
  phase='result'
}

function advance(){
  stage++
  picks[1]=(picks[1]+1)%heroes.length
  start()
}
function summary(p,i,winner){
  const accuracy=p.total?Math.round(100*p.hits/p.total):0
  return `<section class="panel result ${sides[i]} ${winner===i?'won':''}">
    <div class="who">${sprite(picks[i])}<div><small>P${i+1} ${winner===i?' / WIN':''}</small><h2>${playerName(i)}</h2></div>
    <div class="rate">${accuracy}%<span>正确率</span></div></div>
    <div class="stats">${[['答对',p.hits+' / '+p.total],['最高连击',p.max],['有效伤害',p.damage],['剩余血量',p.hp]].map(([s,n])=>`<div>${s}<strong>${n}</strong></div>`).join('')}</div>
    ${wrongList(p)}
  </section>`
}
home()
