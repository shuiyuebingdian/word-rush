const courses=[
  {name:'起跑线',topic:'学习与成长',mode:'英选中',seconds:15,hp:1200,difficulty:1,rival:2},
  {name:'云海寻踪',topic:'自然与环境',mode:'看图',seconds:10,hp:1200,difficulty:1,rival:1},
  {name:'心跳加速',topic:'情绪与健康',mode:'中选英',seconds:10,hp:1200,difficulty:2,rival:4},
  {name:'霓虹之城',topic:'科技与生活',mode:'混合',seconds:8,hp:2000,difficulty:2,rival:3},
  {name:'闪电接力',topic:'社会与交流',mode:'英选中',seconds:5,hp:2000,difficulty:2,rival:5},
  {name:'巅峰对决',topic:'全部',mode:'混合',seconds:8,hp:3000,difficulty:3,rival:0},
  {name:'霜桥试炼',topic:'高中必修',mode:'英选中',seconds:8,hp:2000,difficulty:2,rival:6,fastGoal:4},
  {name:'烈日拳馆',topic:'选择性必修',mode:'中选英',seconds:8,hp:2000,difficulty:2,rival:7,comboGoal:6},
  {name:'弦月之巅',topic:'选择性必修',mode:'混合',seconds:5,hp:3000,difficulty:3,rival:8,fastGoal:6}
]
const goalText=c=>c.fastGoal?'闪答 '+c.fastGoal+' 题':'连对 '+(c.comboGoal||5)+' 题'
const progressKey='word-rush-stars-v1'
const medals=courses.map(()=>0)
let progressSaved=true
try{
  const data=JSON.parse(localStorage.getItem(progressKey))
  if(Array.isArray(data)){
    for(let i=0;i<courses.length;i++){
      if(![1,2,3].includes(data[i])) break
      medals[i]=data[i]
    }
  }
}catch{progressSaved=false}
const totalStars=()=>medals.reduce((a,b)=>a+b,0)
const unlocked=i=>i===0||medals[i-1]>0
const stars=n=>`<span class="stars" aria-label="${n} 星">${'★'.repeat(n)}<i>${'★'.repeat(3-n)}</i></span>`
function routeMap(){
  config=freePlay
  const next=medals.indexOf(0)
  const title=next===-1?(totalStars()===courses.length*3?'全星冠军':'全关通关 · 挑战满星'):'第 '+(next+1)+' 关 · '+courses[next].name
  page(`${heading('单人闯关','home()')}
    <section class="route">
    <div class="mapTitle"><div><small>WORD RUSH　/　冠军之路</small><h2>${title}</h2></div>
    <strong>★ ${totalStars()} / ${courses.length*3}</strong></div>
    <p>赢得一星即可解锁下一关。获胜时，正确率达到 80%、完成关卡目标各加一星。</p>
    <div class="courseGrid">${courses.map((c,i)=>{
      const open=unlocked(i)
      return `<button class="course ${i===next?'current':''}" data-course="${i+1}" style="--accent:${heroes[c.rival][3]}" ${open?'':'disabled'} onclick="enterStage(${i+1})">
        <div class="courseInfo"><small>${i===courses.length-1?'BOSS':'STAGE 0'+(i+1)}</small>
        <b>${c.name}</b><span>${c.topic==='全部'?'全部主题':c.topic} · ${c.mode}</span>
        <span>${c.seconds} 秒 / 题　${c.hp} HP</span><span class="starGoal">★ ${goalText(c)}</span></div>${sprite(c.rival)}
        <div class="courseBottom">${stars(medals[i])}<span>${open?(medals[i]?'再挑战':'开始挑战'):'未解锁'} ${open?icon('next'):''}</span></div>
      </button>`
    }).join('')}</div>
    <div class="mapBottom"><span>${progressSaved?'本机保留每关最高星级':'本机存储不可用，进度仅本次有效'}</span>
      <button onclick="freePlay.speak=!freePlay.speak;routeMap()">读词 · ${freePlay.speak?'开':'关'}</button><span id="voice"></span></div>
    </section>`)
  voiceNotice()
}
function loadCourse(n){
  stage=n
  config={...freePlay,...courses[n-1],play:'单人闯关'}
}
function enterStage(n){
  if(!courses[n-1]||!unlocked(n-1))return
  loadCourse(n)
  selectHeroes()
}
function stageResult(winner){
  if(winner!==0)return '<p>未通关 · 重试时保留已获得的星级</p>'
  const p=players[0], accurate=p.hits*5>=p.total*4, streak=config.fastGoal?p.fast>=config.fastGoal:p.max>=(config.comboGoal||5)
  const earned=1+Number(accurate)+Number(streak)
  medals[stage-1]=Math.max(earned,medals[stage-1])
  try{localStorage.setItem(progressKey,JSON.stringify(medals));progressSaved=true}
  catch{progressSaved=false}
  return `<div class="award">${stars(earned)}<div>通关 ✓　正确率 ≥80% ${accurate?'✓':'○'}　${goalText(config)} ${streak?'✓':'○'}</div>
    <p>${totalStars()===courses.length*3?'全星冠军 · '+totalStars()+' 星集齐':stage===courses.length?'全部关卡通过':'下一关 · '+courses[stage].name}　最高 ${medals[stage-1]} 星</p></div>`
}
