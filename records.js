// 只在整局结束后写入本机。对战时长不含倒计时、暂停和 KO 演出。
let duel
function beginDuel(){
  duel={ms:0,gap:[0,0],events:[],rounds:[],normalHits:0,final:false}
}
function highlight(i,label){
  duel.events.push({sec:Math.floor(duel.ms/1000),i,label})
  if(duel.events.length>16) duel.events.shift()
}
function trackDuel(){
  players.forEach((p,i)=>{
    duel.gap[i]=Math.max(duel.gap[i],players[1-i].hp-p.hp)
  })
}
function comebackReady(i){
  return tactical()&&!players[i].rallied&&players[1-i].hp-players[i].hp>=config.hp/4
}
const rallyHealth=()=>Math.min(300,Math.round(config.hp*.15))
function rally(i){
  const p=players[i]
  p.rallied=true
  const amount=rallyHealth()
  p.hp+=amount
  float(i,'+'+amount)
  highlight(i,'逆风回击 · 回复 '+amount)
}
const rushLimit=()=>tactical()?(config.hp===3000?3:2):1
const rushTarget=()=>config.hp===1200?6:8
function nextRush(full){
  if(solo())return false
  if(!rushPlayed)return players.every(p=>p.energy===2)||full
  if(!tactical()||duel.rounds.length>=rushLimit()||players.some(p=>p.cast))return false
  return duel.normalHits>=rushTarget()||finalDuel&&duel.normalHits>=4
}

const recordKey='word-rush-duels-v1'
const recentLimit=100
let duels=[],duelSaved=true
function loadDuels(){
  try{
    const rows=JSON.parse(localStorage.getItem(recordKey)||'[]')
    if(!Array.isArray(rows)) return
    duels=rows.filter(r=>r&&Number.isFinite(r.at)&&Number.isFinite(r.sec)&&[-1,0,1].includes(r.winner)
      &&typeof r.mode==='string'&&Number.isInteger(r.rushes)&&Array.isArray(r.sides)&&r.sides.length===2
      &&r.sides.every(p=>p&&typeof p.name==='string'&&Number.isInteger(p.hero)&&heroes[p.hero]&&
        ['hits','total','damage','hp','casts','blocks','fast','combo','gap','wonRush'].every(k=>Number.isSafeInteger(p[k])&&p[k]>=0))
      &&Array.isArray(r.events)&&r.events.every(e=>e&&typeof e.label==='string'&&Number.isFinite(e.sec)&&[-1,0,1].includes(e.i))
    ).slice(0,recentLimit)
  }catch{duelSaved=false}
}
loadDuels()
function storeDuel(row){
  if(duelSaved)loadDuels()
  duels.unshift(row)
  duels.length=Math.min(duels.length,recentLimit)
  try{localStorage.setItem(recordKey,JSON.stringify(duels));duelSaved=true}catch{duelSaved=false}
}
function duelResult(winner){
  const row={at:Date.now(),mode:config.battleMode,coach:tactical()?config.coach:0,winner,sec:Math.round(duel.ms/1000),events:duel.events,
    rushes:duel.rounds.length,turnaround:winner>=0&&duel.gap[winner]>=config.hp/4,
    sides:players.map((p,i)=>({
      name:names[i].trim()||'P'+(i+1),hero:heroId(i),hits:p.hits,total:p.total,damage:p.damage,hp:p.hp,
      fast:p.fast,casts:p.casts,blocks:p.blocks,combo:p.max,gap:duel.gap[i],absorbed:p.absorbed||0,
      wonRush:duel.rounds.filter(r=>r.winner===i).length
    }))}
  storeDuel(row)
  const best=duel.rounds.filter(r=>r.winner>=0).sort((a,b)=>a.times[a.winner]-b.times[b.winner])[0]
  const badges=[]
  if(winner!==-1){
    const p=row.sides[winner]
    badges.push('MVP · P'+(winner+1)+'　'+p.damage+' 伤害')
    if(row.turnaround)badges.push('逆转 '+p.gap+' 血差')
    const rivalry=duels.filter(r=>sameMatch(row,r))
    if(rivalry.length>=2)badges.push('交锋 '+rivalry.filter(r=>r.winner===0).length+' : '+rivalry.filter(r=>r.winner===1).length)
    const run=streak(duels)
    const lastRun=streak(duels.slice(1))
    if(run.count>=2)badges.push(run.count+' 连胜')
    if(lastRun.count&&lastRun.side!==winner&&sameMatch(row,duels[1])){
      badges.push('P'+(winner+1)+' 扳回一局')
      if(lastRun.count>=2)badges.push('终结对手 '+lastRun.count+' 连胜')
    }
  }
  if(best)badges.push('最快抢答 P'+(best.winner+1)+' · '+(best.times[best.winner]/1000).toFixed(2)+' 秒')
  const shield=row.sides.map(p=>p.absorbed)
  if(Math.max(...shield)>0)badges.push('最佳防守 '+(shield[0]===shield[1]?'双方':'P'+(shield[0]>shield[1]?1:2))+' · 挡下 '+Math.max(...shield))
  return `<div class="awards"><span>${row.sec} 秒</span>${badges.map(x=>' <span>'+x+'</span>').join('')}</div>
    ${timeline(row)}${duelSaved?'':'<p>存储不可用，战绩仅本次有效。</p>'}`
}
function sameMatch(a,b){
  return !!b&&a.mode===b.mode&&a.coach===b.coach&&a.sides.every((p,i)=>p.name===b.sides[i].name)
}
function streak(rows){
  const side=rows[0]?.winner??-1
  let count=0
  if(side>=0)for(const row of rows){
    if(row.winner!==side||!sameMatch(row,rows[0])) break
    count++
  }
  return {side,count}
}
function timeline(row){
  return `<details class="timeline"><summary>关键时刻　·　${row.rushes} 次抢答</summary>
    ${row.events.map(e=>`<div><time>${e.sec}s</time><b class="${sides[e.i]||''}">${e.i<0?'双方':'P'+(e.i+1)}</b><span>${escapeText(e.label)}</span></div>`).join('')}</details>`
}
function revenge(){
  picks.reverse()
  newMatch()
}
function heroHistory(rows){
  const samples=rows.filter(r=>r.mode==='战术对战'&&!r.coach)
  if(!samples.length)return ''
  const stats=heroes.map((hero,i)=>({name:hero[0],i,total:0,wins:0,skills:0}))
  for(const r of samples)r.sides.forEach((p,i)=>{
    const h=stats[p.hero]
    h.total++
    if(r.winner===i)h.wins++
    h.skills+=p.casts+p.blocks
  })
  return `<details class="heroHistory"><summary>英雄战绩 · ${samples.length} 局战术对战</summary>
    <p>排除陪练让分。按出场人次统计，平局计入出场。小样本仅供参考。</p>
    <div>${stats.filter(h=>h.total).sort((a,b)=>b.total-a.total).map(h=>`<section>${sprite(h.i)}
      <div><b>${h.name}　${Math.round(100*h.wins/h.total)}%</b><br>${h.wins} 胜 / ${h.total} 场 · 出招 ${h.skills} 次</div></section>`).join('')}</div>
    </details>`
}
function historyPage(mode='全部'){
  const rows=duels.filter(r=>mode==='全部'||r.mode===mode)
  const labels=['全部','经典对战','战术对战','联机对战']
  const sum=f=>rows.reduce((s,r)=>s+f(r),0)
  const percent=(n,total=rows.length)=>total?Math.round(n*100/total)+'%':'—'
  const local=rows.filter(r=>r.mode!=='联机对战')
  const online=mode==='联机对战'
  const mine=rows.filter(r=>[0,1].includes(r.localSide))
  const mySum=f=>mine.reduce((s,r)=>s+f(r.sides[r.localSide]),0)
  const stats=[['完赛',rows.length+' 局'],['场均时长',rows.length?Math.round(sum(r=>r.sec)/rows.length)+' 秒':'—']]
  if(online){
    stats.push(['我的胜率',percent(mine.filter(r=>r.winner===r.localSide).length,mine.length)],
      ['我的正确率',percent(mySum(p=>p.hits),mySum(p=>p.total))])
  }else{
    stats.push(['同屏抢答',percent(local.filter(r=>r.rushes>0).length,local.length)],
      ['同屏逆转',percent(local.filter(r=>r.turnaround).length,local.length)])
  }
  const summary=[0,1].map(i=>{
    const wins=sum(r=>+(r.winner===i)),hits=sum(r=>r.sides[i].hits),total=sum(r=>r.sides[i].total)
    const skills=sum(r=>r.sides[i].casts+r.sides[i].blocks)
    return `<section class="sideStats ${sides[i]}"><strong>P${i+1}　${wins} 胜 · ${percent(wins)}</strong>
    <div>正确率 ${percent(hits,total)}　抢中 ${sum(r=>r.sides[i].wonRush)} 次${online?'':'　出招 '+skills+' 次'}</div></section>`
  }).join('')
  page(`${heading('对战记录','home()')}<section class="panel history">
    <div class="bookHead"><div><small>MATCH HISTORY</small><h2>本机最近 ${duels.length} 局</h2></div>
    <div class="choices">${labels.map(t=>`<button aria-pressed="${mode===t}" onclick="historyPage('${t}')">${t}</button>`).join('')}</div></div>
    <p>本机保留最近 ${recentLimit} 局。${online?'我的数据跟随本机座位，下方按 P1 / P2 分列。':'下方按 P1 / P2 分列。同屏逆转指曾落后总血量的 25% 并获胜，抢答触发率和逆转率只统计同屏局。'}</p>
    <div class="stats">${stats.map(([s,n])=>`<div>${s}<strong>${n}</strong></div>`).join('')}</div>
    <div class="duo">${summary}</div>${heroHistory(rows)}
    <div class="matchList">${rows.map(r=>`<article><small>${escapeText(r.mode)}${[0,1].includes(r.localSide)?' · 我是 P'+(r.localSide+1):''}${[1,2].includes(r.coach)?" · P"+r.coach+" 让分":""}　·　${new Date(r.at).toLocaleString('zh-CN',{hour12:false})}　·　${r.sec} 秒</small>
      <div class="recordRow">${r.sides.map((p,i)=>`<div class="${sides[i]}">${sprite(p.hero)}<div><b>${escapeText(p.name)}${r.winner===i?' · 胜':''}</b><br>${heroes[p.hero][0]} · 答对 ${p.hits}/${p.total}</div></div>`).join(`<em>${r.mode==='联机对战'?r.sides.map(p=>p.wonRush).join(' : '):r.winner<0?'平局':r.turnaround?'逆转':'VS'}</em>`)}</div>
      ${timeline(r)}</article>`).join('')||'<div class="emptyRecord">还没有这个模式的比赛，打完一局就会在这里看到战绩。</div>'}</div>
    <p>${duelSaved?'记录保存在此浏览器，仅含对战昵称、英雄及本场数据。':'存储不可用，战绩仅本次有效。'}</p>
    <div class="foot"><button class="gold" onclick="setup('双人对战')">双人对战</button><button onclick="home()">回首页</button></div>
  </section>`)
}
