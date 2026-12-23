const keys = [['A','S','D','F'],['J','K','L',';']]
const sides = ['left','right']
const questionModes=['英译中','中译英']
const freePlay = {topic:'全部词汇',mode:'英译中',hp:1200,seconds:10,speak:false,play:'双人对战',difficulty:2,wins:1,battleMode:'经典对战',coach:0,priority:'均衡洗牌'}
let config=freePlay
let stage=1
const scores=[0,0]
const series=()=>!solo()&&config.wins===2
const scoreText=()=>scores.join(' : ')
const solo=()=>config.play!=='双人对战'
const tactical=()=>!solo()&&config.battleMode==='战术对战'
const coaching=i=>tactical()&&config.coach===i+1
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
    player.deck = learningDeck(player)
    if(player.deck.at(-1)===player.word) player.deck.unshift(player.deck.pop())
  }
  const due=player.retry.findIndex(item=>item.after<=player.total)
  player.review=due>=0
  Object.assign(player,questionFor(player.review ? player.retry.splice(due,1)[0].word : player.deck.pop()))
  player.time = config.seconds*1000
  player.elapsed=0
  if(solo() && player===players[1]) player.think=3900-850*level()+Math.random()*850
  player.pick = null
}
// 速度只影响表现。中译英要扫读四个英文选项，长词多给一点时间。
function quickLimit(q){
  const letters=q.mode==='中译英'?q.options.join('').length:q.word.en.length
  const base=q.mode==='中译英'?1250:1150
  return base+Math.min(1100,letters*(q.mode==='中译英'?25:55))
}
// 近义项、大小写变体和同形词不互作选项。始终给足 4 个可辨识的选择。
const confusable=[
  'method approach way means','advise suggest','achieve attain','aid help favour',
  'improve enhance boost promote','mistake error fault wrong','shut close','ill sick',
  'smart intelligent clever brilliant','begin start launch','big huge enormous large massive vast','kind type sort',
  'talk speak say tell chat','world earth globe','film movie','learn study',
  'child kid','job work career occupation profession','reach arrive get','like enjoy love prefer',
  'excellent superb wonderful great good fantastic awesome','visit travel tour journey trip','phone telephone mobile_phone','swim swimming',
  'soccer football','fast rapid quick','immediately instant','opportunity chance',
  'place site position location spot','road way street path','accept receive get obtain gain acquire','so thus therefore hence',
  'finish end complete','act action','problem question issue','difficult hard tough',
  'happy glad delighted merry','fear afraid frightened','beautiful lovely pretty cute adorable','price cost fee expense',
  'permit allow','rather quite very','live life living','coach train practice exercise',
  'decide determine decision','anger mad angry','garbage rubbish waste','contest competition game match',
  'discuss discussion','protect preserve conservation','little small tiny','not no',
  'arrangement arrange','aware realise','win beat defeat victory','buy purchase',
  'assess evaluate judge','useful helpful','rule principle','common usual ordinary regular normal',
  'damage harm hurt injury','happy satisfied delighted','effect affect influence impact','area region district',
  'increase rise improve raise','forest wood tree','remember memory recall remind','somebody someone',
  'anybody anyone','everybody everyone','must should ought_to','old ancient former',
  'stay remain','academic school','why reason cause','present gift',
  'meet meeting','convenient comfortable','intention aim purpose goal target objective','safety security',
  'opinion view idea','year annual','water rain sea lake ocean river','boat ship',
  'medicine drug pill tablet','impossible possible','driver drive','rescue save',
  'city town urban','nation state country','danger risk','economic economy',
  'strength power energy force','loud aloud','funny fun comic','share exchange',
  'study research','actor actress','create make produce','real true correct right',
  'beautiful beauty','physical body','change vary turn','answer reply response respond',
  'medical medicine','result consequence outcome','student pupil','rock stone',
  'reject refuse deny','eventually finally','wide broad','mind brain',
  'listen hear','discover find','teenager youth young','attention focus',
  'pick choose select','expect hope wish','train railway','cloth clothes dress',
  'time period','solve resolve','try attempt','price value',
  'because due_to since','finish complete achieve','birthday birth','pay spend cost',
  'become turn get','nearly almost about','famous popular','clinic hospital',
  'meet encounter','reason cause excuse','justice fair','strong solid firm',
  'watch see look observe','first initial','continue proceed keep','leave go exit',
  'experience experiment','hold carry take','close near nearby','news message information',
  'exam test','happy lucky','animal creature','book novel',
  'marathon race','own have','talk conversation chat','safe secure',
  'car vehicle','a the','during while','clothes cloth shirt',
  'return back','stand set','collect gather','first primary',
  'shake wave','mean means meaning','tool instrument equipment','change exchange',
  'amount quantity number','earth soil','anyhow anyway','fair equal',
  'friend friendly','eye sight vision','fault blame','advice suggestion tip',
  'novel fiction','plane aeroplane aircraft jet','cab taxi','truck lorry','baggage luggage',
  'ping-pong table_tennis','sunlight sunshine','salesgirl saleswoman','human human_being person',
  'assist help aid assistance','abundant plentiful','exact precise accurate','electric electrical',
  'frighten scare terrify','appreciation gratitude','cheerful happy delighted pleased joyful',
  'mad foolish silly stupid','weakness drawback disadvantage shortcoming','apparent obvious evident',
  'homeland motherland','lately recently','construct build','ought ought_to should',
  'freeway highway','supper dinner','swap exchange','sickness illness disease','hardworking diligent',
  'complain complaint','important importance significance','organise organization','practice exercise drill',
  'spokesman spokeswoman speaker','instruct teach','quarrel argument dispute','wealthy rich',
  'translator interpreter','flame fire','consume eat','entire whole','tasty delicious','cautious careful',
  'able capable','achieve accomplish complete finish','accumulate collect gather','powerful strong'
].map(group=>new Set(group.split(' ').map(w=>w.replaceAll('_',' '))))
function distractors(w,field,bank){
  const picks=new Set(),similar=confusable.filter(g=>g.has(w.en))
  const gloss=w.zh.split('（')[0]
  function consider(other){
    const candidate=other[field]
    if(!candidate||candidate===w[field]||w.en.toLowerCase()===other.en.toLowerCase())return
    const label=other.zh.split('（')[0]
    if(label===gloss||similar.some(g=>g.has(other.en)))return
    if((label.length>=2&&gloss.includes(label))||(gloss.length>=2&&label.includes(gloss)))return
    picks.add(candidate)
  }
  for(let i=0;i<30&&picks.size<3;i++)consider(bank[Math.floor(Math.random()*bank.length)])
  if(picks.size<3)for(const x of words){
    consider(x)
    if(picks.size===3)break
  }
  return [...picks]
}
function questionFor(w){
  const mode=config.mode
  const field=mode==='中译英'?'en':'zh'
  const options=distractors(w,field,pool)
  const choices=shuffled([...options,w[field]])
  return {word:w,mode,options:choices,correct:choices.indexOf(w[field]),prompt:mode==='中译英'?w.zh:w.en}
}
function sharedQuestion(){
  const candidates=shuffled(pool.filter(w=>players.every(p=>p.word!==w)))
  const decks=players.map(p=>new Set(p.deck))
  const fresh=candidates.filter(w=>decks.every(deck=>deck.has(w)))
  const list=fresh.length?fresh:candidates
  const word=list[0]
  for(const p of players) p.deck=p.deck.filter(w=>w!==word)
  return questionFor(word)
}
function card(player,i) {
  return `<section class="board ${sides[i]}"><div class="meta"><span>${i&&solo()?'电脑':'P'+(i+1)} · ${player.mode} ${player.review?'· 错词回炉':''}</span><b class="signal"></b><span class="seconds"></span></div>
    <div class="question ${player.prompt.length>11?'long':''}">${player.prompt}</div>
    <div class="answers">${player.options.map((v,j)=>
      `<button ${i&&solo()?'disabled':''} data-side="${i}" data-option="${j}"><kbd>${keys[i][j]}</kbd>${v}</button>`).join('')}</div>
    <div class="feedback"></div></section>`
}
const heroes = [
  ['赤羽','EMBER','流火飞羽','#ff643b'],
  ['澜影','AZURE','潮汐回旋','#338bff'],
  ['青芽','CLOVER','疾风穿林','#23db9c'],
  ['夜律','ECHO','音浪脉冲','#9553ff'],
  ['星桃','NOVA','繁星闪耀','#fa549e'],
  ['闪驰','BOLT','极光冲刺','#ffb31a'],
  ['霜凌','FROST','冰晶回护','#63e6ff'],
  ['烈阳','SOL','烈日连拳','#ff7435'],
  ['弦月','LUNA','弧月回旋','#a08cff']
]
const skillKeys=[['Q','W'],['U','I']]
const skills=[
  {power:350,description:'爆发 · 重击 350'},
  {power:260,ward:120,description:'守护 · 重击 260，获得 120 屏障'},
  {power:240,heal:120,description:'恢复 · 重击 240，回复 120 血'},
  {power:280,comeback:110,description:'反击 · 重击 280，血量落后时打 390'},
  {power:300,pierce:150,description:'破防 · 重击 300，穿透最多 150 防护'},
  {power:300,delay:300,description:'急袭 · 重击 300，蓄力只需 0.3 秒'},
  {power:245,ward:70,ice:190,description:'冰甲 · 重击 245，屏障 70，半血及以下升至 190'},
  {power:255,chain:40,description:'连拳 · 重击 255，每连对一题多打 40，最高 375'},
  {power:230,refund:1,description:'回旋 · 重击 230，立即返还 1 格能量'}
]
const skillFor=i=>skills[heroId(i)]
const picks=[0,1], names=['','']
const heroId=i=>i===1&&campaign()?config.rival:picks[i]
const hero=i=>heroes[heroId(i)]
const sprite=id=>`<div class="sprite${id>=6?' challenger':''}" style="--x:${id%3*50}%;--y:${id>=3?100:0}%"></div>`
function escapeText(s){
  return s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
}
const playerName=i=>i&&solo()?'电脑 · '+hero(i)[0]:escapeText(names[i].trim())||hero(i)[0]

