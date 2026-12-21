const icons={
  bolt:'M14 2 4 14h7l-1 8 10-13h-7z',
  sound:'M11 4 5 9H2v6h3l6 5z M15 8q4 4 0 8 M18 5q7 7 0 14',
  mute:'M11 4 5 9H2v6h3l6 5z M16 9l6 6m0-6-6 6',
  expand:'M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6',
  back:'M20 12H4m7-7-7 7 7 7',
  next:'m6 5 7 7-7 7m8-14 7 7-7 7',
  book:'M12 6Q8 3 2 5v14q6-2 10 1 4-3 10-1V5q-6-2-10 1v14',
  bot:'M4 8h16v12H4z M12 8V3m-2 0h4M8 12v3m8-3v3M1 12v4m22-4v4',
  link:'M9 15l6-6 M7 9l4-4Q16 0 20 4T19 13l-2 2 M17 15l-4 4Q8 24 4 20T5 11l2-2',
  cup:'M6 3h12v6a6 6 0 0 1-12 0z M6 5H2q0 7 5 7m11-7h4q0 7-5 7m-5 3v5m-5 1h10',
  play:'M6 4l14 8L6 20z',
  shuffle:'M3 6h3c5 0 7 12 12 12h3m-3-3 3 3-3 3M3 18h3q2 0 4-3m4-6q2-3 4-3h3m-3-3 3 3-3 3',
  help:'M9 8a3 3 0 1 1 5 2c-2 1-2 2-2 4m0 3v.2M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0'
}
const icon=id=>`<svg aria-hidden="true" viewBox="0 0 24 24"><path d="${icons[id]}"/></svg>`
let muted=false, audio, soundMix, soundOutput, noiseBuffer, musicSource, musicGain
const battleMusic=new Audio('assets/battle.mp3')
battleMusic.loop=true
const musicVolume=.14
let musicLevel=musicVolume
battleMusic.volume=musicLevel
let musicEnabled=true

function syncMusic(){
  if(muted||!musicEnabled||document.hidden||!['count','live','skill','online'].includes(phase)){
    battleMusic.pause()
  }else{
    soundReady()
    if(battleMusic.paused) battleMusic.play().catch(()=>{})
  }
}
function setMusicVolume(value){
  musicLevel=value
  if(musicGain) musicGain.gain.setTargetAtTime(value,audio.currentTime,.008)
  else battleMusic.volume=value
}
function mixMusic(dt){
  if(battleMusic.paused) return
  const critical=players.some(p=>p.hp<=config.hp*.35)
  const rate=finalDuel?180/160:critical?170/160:1
  if(battleMusic.playbackRate!==rate) battleMusic.playbackRate=rate
  const reading=config.speak&&window.speechSynthesis?.speaking
  const answering=players.some(p=>p.lock>0)
  let target=musicVolume
  if(reading||answering) target=.035
  else if(phase==='skill') target=.045
  else if(phase==='count') target=.065
  const delta=target-musicLevel
  if(Math.abs(delta)>.001){
    const fade=delta<0?35:320
    setMusicVolume(musicLevel+delta*(1-Math.exp(-dt/fade)))
  }
}
function toggleMusic(el){
  musicEnabled=!musicEnabled
  el.setAttribute('aria-pressed',musicEnabled)
  el.textContent=musicEnabled?'配乐开':'配乐关'
}
function createSoundMix(context,output){
  // 双方普通攻击和手动大招可能同帧落地。为四次命中预留空间，低于 0.72 的信号保持原样。
  const mix=context.createGain()
  mix.gain.value=.25
  const limiter=context.createWaveShaper()
  const curve=new Float32Array(4097)
  for(let i=0;i<curve.length;i++){
    const x=(i-2048)/512
    curve[i]=Math.abs(x)<=.72?x:Math.sign(x)*(.72+.24*Math.tanh((Math.abs(x)-.72)/.24))
  }
  limiter.curve=curve
  mix.connect(limiter).connect(output)
  return mix
}
function soundReady(){
  const AudioEngine=window.AudioContext||window.webkitAudioContext
  if(muted||!AudioEngine) return false
  if(!audio){
    // iOS Safari 通过播放音频会话输出，避免静音模式吞掉合成音效。
    if(navigator.audioSession){
      try{navigator.audioSession.type='playback'}catch{}
    }
    audio=new AudioEngine()
    soundOutput=audio.createGain()
    soundOutput.connect(audio.destination)
    soundMix=createSoundMix(audio,soundOutput)
    // iOS 忽略媒体元素 volume。网址模式改用 Web Audio 控制配乐增益。
    // file 地址保留原生播放，兼容 Chrome 离线打开的跨源限制。
    if(location.protocol!=='file:'){
      musicGain=audio.createGain()
      musicGain.gain.value=musicLevel
      musicSource=audio.createMediaElementSource(battleMusic)
      musicSource.connect(musicGain).connect(soundMix)
      battleMusic.volume=1
    }
  }
  if(audio.state==='suspended'||audio.state==='interrupted') audio.resume().catch(()=>{})
  return true
}
function soundLayer(type,hz,finish,seconds,volume,delay=0,attack=.004){
  const start=audio.currentTime+delay
  const gain=audio.createGain()
  let source, frequency
  if(type==='noise'){
    if(!noiseBuffer){
      noiseBuffer=audio.createBuffer(1,audio.sampleRate,audio.sampleRate)
      const samples=noiseBuffer.getChannelData(0)
      for(let i=0;i<samples.length;i++) samples[i]=Math.random()*2-1
    }
    source=audio.createBufferSource()
    source.buffer=noiseBuffer
    const filter=audio.createBiquadFilter()
    filter.type='bandpass'
    frequency=filter.frequency
    source.connect(filter).connect(gain)
  }else{
    source=audio.createOscillator()
    source.type=type
    frequency=source.frequency
    source.connect(gain)
  }
  frequency.setValueAtTime(hz,start)
  frequency.exponentialRampToValueAtTime(finish,start+seconds)
  gain.gain.setValueAtTime(0,start)
  gain.gain.linearRampToValueAtTime(volume,start+attack)
  gain.gain.exponentialRampToValueAtTime(.0001,start+seconds)
  gain.connect(soundMix)
  source.start(start)
  source.stop(start+seconds)
}
function tone(hz=680,seconds=.1,finish=hz){
  if(soundReady()) soundLayer('sine',hz,finish,seconds,.07)
}
function duckMusic(){
  setMusicVolume(Math.min(musicLevel,.035))
}
function countdownSound(number){
  if(!soundReady()) return
  duckMusic()
  if(number){
    const note=[0,880,784,659][number]
    soundLayer('triangle',note,note,.18,.15)
    soundLayer('sine',150,70,.16,.18)
    soundLayer('noise',3500,1400,.055,.14)
  }else{
    soundLayer('sine',210,65,.32,.21)
    soundLayer('noise',2200,450,.18,.18)
    ;[523,659,784,1047].forEach((note,i)=>{
      soundLayer('triangle',note,note,.34,.1,i*.045)
    })
  }
}
function wrongSound(){
  if(!soundReady()) return
  duckMusic()
  soundLayer('noise',2400,380,.21,.23)
  soundLayer('sine',190,48,.33,.25)
  soundLayer('sawtooth',294,147,.18,.085)
  soundLayer('sawtooth',220,110,.23,.075,.11)
  soundLayer('triangle',165,82,.35,.14,.075)
}
function strikeSound(combo,ultimate,blocked,delay){
  if(!soundReady()) return
  duckMusic()
  const power=ultimate?4:Math.min(3,combo)
  soundLayer('noise',550,3200,.14,.13,0,.065)
  if(blocked){
    soundLayer('triangle',1450,1250,.3,.14,delay)
    soundLayer('sine',2110,2090,.42,.075,delay+.03)
    return
  }
  // 低频冲击和短噪声同拍，较高的音符在手机扬声器上突出连击。
  soundLayer('sine',205,ultimate?42:64,.22+.07*power,.17+.026*power,delay)
  soundLayer('triangle',460,190,.16,.12,delay)
  soundLayer('noise',2600,360,.12+.03*power,.24,delay)
  const note=[0,523,659,784,1047][power]
  soundLayer('triangle',note*1.35,note,.23,.12,delay+.015)
  soundLayer('sine',note*2,note*2,.21,.075,delay+.04)
  if(power>=2) soundLayer('sine',note*1.5,note*1.5,.23,.065,delay+.075)
  if(ultimate){
    soundLayer('noise',680,95,.72,.24,delay+.035)
    soundLayer('triangle',145,56,.54,.11,delay+.055)
  }
}
function chargeSound(){
  if(!soundReady()) return
  soundLayer('noise',280,3600,.85,.14,.18,.72)
  soundLayer('triangle',110,660,.84,.075,.19,.69)
  ;[392,523,659,784,1047].forEach((note,i)=>{
    soundLayer('sine',note,note,.24,.075,.22+i*.135)
  })
}
function toggleSound(el){
  muted=!muted
  if(soundOutput) soundOutput.gain.setTargetAtTime(muted?0:1,audio.currentTime,.006)
  if(muted) window.speechSynthesis?.cancel()
  el.innerHTML=icon(muted?'mute':'sound')
  el.setAttribute('aria-label',muted?'打开声音':'静音')
  tone()
  voiceNotice()
}
async function expand(){
  try{
    if(document.fullscreenElement) await document.exitFullscreen()
    else await document.documentElement.requestFullscreen()
  }catch{alert('当前浏览器不支持全屏，可使用浏览器的全屏菜单。')}
}
function toolsBar(){
  return `<div class="tools"><button aria-label="${muted?'打开声音':'静音'}" onclick="toggleSound(this)">${icon(muted?'mute':'sound')}</button><button aria-label="游戏规则" onclick="help()">${icon('help')}</button><button aria-label="切换全屏" onclick="expand()">${icon('expand')}</button></div>`
}
function help(){
  const dialog=document.createElement('dialog')
  dialog.className='panel help'
  dialog.innerHTML=`<h2>怎么玩</h2><p>按对应键或点选项作答，先把对方血量打到 0 就赢。</p>
  <p>左边用 A S D F，右边用 J K L 和分号。双人可同时操作。单人用左边。</p>
  <p>连对依次造成 100、150、220 点伤害。答错或超时会断连，还会让对手恢复 100 点血。</p>
  <p>血量降至 35% 或以下时，答对可激活护盾，下一次受击最多抵消 150 点伤害。每人每局一次。</p>
  <p>普通题答对亮一格，答错保留能量。经典对战和单人模式集满三格自动追加 300 伤害。按 Esc 可暂停。</p>
  <p>双人每局首次双方都亮两格时，限时 ${rushMs/1000} 秒抢同一题。每人一次，抢错对手还能答。先答对重击 ${rushDamage} 点，${clashMs} 毫秒内都答对则攻击抵消。抢答不改变连击、能量，也不回血。</p>
  <p><b>战术对战</b>　若有人先满三格，立即触发首次抢答。之后双方每累计答对 8 道普通题（短局 6 道，决胜 4 道）再抢答，重击 220。短局和标准局最多 2 次，长局 3 次。后续抢答中，落后至少四分之一时，对手抢中后还有 0.8 秒答对抵消，最晚到本题结束。平时满能量后可保留或出招。P1 用 Q 放大招、W 开屏障，P2 用 U、I，也可点题板下方按钮。屏障 4 秒内最多吸收 360 伤害。回炉改对每词首次多打 40。</p>
  <p>战术对战中，落后达到总血量的 25% 时答对普通题，回复总血量的 15%（上限 300），每人一次。双人双方血量均不高于 35% 时进入决胜。战术对战中，敌方蓄力时答对普通题可抵消本次大招的 150 伤害。</p>
  <button class="gold" onclick="this.closest('dialog').close()">知道了</button>`
  dialog.onclose=()=>dialog.remove()
  document.body.append(dialog)
  dialog.showModal()
}
function page(html,type='page'){
  cancelAnimationFrame(frame)
  phase='menu'
  syncMusic()
  window.speechSynthesis?.cancel()
  app.innerHTML=`<div class="${type}">${html}</div>`
  window.scrollTo(0,0)
}
function home(){
  config=freePlay
  page(`<header><div class="brand">${icon('bolt')} WORD <b>RUSH</b></div>${toolsBar()}</header>
  <div class="launch">
    <div class="logo"><div class="league">高 考 英 语　 ·　 词 汇 挑 战</div>
    <h1 data-title="单词擂台">单词擂台</h1>
    <div class="english"><i></i>WORD RUSH<i></i></div></div>
    <div class="actions"><button aria-label="双人对战" class="gold mainplay" onclick="setup('双人对战')"><span class="vs">VS</span>双人对战 ${icon('next')}</button>
    <div class="modes"><button onclick="setup('挑战电脑')">${icon('bot')}挑战电脑</button><button aria-label="单人闯关" onclick="routeMap()">${icon('cup')}单人闯关${totalStars()?`<span class="badge">★ ${totalStars()}</span>`:''}</button></div>
    <div class="homeLinks"><button class="library" onclick="net.open()">${icon('link')}同网联机</button><button class="library" onclick="library()">${icon('book')}高考词库 <span>${words.length} 词</span></button><button class="library" onclick="historyPage()">${icon('cup')}战绩</button></div></div>
  </div>
  <footer>${keys.map((row,i)=>`<div class="${sides[i]}"><b>P${i+1}</b>${row.map(k=>`<kbd>${k}</kbd>`).join('')}</div>`).join('<span>同屏对战 · 限时抢答</span>')}</footer>`,'home')
}
function heading(title,back){
  return `<header><button class="back" onclick="${back}">${icon('back')}返回</button><h1>${title}</h1>${toolsBar()}</header>`
}
function choices(field,options){
  return `<div class="choices">${options.map(([v,label])=>`<button data-field="${field}" data-v="${v}" aria-pressed="${config[field]===v}">${label}</button>`).join('')}</div>`
}
function setup(play=config.play){
  config.play=play
  stage=1
  const categories=[...studyGroups.keys()].filter(t=>t!==bands[3])
  page(`${heading(play+' · 备战','home()')}
    <div class="setup duo">
    <section class="panel">
    ${!solo()?`<div class="modeSelect"><b>对战方式</b>${choices('battleMode',[['经典对战','经典对战'],['战术对战','战术对战']])}</div>
    <p>${tactical()?'三格手动放大招或开屏障。落后至少四分之一时，答对普通题回血 '+rallyHealth()+'，每人一次。':'三格自动放大招，所有英雄伤害相同。'}</p>`:''}
    ${tactical()?`<div class="modeSelect"><b>陪练让分</b>${choices('coach',[[0,'关闭'],[1,'P1 让分'],[2,'P2 让分']])}</div>
    <p>${config.coach?'P'+config.coach+' 的全部攻击降至 70%，适合陪练。':'实力悬殊时，可让较强的一方降低攻击力。'}</p>`:''}
    <h2>高考词汇</h2>
    ${choices('topic',categories.map(t=>[t,(t==='全部'?'全部主题':t)+'<span>'+studyGroups.get(t).length+' 词</span>']))}
    <p>按主题或课标选词，全部含 12 个拓展词。</p>
    ${!solo()?'<h3>赛制</h3>'+choices('wins',[[1,'一局定胜负'],[2,'三局两胜']])+'<p>'+(series()?'先赢两局拿下系列赛，平局加赛。':'一局分胜负，赛后可以立即再战。')+'</p>':''}
    ${play==='挑战电脑'?'<h3>电脑难度</h3>'+choices('difficulty',[[1,'入门'],[2,'标准'],[3,'高手']]):''}
    </section>
    <section class="panel"><h2>对战规则</h2>
    <h3>题型</h3>${choices('mode',['英选中','中选英','看图','混合'].map(x=>[x,x]))}
    <p>${pictureNote(config.topic,config.mode)}${solo()?'答对即可攻击。':`双方同为两格${tactical()?'或一方先满三格':''}时，抢答同一题（限 ${rushMs/1000} 秒）。${tactical()?'双方再答对 '+rushTarget()+' 题可再抢，每局最多 '+rushLimit()+' 次。':'每局一次。'}`}</p>
    <h3>对局长度</h3>${choices('hp',[[1200,'短局'],[2000,'标准'],[3000,'长局']])}
    <h3>${solo()?'每题':'普通题'}时间</h3>${choices('seconds',[5,8,10,15,0].map(n=>[n,n?n+' 秒':'不限时']))}
    <h3>出题偏好</h3>${choices('priority',['均衡洗牌','复习优先'].map(t=>[t,t]))}
    <p>${config.priority==='复习优先'?'前几题穿插本机错词、到期词和生词。':'每局重新打乱题序，错词在局内回炉。'}</p>
    <h3>英文读词</h3>${choices('speak',[[false,'关'],[true,'开']])}
    <p id="voice"></p></section></div>
    <div class="foot"><button class="gold next" onclick="selectHeroes()">选择英雄 ${icon('next')}</button></div>`)
  $$('.choices button').forEach(el=>el.onclick=()=>{
    const {field,v}=el.dataset
    config[field]=field==='speak'?v==='true':typeof config[field]==='number'?Number(v):v
    const y=scrollY
    setup()
    window.scrollTo(0,y)
  })
  voiceNotice()
}
function voiceNotice(){
  const notice=document.getElementById('voice')
  if(notice) notice.textContent=!config.speak?'':muted?'当前已静音':!englishVoice()?'当前浏览器没有可用的英文语音':'只朗读英文题干，避免泄露答案。'
}
function englishVoice(){return window.speechSynthesis?.getVoices().find(v=>v.lang.startsWith('en'))}
window.speechSynthesis?.addEventListener('voiceschanged',voiceNotice)
function speak(p){
  if(solo()&&p===players[1])return
  if(!config.speak||muted||p.mode==='中选英'||!englishVoice())return
  const u=new SpeechSynthesisUtterance(p.word.en)
  u.voice=englishVoice()
  u.lang=u.voice.lang
  speechSynthesis.speak(u)
}
function heroPanel(i){
  if(i&&campaign())return `<section class="panel team right boss">
    <div class="heroIntro"><div><small>${stage===courses.length?'BOSS':'STAGE 0'+stage} / 守关者</small><h2>${hero(1)[0]}</h2><em>${hero(1)[1]}</em><p>${icon('bolt')}${hero(1)[2]}</p></div>${sprite(config.rival)}</div>
    <h3>第 ${stage} 关 · ${config.name}</h3>
    <p>${config.topic==='全部'?'全部主题':config.topic} · ${config.mode} · ${config.seconds} 秒 / 题 · ${config.hp} HP</p>
    <p>挑战三星　获胜 · 正确率 ≥80% · ${goalText(config)}</p>
    </section>`
  return `<section class="panel team ${sides[i]}">
    <div class="heroIntro"><div><small>P${i+1} / ${i&&config.play!=='双人对战'?'电脑':'玩家'}</small><h2>${hero(i)[0]}</h2>
    <em>${hero(i)[1]}</em><p>${icon('bolt')}${hero(i)[2]}</p></div>${sprite(picks[i])}</div>
    ${tactical()?`<div class="skillInfo"><b>${skillFor(i).description}</b><span>${skillKeys[i][0]} 大招 · 蓄力 ${(skillFor(i).delay||800)/1000} 秒　 /　${skillKeys[i][1]} 屏障 · 4 秒抵挡 360</span></div>`:''}
    <div class="roster">${heroes.map(([name],j)=>`<button aria-pressed="${picks[i]===j}" onclick="pick(${i},${j})">${sprite(j)}${name}</button>`).join('')}</div>
    <div class="name"><input ${i&&solo()?'disabled':''} maxlength="8" aria-label="P${i+1} 昵称" placeholder="昵称（选填）" value="${i&&solo()?'电脑':escapeText(names[i])}" oninput="names[${i}]=this.value"><button onclick="pick(${i},(picks[${i}]+1+Math.floor(Math.random()*(heroes.length-1)))%heroes.length)">${icon('shuffle')}随机</button></div>
  </section>`
}
function pick(i,id){picks[i]=id;$$('.team')[i].outerHTML=heroPanel(i)}
function selectHeroes(){
  page(`${heading('选择英雄',campaign()?'routeMap()':'setup()')}<div class="duo heroes">${heroPanel(0)}${heroPanel(1)}</div><div class="foot"><button class="gold next" onclick="newMatch()">开战 ${icon('next')}</button></div>`)
}

