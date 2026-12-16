// Real FocusFortress domain data used across all 6 directions and 36 detail cards
window.FF = {
  quota: {
    dailyMin: 60,
    usedMin: 18,
    remainingMin: 42,
    resetTime: '04:00'
  },
  status: {
    mode: 'study', // 'study' | 'rest' | 'paused'
    modeLabel: '学习时段',
    demoTime: '10:24',
    demoMinutesFromMidnight: 10 * 60 + 24,
    manualStudy: false
  },
  slots: [
    { id: 'slot-1', start: '08:30', end: '12:00', enabled: true },
    { id: 'slot-2', start: '14:00', end: '17:30', enabled: true },
    { id: 'slot-3', start: '19:00', end: '22:30', enabled: true }
  ],
  lists: {
    studySites: [
      { name: 'notion.so', includeSub: true, note: '笔记与知识库' },
      { name: 'yuque.com', includeSub: true, note: '文档协作' },
      { name: 'mubu.com', includeSub: true, note: '大纲整理' },
      { name: 'dida365.com', includeSub: true, note: '任务清单' },
      { name: 'ankiweb.net', includeSub: true, note: '记忆卡片' }
    ],
    entSites: [
      { name: 'bilibili.com', includeSub: true, note: '视频弹幕' },
      { name: 'douyin.com', includeSub: true, note: '短视频' },
      { name: 'weibo.com', includeSub: true, note: '社交信息流' },
      { name: 'zhihu.com', includeSub: true, note: '问答社区' },
      { name: 'youtube.com', includeSub: true, note: '视频平台' }
    ],
    apps: [
      { name: 'Codex', path: 'Codex.exe', note: '开发工具' },
      { name: 'Cursor', path: 'Cursor.exe', note: '编辑器' },
      { name: '哔哩哔哩', path: 'bilibili.exe', note: '桌面客户端' },
      { name: 'Steam', path: 'steam.exe', note: '游戏平台' },
      { name: '微信', path: 'WeChat.exe', note: '即时通讯' }
    ]
  },
  settings: {
    webLimit: true,
    restWhitelist: false,
    appLimit: true,
    tomatoLink: false,
    autoStart: false,
    dailyQuotaMin: 60,
    studyWaitSec: 300,
    studyMaxOnceMin: 10,
    restWaitSec: 15,
    restMaxOnceMin: 20,
    tone: 'electric',
    extensionStatus: '未检测到网页连接'
  },
  records: [
    { name: 'bilibili.com', type: '网站', start: '09:12', min: 6, mode: '学习放行' },
    { name: 'WeChat.exe', type: '软件', start: '09:40', min: 4, mode: '学习放行' },
    { name: 'zhihu.com', type: '网站', start: '10:05', min: 3, mode: '学习放行' },
    { name: 'douyin.com', type: '网站', start: '10:18', min: 5, mode: '学习放行' },
    { name: 'bilibili.com', type: '网站', start: '12:25', min: 14, mode: '休息放行' },
    { name: 'Steam', type: '软件', start: '13:10', min: 18, mode: '休息放行' },
    { name: 'youtube.com', type: '网站', start: '17:45', min: 12, mode: '休息放行' },
    { name: 'weibo.com', type: '网站', start: '18:20', min: 7, mode: '休息放行' }
  ],
  gate: {
    target: 'bilibili.com',
    waitSec: 300,
    maxOnceMin: 10,
    durationOptions: [5, 10],
    tip: '切走窗口会重新计时'
  }
};
