// ============================================================
// config.js —— 全部可调配置集中在这里，方便后续微调
// 所有单位为搭建区「逻辑像素」，搭建区固定逻辑尺寸 560 x 360
// ============================================================

// ---------- 搭建区逻辑尺寸 ----------
export const BUILD = {
  W: 560,          // 搭建区逻辑宽
  H: 360,          // 搭建区逻辑高
  COLS: 5,         // 5 列网格
  GROUND_LINE: 360, // 地面线（材料底部对齐这里算落地）
  MAX_SCALE: 1.25,  // 最大放大比例
  MIN_SCALE: 0.6    // 最小缩放比例
};

// ---------- 材料定义 ----------
// 强度：砖块 10 > 木棍 3 > 稻草 1
export const MATERIALS = {
  straw: {
    type: 'straw',
    name: '稻草',
    strength: 1,
    width: 90,
    height: 34,
    img: '/assets/straw.png',
    color: '#f4d47c',
    colorDark: '#e0b84f'
  },
  wood: {
    type: 'wood',
    name: '木棍',
    strength: 3,
    width: 96,
    height: 26,
    img: '/assets/wood.png',
    color: '#c99a63',
    colorDark: '#a9793f'
  },
  brick: {
    type: 'brick',
    name: '砖块',
    strength: 10,
    width: 88,
    height: 40,
    img: '/assets/brick.png',
    color: '#e08060',
    colorDark: '#b85a3e'
  }
};

// ---------- 关卡配置 ----------
export const STAGES = [
  {
    id: 0,
    name: '稻草关',
    badge: '第 1 关 · 稻草',
    available: ['straw'],
    hasFoundation: false,
    hint: '先试试用稻草盖房子吧！稻草强度低，很难盖得稳哦。',
    science: '稻草又轻又软，单块承重很小，所以稻草房子最容易被大风吹倒。'
  },
  {
    id: 1,
    name: '木棍关',
    badge: '第 2 关 · 稻草 + 木棍',
    available: ['straw', 'wood'],
    hasFoundation: false,
    hint: '加上木棍试试！木棍能撑起支撑，但强度还是有限。',
    science: '木棍比稻草硬，可以立起来当柱子；但柱子太细太高，还是容易弯倒。'
  },
  {
    id: 2,
    name: '砖块关',
    badge: '第 3 关 · 砖块',
    available: ['straw', 'wood', 'brick'],
    hasFoundation: true,
    hint: '点击挖掘机，打好地基',
    science: '砖块又大又重，强度最高。先打好地基，砖块的支撑才会更稳。'
  }
];

// ---------- 地基配置（仅第三关） ----------
export const FOUNDATION = {
  height: 30,          // 地基厚度
  clicksNeeded: 3,     // 挖掘次数
  bonusPerColumn: 4,   // 每根落在 / 地基上的支撑柱奖励
  maxBonus: 16         // 地基奖励上限
};

// ---------- 稳定性判定阈值 ----------
export const STABILITY = {
  // 落地判定容差（底部离地面线多少像素内算落地）
  groundTolerance: 8,
  // 有效托举：水平重叠 ≥ 较窄块宽度 * 该比例
  supportWidthRatio: 0.34,
  // 有效托举：重叠面积 ≥ 较小块面积 * 该比例
  supportAreaRatio: 0.20,
  // 细高风险：柱高/柱宽 > 此值开始扣分
  slenderRatio: 1.6,
  // 细高风险最大扣分
  slenderMaxPenalty: 18,
  // 悬空扣分：面积系数（每逻辑像素²）
  floatPenaltyPerArea: 0.035,
  // 悬空单块最少扣分
  floatPenaltyMin: 6,
  // 悬空单块最多扣分
  floatPenaltyMax: 26
};

// ---------- 评分权重 ----------
export const SCORE = {
  // 柱宽奖励：每根支撑柱超过基础宽度后，每 20 逻辑像素 + 2，单柱封顶
  columnWidthStep: 20,
  columnWidthPerStep: 2,
  columnWidthMaxPerColumn: 8,
  // 连续柱高度奖励：每层 × 2
  layerBonusPerLayer: 2,
  layerBonusMax: 24,
  // 重心奖励：重心越低 + 底部越扎实，越高，封顶
  centerLowMax: 12,
  // 分布奖励：跨列分散
  spreadMax: 16,
  // 两侧（0 / 4 列）有支撑：额外加分
  sideBonus: 8,
  // 只集中在一列：扣分
  clusteredPenalty: 6,
  // 三档阈值
  stableThreshold: 70,
  riskyThreshold: 30,
  // 总分封顶
  maxScore: 120
};

// ---------- 提示文字（情绪化反馈） ----------
export const FEEDBACK = {
  stable: {
    level: 'stable',
    title: '结构稳固！',
    text: '很棒！支撑分散、底部扎实，重心稳定，不容易倒。'
  },
  risky: {
    level: 'risky',
    title: '结构存在风险',
    text: '结构有点不稳定。试试把支撑分散到两侧，加宽底部，避免搭又细又高的柱子。'
  },
  collapse: {
    level: 'collapse',
    title: '容易倒塌',
    text: '很多材料缺少可靠支撑。先搭建连续、落地的支撑，保证足够的承托面积。'
  }
};

// ---------- 状态提示文字 ----------
export const HINTS = {
  empty: '把材料拖到草地上的虚线框里开始搭建吧。',
  foundationPending: '点击挖掘机，打好地基',
  foundationDone: '地基完成，可以搭建',
  needFoundation: '先打好地基，再来搭建哦',
  testing: '大灰狼要吹气啦，小心哦～',
  afterTest: '吹气测试完成，材料保留，可以继续调整结构。',
  cleared: '房子清空啦，重新搭一个吧！',
  stageChanged: '欢迎来到新的关卡！',
  locked: '第三关需要先完成打地基。'
};

// ---------- 小猪动画参数 ----------
export const PIG = {
  // 小猪在地面条内的位置（0% ~ 100%），以及跑到素材区/落点旁边的目标位置
  idleX: 14,       // 待命位置（百分比，靠左）
  paletteX: 8,     // 素材区附近（更左）
  happyX: 14,
  // 过渡时长（ms）
  moveDuration: 420,
  carryDuration: 520,
  happyDuration: 900,
  idleBobDuration: 1600,
  // 抱起的材料图标尺寸（逻辑像素）
  carrySize: 36
};

// ---------- 挖掘机动画参数 ----------
export const EXCAVATOR = {
  swingDuration: 460,   // 每次摆动时长
  dirtParticles: 8,     // 每次泥土颗粒数量
  clickAreaMin: 120     // 最小点击热区宽（逻辑像素）
};

// ---------- 音效文件路径（不存在时静默） ----------
export const AUDIO = {
  blow: '/assets/blow.mp3',
  cheer: '/assets/cheer.mp3',
  collapse: '/assets/collapse.mp3',
  dig: '/assets/dig.mp3',
  volume: 0.8
};

// ---------- 小猪奔跑速度 / 兜底时长 ----------
export const TIMINGS = {
  testShakeDuration: 1200,   // 摇晃动画时长
  collapseDuration: 1400,    // 倒塌动画时长
  hintFade: 260
};