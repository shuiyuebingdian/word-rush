const keys = [['A','S','D','F'],['J','K','L',';']]
const sides = ['left','right']
const freePlay = {topic:'全部',mode:'英选中',hp:1200,seconds:10,speak:false,play:'双人对战',difficulty:2,wins:1}
let config=freePlay
let stage=1
const scores=[0,0]
const series=()=>!solo()&&config.wins===2
const scoreText=()=>scores.join(' : ')
const solo=()=>config.play!=='双人对战'
const campaign=()=>config.play==='单人闯关'
const level=()=>config.difficulty
const shuffled = list => {
  const a = [...list]
  for(let i=a.length-1;i>0;i--){
    const j = Math.floor(Math.random()*(i+1))
    ;[a[i],a[j]] = [a[j],a[i]]
  }
  return a
}
function newQuestion(player) {
  if(!player.deck.length) {
    player.deck = shuffled(pool)
    if(config.mode==='看图') player.deck.sort((a,b)=>Number(!!a.icon)-Number(!!b.icon))
    if(player.deck.at(-1)===player.word) player.deck.unshift(player.deck.pop())
  }
  const due=player.retry.findIndex(item=>item.after<=player.total)
  player.review=due>=0
  Object.assign(player,questionFor(player.review ? player.retry.splice(due,1)[0].word : player.deck.pop()))
  player.time = config.seconds*1000
  if(solo() && player===players[1]) player.think=3900-850*level()+Math.random()*850
  player.pick = null
}
function questionFor(w){
  let mode = config.mode
  if(mode==='混合') mode = shuffled(['英选中','中选英','看图'])[0]
  if(mode==='看图' && !w.icon) mode = '英选中'
  const field = mode==='看图'?'icon':mode==='中选英'?'en':'zh'
  const others = shuffled(mode==='看图'?pictures:pool).filter(x=>x[field]!==w[field] && x.zh!==w.zh)
  const options = [...new Set(others.map(x=>x[field]))].slice(0,3)
  const choices=shuffled([...options,w[field]])
  return {word:w,mode,options:choices,correct:choices.indexOf(w[field]),prompt:mode==='中选英'?w.zh:w.en}
}
function sharedQuestion(){
  const candidates=shuffled(pool.filter(w=>players.every(p=>p.word!==w)))
  const fresh=candidates.filter(w=>players.every(p=>p.deck.includes(w)))
  const list=fresh.length?fresh:candidates
  const word=(config.mode==='看图'&&list.find(w=>w.icon))||list[0]
  for(const p of players) p.deck=p.deck.filter(w=>w!==word)
  return questionFor(word)
}
function card(player,i) {
  return `<section class="board ${sides[i]}"><div class="meta">${i&&solo()?'电脑':'P'+(i+1)} · ${player.mode} ${player.review?'· 错词回炉':''} <span class="seconds"></span></div>
    <div class="question ${player.prompt.length>11?'long':''}">${player.prompt}</div>
    <div class="answers ${player.mode==='看图'?'pictures':''}">${player.options.map((v,j)=>
      `<button ${i&&solo()?'disabled':''} data-side="${i}" data-option="${j}"><kbd>${keys[i][j]}</kbd>${v}</button>`).join('')}</div>
    <div class="feedback"></div></section>`
}
const heroes = [
  ['赤羽','EMBER','流火飞羽','#ff643b'],
  ['澜影','AZURE','潮汐回旋','#338bff'],
  ['青芽','CLOVER','疾风穿林','#23db9c'],
  ['夜律','ECHO','音浪脉冲','#9553ff'],
  ['星桃','NOVA','繁星闪耀','#fa549e'],
  ['闪驰','BOLT','极光冲刺','#ffb31a']
]
const picks=[0,1], names=['','']
const heroId=i=>i===1&&campaign()?config.rival:picks[i]
const hero=i=>heroes[heroId(i)]
const sprite=id=>`<div class="sprite" style="--x:${id%3*50}%;--y:${id>=3?100:0}%"></div>`
function escapeText(s){
  return s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
}
const playerName=i=>i&&solo()?'电脑 · '+hero(i)[0]:escapeText(names[i].trim())||hero(i)[0]

