// 同网联机独立于本机对战循环。由房间服务决定换题、倒计时、抢答结果。
const net=(()=>{
  const enabled=!!document.querySelector('meta[name="arena-lan"]')
  const key='word-rush-room-v1'
  let seat=null,state=null,selected=0,busy=false,timer,ends,display='',tickNote,screen=0
  function remember(value){
    try{if(value)sessionStorage.setItem(key,JSON.stringify(value));else sessionStorage.removeItem(key)}catch{}
  }
  function restore(){
    if(!enabled)return
    const invite=location.hash.match(/^#room=(\d{6})$/)?.[1]
    let current
    try{current=JSON.parse(sessionStorage.getItem(key))}catch{}
    if(current?.token&&(!invite||invite===current.code)){
      seat=current
      page(`<section class="panel online"><h2>正在重连…</h2><p class="netError"></p><button onclick="net.leave()">退出房间</button></section>`)
      poll(seat)
    }else if(invite)open(invite)
  }
  function open(invite=''){
    screen++
    selected=invite?1:0
    if(!enabled){
      page(`${heading('同网联机','home()')}<section class="panel online intro">
        <small>LOCAL ARENA　/　两台设备</small><h2>和身边的朋友抢同一道题</h2>
        <p>两台设备连同一个 Wi-Fi，电脑开房，手机扫码。每人只操作自己的屏幕。</p>
        <ol><li>在电脑解压完整版，双击 <b>Start-LAN.cmd</b>。主机需安装 Node.js 20 或更新版本。</li>
        <li>打开窗口里显示的本地网址，点「同网联机」，选英雄并创建房间。</li>
        <li>对方用手机相机扫码，或打开同一网址输入六位房间号。双方点准备即可开战。</li></ol>
        <p>当前入口可离线游玩。联机计分需要电脑运行房间服务，请只在可信网络使用。</p>
        <div class="foot"><button class="gold" onclick="setup('双人对战')">改玩同屏对战</button><button onclick="home()">回首页</button></div>
      </section>`)
      return
    }
    page(`${heading('同网联机','home()')}<section class="panel online">
      <small>ROOM　/　双设备抢答</small><h2>选一位出战英雄</h2>
      <div class="roster">${heroes.map(([name],i)=>`<button data-hero="${i}" aria-pressed="${i===selected}">${sprite(i)}${name}</button>`).join('')}</div>
      <p>每题 5 秒，先答对得 1 分，相差不到 120 毫秒则抵消。先到 5 分即胜，9 题后平分加赛至多 3 题。英雄仅影响外观。</p>
      <div class="roomOptions">
        <div><h3>我是房主</h3>
          <div class="roomFields"><select aria-label="联机词库" id="netTopic">${[...studyGroups.keys()].map(t=>`<option value="${t}">${t==='全部'?'全部主题':t}</option>`).join('')}</select>
          <select aria-label="联机题型" id="netMode"><option>英选中</option><option>中选英</option><option>混合</option><option>看图</option></select></div>
          <p id="pictureNote" aria-live="polite" hidden></p>
          <button class="${invite?'':'gold'}" id="createRoom">创建房间</button></div>
        <div><h3>朋友已开房</h3><input type="text" inputmode="numeric" maxlength="6" autocomplete="off" id="roomCode" placeholder="六位房间号" aria-label="六位房间号" value="${invite}">
          <button class="${invite?'gold':''}" id="joinRoom">加入房间</button></div>
      </div><p class="netError" role="alert"></p>
      <p>同一局域网内使用。只传本场对战数据，学习记录保留在各自设备。</p>
    </section>`)
    $$('.roster button').forEach(b=>b.onclick=()=>{
      selected=Number(b.dataset.hero)
      $$('.roster button').forEach(el=>el.setAttribute('aria-pressed',el===b))
    })
    $('#netTopic').onchange=$('#netMode').onchange=()=>{
      const message=pictureNote($('#netTopic').value,$('#netMode').value)
      $('#pictureNote').textContent=message
      $('#pictureNote').hidden=!message
    }
    $('#createRoom').onclick=()=>enter('create')
    $('#joinRoom').onclick=()=>enter('join')
    $('#roomCode').onkeydown=e=>{if(e.key==='Enter')enter('join')}
  }
  function error(text){const el=$('.netError');if(el)el.textContent=text}
  async function post(body){
    const controller=new AbortController()
    const stop=setTimeout(()=>controller.abort(),4500)
    try{
      const result=await fetch('/arena',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),signal:controller.signal})
      const data=await result.json()
      if(!result.ok)throw Object.assign(Error(data.error||'房间服务异常'),{invalid:result.status===400})
      return data
    }finally{clearTimeout(stop)}
  }
  async function enter(action){
    if($('#joinRoom').disabled)return
    const code=$('#roomCode').value.trim()
    if(action==='join'&&!/^\d{6}$/.test(code))return error('请输入六位房间号')
    const id=screen
    soundReady()
    $('#joinRoom').disabled=$('#createRoom').disabled=true
    try{
      const data=await post({action,code,topic:$('#netTopic').value,mode:$('#netMode').value,hero:selected})
      const created={token:data.token,code:data.code}
      if(id!==screen||!$('#joinRoom')){
        post({...created,action:'leave'}).catch(()=>{})
        return
      }
      seat=created
      remember(seat)
      history.replaceState(null,'',location.pathname)
      receive(data)
      poll(seat)
    }catch(e){
      if(id!==screen||!$('#joinRoom'))return
      error(e.invalid?e.message:'未能连接，请检查网络和房间服务。')
      $('#joinRoom').disabled=$('#createRoom').disabled=false
    }
  }
  function reset(){
    screen++
    clearInterval(timer)
    seat=state=null
    busy=false
    display=''
    remember(null)
    history.replaceState(null,'',location.pathname)
  }
  function leave(){
    if(seat)post({...seat,action:'leave'}).catch(()=>{})
    reset()
    home()
  }
  function closed(message){
    reset()
    page(`<section class="panel online intro"><h2>${escapeText(message)}</h2><p>未完成的对局不计入战绩。</p>
      <div class="foot"><button class="gold" onclick="net.open()">重新开房</button><button onclick="home()">回首页</button></div></section>`)
  }
  async function poll(current){
    while(seat===current){
      try{
        const data=await post({...current,action:'state',rev:state?.rev})
        if(seat!==current)return
        receive(data)
        error('')
      }catch(e){
        if(seat!==current)return
        if(e.invalid)return closed(e.message)
        error('网络中断，正在重连…')
        await new Promise(resolve=>setTimeout(resolve,800))
      }
    }
  }
  async function act(action,pick){
    if(!seat||!state||busy||state.paused)return
    if(action==='answer'&&(state.stage!=='question'||state.pick!==null))return
    const current=seat
    busy=true
    soundReady()
    try{
      const response=await post({...current,action,game:state.game,index:state.index,pick})
      if(current===seat)receive(response)
    }catch(e){
      if(current===seat)error(e.invalid?e.message:'提交失败，请重试')
    }finally{if(current===seat)busy=false}
  }
  const exitButton='<button class="netExit" onclick="net.leave()">退出房间</button>'
  function waiting(s){
    const mine=s.seats[s.side],invite=location.origin+'/#room='+s.code
    page(`<section class="panel online roomPanel"><small>${s.topic}　/　${s.mode}</small>
      <h2>房间号 <strong class="roomNumber">${s.code}</strong></h2>
      <div class="seats">${[0,1].map(i=>{
        const p=s.seats[i]
        return `<div class="${sides[i]}"><b>P${i+1}${s.side===i?' · 你':''}</b>
          ${p?sprite(p.hero)+'<strong>'+heroes[p.hero][0]+'</strong>':'<div class="vacant">?</div>'}
          <span>${!p?'等待加入':p.ready?'已准备':'待准备'}</span></div>`
      }).join('<em>VS</em>')}</div>
      ${s.seats.length<2?`<div class="invite"><img alt="扫码加入对战" src="/join.svg?room=${s.code}"><div>用另一台设备扫码加入<p>连接同一个 Wi-Fi，也可访问</p><b>${escapeText(invite)}</b></div></div>`:''}
      <p>${mine.ready?'等待对方准备…':'双方准备好后，3 秒倒计时开战。'}</p>
      <div class="foot"><button class="gold" onclick="net.ready()" ${mine.ready?'disabled':''}>${mine.ready?'已准备':'准备开战'}</button>${exitButton}</div><p class="netError" role="alert"></p></section>`)
  }
  function receive(s){
    if(!seat||s.rev<(state?.rev??0))return
    if(s.stage==='left')return closed('对方已退出或房间已关闭')
    const stamp=[s.game,s.index,s.stage,s.paused].join('/')
    const changed=display!==stamp
    const updated=s.rev!==state?.rev
    display=stamp
    state=s
    ends=performance.now()+s.remaining
    if(!changed&&!updated)return
    if(s.stage==='room')return waiting(s)
    if(s.stage==='result')return result(s)
    if(changed)renderBattle(s)
    if(s.stage==='question'&&!s.paused){
      const buttons=$$('.netBoard [data-answer]')
      for(const b of buttons){
        b.disabled=s.pick!==null
        b.classList.toggle('chosen',Number(b.dataset.answer)===s.pick)
      }
      $('.netHint').textContent=s.pick!==null?'已锁定 · 等对方作答':s.submitted[1-s.side]?'对方已锁定，你仍可答题':'每人一次 · 先答对得分'
    }
  }

  function renderBattle(s){
    clearInterval(timer)
    const q=s.question,round=s.round
    const label=s.paused?'等待重连':s.stage==='count'?'准备开战':s.index>9?'加赛 · '+(s.index-9):'第 '+s.index+' / 9 题'
    const audioButton=`<button class="netSound" aria-label="${muted?'打开声音':'静音'}" onclick="toggleSound(this);syncMusic()">${icon(muted?'mute':'sound')}</button>`
    page(`<div class="netTop">${exitButton}<b>${label}</b>${audioButton}</div>
      <div class="netStage"><div class="racers">${s.seats.map((p,i)=>`<div class="racer ${sides[i]}">${sprite(p.hero)}</div>`).join('')}</div>
      <div class="netScore">${s.seats.map((p,i)=>`<b class="${sides[i]}">P${i+1} · ${heroes[p.hero][0]}${i===s.side?'（你）':''}<strong>${s.score[i]}</strong></b>`).join('<em>VS</em>')}</div></div>
      ${s.paused?'<div class="netCount">对方暂时离线<p>比赛已暂停，等待重新连接…</p></div>':
        s.stage==='count'?'<div class="netCount">3</div>':
        `<section class="panel netBoard ${sides[s.side]}">
          <div class="meta"><b>${q.mode}　·　你是 P${s.side+1}</b><span class="netTimer"></span></div>
          <h2 class="question">${escapeText(q.prompt)}</h2>
          <div class="answers ${q.mode==='看图'?'pictures':''}">${q.options.map((option,j)=>
            `<button data-answer="${j}" ${round?'disabled':''} class="${round?(j===s.key?'good':j===s.pick?'bad':''):''}"><kbd>${keys[0][j]}</kbd>${escapeText(option)}</button>`).join('')}</div>
          <div class="netHint" aria-live="polite">${round?resultLabel(round)+'　·　'+round.en+' '+round.zh:''}</div>
        </section>`}
      <p class="netError" role="alert"></p>`,'page onlineBattle')
    if(s.paused)return
    phase='online'
    if(s.stage==='count'){
      battleMusic.currentTime=0
      battleMusic.playbackRate=1
      setMusicVolume(.065)
    }
    syncMusic()
    $$('.netBoard [data-answer]').forEach(b=>b.onclick=()=>act('answer',+b.dataset.answer))
    if(round){
      if(round.winner>=0){
        const i=round.winner
        strikeSound(2,true,false,.1)
        if(!reducedMotion.matches) strikeEffect(i,true,false,105,heroes[s.seats[i].hero][3])
        float(i,'+1',100,true)
      }else if(round.clash)tone(540,.22,1030)
      else wrongSound()
      const myTime=round.times[s.side]
      $('.netTimer').textContent=myTime===null?'未作答':(myTime/1000).toFixed(2)+' 秒'
      return
    }
    if(s.stage==='question'){setMusicVolume(.08);tone(640,.15,1240)}
    tickNote=null
    const count=()=>{
      const ms=Math.max(0,ends-performance.now())
      if(s.stage==='count'){
        const n=Math.max(1,Math.ceil(ms/1000))
        if(n!==tickNote){tickNote=n;$('.netCount').textContent=n;countdownSound(n)}
      }else if($('.netTimer')){
        $('.netTimer').textContent=(ms/1000).toFixed(1)+' s'
        $('.netTimer').classList.toggle('urgent',ms<1500)
      }
    }
    count()
    timer=setInterval(count,60)
  }
  const resultLabel=r=>r.clash?'攻击对撞':r.winner<0?'无人得分':'P'+(r.winner+1)+' 得分'
  function result(s){
    clearInterval(timer)
    const mine=s.side,won=s.winner===mine
    const stats=s.seats.map((p,i)=>({
      name:'P'+(i+1),hero:p.hero,hits:s.history.filter(r=>r.correct[i]).length,
      total:s.history.filter(r=>r.answered[i]).length,damage:s.score[i],hp:5-s.score[1-i],
      fast:0,casts:0,blocks:0,combo:0,gap:0,wonRush:s.score[i]
    }))
    const row={id:s.id,localSide:mine,at:Date.now(),winner:s.winner,sec:s.sec,mode:'联机对战',sides:stats,rushes:s.history.length,
      events:s.history.map(r=>({i:r.winner,sec:r.sec,label:r.en+' · '+r.zh+'　'+resultLabel(r)}))}
    if(!duels.some(d=>d.id===s.id)){
      for(const r of s.history){
        if(r.answered[mine]&&wordIndex.has(r.en))learn(wordIndex.get(r.en),r.correct[mine])
      }
      saveBook()
      storeDuel(row)
      tone(380,.52,won?1300:680)
    }
    page(`<section class="panel online roomPanel">
      <small>${s.sec} 秒　/　联机对战　/　P${mine+1}</small>
      <h2>${s.winner<0?'精彩平局':won?'你赢了！':'对方获胜'}</h2>
      <div class="scoreline">${s.score.join(' : ')}</div>
      <p>你答对 ${stats[mine].hits} / ${stats[mine].total}，抢中 ${s.score[mine]} 题。${saved&&duelSaved?'本机已记录战绩和你的作答。':'存储不可用，结果仅本次有效。'}</p>
      ${timeline(row)}
      <p>${s.seats[1-mine].ready?'对方发起了再战邀请！':'双方都选择再战即可开始下一局。'}</p>
      <div class="foot"><button class="gold" onclick="net.ready()" ${s.seats[mine].ready?'disabled':''}>${s.seats[mine].ready?'等待对方':'联机再战'}</button>
      ${exitButton}</div><p class="netError" role="alert"></p></section>`)
  }
  document.addEventListener('keydown',e=>{
    if(!seat||!state||state.stage!=='question'||e.repeat||e.altKey||e.ctrlKey||e.metaKey)return
    const j=keys[0].indexOf(e.code.replace(/^Key/,''))
    if(j>=0){e.preventDefault();act('answer',j)}
  })
  return {open,restore,leave,ready:()=>act('ready')}
})()
