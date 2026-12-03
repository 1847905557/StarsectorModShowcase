// 数值取自 Templars/data/hulls/ship_data.csv，碰撞半径取自各舰 .ship
export const HULLS = [
  { id: "tem_martyr", name: "殉道者", title: "提灯人", size: "护卫舰", hp: 1500, armor: 350, flux: 3750, speed: 150, sys: "至死方休", collisionRadius: 84.5, mass: 150 },
  { id: "tem_jesuit", name: "耶稣士", title: "阐释者", size: "驱逐舰", hp: 2500, armor: 400, flux: 5000, speed: 90, sys: "决裂驱动", collisionRadius: 100.4, mass: 300 },
  { id: "tem_crusader", name: "十字军", title: "卫道士", size: "巡洋舰", hp: 7500, armor: 1000, flux: 10000, speed: 70, sys: "庇护之盾", collisionRadius: 109.9, mass: 800 },
  { id: "tem_chevalier", name: "枪骑士", title: "复仇者", size: "巡洋舰", hp: 12000, armor: 1200, flux: 16000, speed: 60, sys: "神引之触", collisionRadius: 184.5, mass: 2200 },
  { id: "tem_paladin", name: "帕拉丁", title: "惩戒者", size: "主力舰", hp: 16000, armor: 1400, flux: 21000, speed: 35, sys: "神圣冲锋", collisionRadius: 204.3, mass: 3000 },
  { id: "tem_archbishop", name: "大主教", title: "否决者", size: "主力舰", hp: 25000, armor: 1200, flux: 24000, speed: 50, sys: "拦截者无人机", collisionRadius: 224.7, mass: 4500 },
];
