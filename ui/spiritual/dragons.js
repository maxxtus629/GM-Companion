// The six dragons, front to back, which is right to left. To move or rename a tab, change it here.
//
// `outline` is the clickable area and `label` is where the name appears. `menu` is the top left
// corner of the menu, chosen to leave the dragon's head in view. All are points on the picture,
// measured as if it were 2000 wide and 1520 tall, whatever its real size.
export const PICTURE = { width: 2000, height: 1520 };

export const DRAGONS = [
  {
    kind: "plot",
    title: "Plot",
    tint: "#8f2436",
    label: [1700, 330],
    menu: [1450, 660],
    outline:
      "1325,560 1350,340 1460,90 1560,60 1750,40 1700,140 1910,250 1820,430 1720,620 1740,900 1760,1050 1980,1110 1980,1220 1500,1290 1330,1285 1360,1150 1480,1010 1410,900 1400,740 1470,640 1600,430 1590,400 1390,640",
  },
  {
    kind: "session",
    title: "Sessions",
    tint: "#9a5a0c",
    label: [1230, 180],
    menu: [1190, 600],
    outline:
      "1060,380 1200,270 1410,155 1400,290 1340,330 1325,560 1400,650 1400,760 1410,900 1350,960 1370,1060 1340,1130 1150,1170 1200,1060 1110,900 1095,760 1170,600 1330,480 1080,470",
  },
  {
    kind: "place",
    title: "Locations",
    tint: "#1d6b43",
    label: [950, 290],
    menu: [1000, 620],
    outline:
      "845,390 860,330 1050,325 1080,460 1140,480 1170,600 1095,760 1110,900 1190,1060 1060,1160 900,1150 750,1120 780,1050 900,930 895,850 950,730 1070,560 1010,460 850,440",
  },
  {
    kind: "npc",
    title: "NPCs",
    tint: "#2a4a94",
    label: [790, 545],
    menu: [790, 730],
    outline:
      "620,700 710,600 820,580 970,565 900,620 920,700 890,770 860,880 830,910 890,920 890,960 750,1070 680,1140 530,1140 640,1040 640,900 700,790 770,700 625,745",
  },
  {
    kind: "player",
    title: "Players",
    tint: "#663a8c",
    label: [500, 610],
    menu: [600, 760],
    outline:
      "410,700 440,655 560,680 625,645 660,780 640,870 580,930 640,970 560,1060 500,1135 440,1140 470,1080 440,980 500,880 560,780 415,725",
  },
  {
    kind: "item",
    title: "Items",
    tint: "#0f6a78",
    label: [345, 905],
    menu: [505, 800],
    outline:
      "380,815 430,770 500,745 550,790 520,850 470,960 440,1000 470,1090 420,1130 300,1135 380,1020 400,950 460,860 385,860",
  },
];
