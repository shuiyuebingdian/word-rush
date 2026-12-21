// 自行选编的高考英语练习词。每个词只取一个常见义项。
const topics = {
  学习与成长: `
ability 能力
achieve 实现
acquire 习得
analyze 分析
approach 方法
attempt 尝试
attention 注意力
attitude 态度
attend 出席
aware 意识到的
average 平均的
challenge 挑战
concentrate 集中注意力
confident 自信的
creative 有创造力的
curious 好奇的
determine 决定
diligent 勤奋的
effort 努力
encourage 鼓励
evidence 证据
excellent 优秀的
experience 经验
experiment 实验
explore 探索
failure 失败
focus 焦点
improve 改善
independent 独立的
inspire 激励
knowledge 知识
lecture 讲座
memory 记忆
method 方法
opportunity 机会
overcome 克服
participate 参加
patient 有耐心的
potential 潜力
practice 练习
progress 进步
purpose 目的
review 复习
skill 技能
strategy 策略
success 成功
talent 天赋
university 大学
`,
  自然与环境: `
agriculture 农业
animal 动物
atmosphere 大气层
balance 平衡
beach 海滩 🏖️
branch 树枝
climate 气候
cloud 云 ☁️
coast 海岸
damage 损害
desert 沙漠 🏜️
disaster 灾难
drought 干旱
earth 地球 🌏
earthquake 地震
energy 能源
environment 环境
field 田野
flood 洪水
flower 花 🌷
forest 森林
garbage 垃圾
global 全球的
grass 草
habitat 栖息地
island 岛屿 🏝️
lake 湖泊
leaf 叶子 🍃
lightning 闪电 ⚡
moon 月亮 🌙
mountain 山 ⛰️
natural 自然的
ocean 海洋 🌊
plant 植物
pollution 污染
protect 保护
rain 雨 🌧️
recycle 回收利用
resource 资源
river 河流
snow 雪 ❄️
soil 土壤
species 物种
star 星星 ⭐
sun 太阳 ☀️
temperature 温度
tree 树 🌳
wildlife 野生动植物
`,
  社会与交流: `
accept 接受
admit 承认
advertise 做广告
advice 建议
afford 买得起
agreement 协议
announce 宣布
apologize 道歉
appreciate 欣赏
argue 争论
arrange 安排
audience 观众
benefit 益处
celebrate 庆祝
citizen 公民
communicate 交流
community 社区
compete 竞争
complain 抱怨
contribute 贡献
cooperate 合作
culture 文化
custom 习俗
describe 描述
discuss 讨论
economy 经济
education 教育
equal 平等的
exchange 交换
express 表达
festival 节日
generation 一代人
government 政府
international 国际的
interview 采访
invite 邀请
language 语言
local 当地的
message 消息
opinion 看法
organization 组织
promise 承诺
public 公共的
relationship 关系
respect 尊重
responsibility 责任
tradition 传统
volunteer 志愿者
`,
  科技与生活: `
advance 进步
advantage 优势
airport 机场
application 应用
bicycle 自行车 🚲
book 书本 📕
bridge 桥 🌉
camera 相机 📷
clock 时钟 🕒
computer 电脑 💻
convenient 方便的
create 创造
design 设计
develop 发展
device 设备
digital 数字的
discover 发现
electricity 电
engine 发动机
future 未来
hospital 医院 🏥
information 信息
internet 互联网
invent 发明
key 钥匙 🔑
machine 机器
map 地图 🗺️
medicine 药物 💊
modern 现代的
newspaper 报纸 📰
phone 电话 ☎️
plane 飞机 ✈️
produce 生产
project 项目
research 研究
robot 机器人 🤖
safety 安全
science 科学
screen 屏幕
ship 轮船 🚢
space 太空
technology 技术
tool 工具
traffic 交通
train 火车 🚆
transport 运输
umbrella 雨伞 ☂️
vehicle 交通工具
`,
  情绪与健康: `
active 积极的
admire 钦佩
afraid 害怕的
angry 生气的
anxious 焦虑的
baseball 棒球 ⚾
basketball 篮球 🏀
brave 勇敢的
calm 镇静的
careful 小心的
comfortable 舒适的
courage 勇气
delighted 高兴的
diet 日常饮食
disappointed 失望的
disease 疾病
emotion 情绪
exercise 锻炼
fear 恐惧
football 足球 ⚽
friendly 友好的
grateful 感激的
habit 习惯
health 健康
heart 心脏
hope 希望
hungry 饥饿的
injury 伤害
lonely 孤独的
mental 精神上的
nervous 紧张的
pain 疼痛
peaceful 宁静的
physical 身体的
pleasure 快乐
positive 乐观的
pressure 压力
proud 自豪的
recover 恢复健康
relax 放松
satisfied 满意的
sleep 睡眠
strength 力量
surprised 惊讶的
swim 游泳 🏊
tennis 网球 🎾
tired 疲倦的
weight 重量
`
}
const words = Object.entries(topics).flatMap(([topic, text]) =>
  text.trim().split('\n').map(line => {
    const [en, zh, icon] = line.split(' ')
    return {en, zh, icon, topic}
  })
)
const bands=['基础词汇','高中必修','选择性必修','拓展词汇']
const wordIndex=new Map(words.map(w=>[w.en,w]))
for(const line of curriculumRows.trim().split('\n')){
  const [band,en,zh,aliases='',icon]=line.split('|')
  const w=wordIndex.get(en)||{en,zh,topic:bands[+band]}
  w.band=bands[+band]
  w.aliases=aliases
  if(icon&&!w.icon)w.icon=icon
  wordIndex.set(en,w)
}
for(const w of wordIndex.values()){
  w.band??=bands[3]
  w.aliases??=''
  if(w.topic===w.band)words.push(w)
}
const studyGroups=new Map([['全部',words]])
for(const group of [...Object.keys(topics),...bands])studyGroups.set(group,words.filter(w=>w.topic===group||w.band===group))
const pictures = words.filter(w => w.icon)
console.assert(new Set(words.map(w => w.en)).size === words.length && words.every(w => w.zh))

