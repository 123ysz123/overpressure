/* ==========================================================================
   OVERPRESSURE — data: warheads, densities, gazetteer
   ========================================================================== */
(function () {
  'use strict';
  var NE = (window.NE = window.NE || {});

  NE.WEAPON_CLASSES = [
    { id: 'all', label: '全部', en: 'ALL' },
    { id: 'tactical', label: '战术', en: 'TACTICAL' },
    { id: 'strategic', label: '战略', en: 'STRATEGIC' }
  ];

  NE.WEAPONS = [
    {
      id: 'davy-crockett', name: 'Davy Crockett', cn: '戴维·克罗克特', code: 'W54', idx: 'W-01',
      yieldKt: 0.02, rangeLabel: '10 – 250 t', cls: 'tactical', clsLabel: '战术',
      type: '无后坐力炮核弹', typeEn: 'RECOILLESS RIFLE', country: '美国', year: 1961,
      platform: 'M388 · 地面发射', icon: 'artillery',
      blurb: '冷战时期最小的核装置之一，标称当量仅相当于约 20 吨 TNT，用于近距离战场威慑。'
    },
    {
      id: 'b61-12', name: 'B61-12', cn: 'B61-12 制导核航弹', code: 'B61-12', idx: 'W-02',
      yieldKt: 50, rangeLabel: '0.3 – 50 kt', cls: 'tactical', clsLabel: '战术',
      type: '可变当量热核航弹', typeEn: 'DIAL-A-YIELD THERMONUCLEAR', country: '美国', year: 2015,
      platform: 'F-35A · B-2A · F-15E', icon: 'bomb',
      blurb: '具备精确制导与可调当量的战术热核航弹，可依据任务选择低当量或钻地选项。'
    },
    {
      id: 'w76-2', name: 'W76-2', cn: 'W76-2 低当量弹头', code: 'W76-2', idx: 'W-03',
      yieldKt: 6, rangeLabel: '5 – 7 kt', cls: 'tactical', clsLabel: '战术',
      type: '潜射低当量热核弹头', typeEn: 'LOW-YIELD SLBM RV', country: '美国', year: 2019,
      platform: 'UGM-133A 三叉戟 II D5', icon: 'sub',
      blurb: '基于 W76 设计的低当量海基弹头，用于降低当量门槛、提供更灵活的威慑选项。'
    },
    {
      id: 'w80', name: 'W80', cn: 'W80 巡航导弹弹头', code: 'W80-4', idx: 'W-04',
      yieldKt: 150, rangeLabel: '5 – 150 kt', cls: 'tactical', clsLabel: '战术',
      type: '可变当量热核弹头', typeEn: 'VARIABLE-YIELD CRUISE', country: '美国', year: 1983,
      platform: 'AGM-86B · 战斧 Block IV', icon: 'cruise',
      blurb: '为远程空射与海射巡航导弹设计的轻量化可变当量热核弹头。'
    },
    {
      id: 'w87', name: 'W87', cn: 'W87 洲际弹道导弹弹头', code: 'W87-1', idx: 'W-05',
      yieldKt: 300, rangeLabel: '300 kt', cls: 'strategic', clsLabel: '战略',
      type: '分导热核弹头', typeEn: 'MIRV THERMONUCLEAR', country: '美国', year: 1986,
      platform: 'LGM-30G 民兵 III', icon: 'missile',
      blurb: '民兵 III 洲际导弹的主力弹头，采用高安全性钝感高能炸药与增强辐射设计。'
    },
    {
      id: 'w88', name: 'W88', cn: 'W88 潜射分导弹头', code: 'W88 / Mk-21', idx: 'W-06',
      yieldKt: 455, rangeLabel: '455 kt', cls: 'strategic', clsLabel: '战略',
      type: '两级内爆热核弹头', typeEn: 'TWO-STAGE THERMONUCLEAR', country: '美国', year: 1989,
      platform: 'UGM-133A 三叉戟 II D5', icon: 'sub',
      blurb: '紧凑的高当量分导式弹头，是海基战略威慑力量的核心载荷之一。'
    },
    {
      id: 'b83', name: 'B83', cn: 'B83 战略核航弹', code: 'B83', idx: 'W-07',
      yieldKt: 1200, rangeLabel: '1.2 Mt', cls: 'strategic', clsLabel: '战略',
      type: '可变当量热核航弹', typeEn: 'STRATEGIC THERMONUCLEAR', country: '美国', year: 1983,
      platform: 'B-2A · B-52H', icon: 'bomb',
      blurb: '现役当量最大的美国核航弹，采用可变当量与减速伞投放设计，标称当量 1.2 兆吨。'
    },
    {
      id: 'df5', name: 'DF-5', cn: '东风-5 洲际弹道导弹', code: 'DF-5', idx: 'W-08',
      yieldKt: 5000, rangeLabel: '3 – 5 Mt', cls: 'strategic', clsLabel: '战略',
      type: '井基液体燃料洲际导弹', typeEn: 'SILO-BASED ICBM', country: '中国', year: 1981,
      platform: '地下发射井 · 单弹头', icon: 'missile',
      blurb: '中国第一代远程洲际弹道导弹，可携带大当量热核弹头，标称当量约 5 兆吨。'
    }
  ];

  NE.DENSITIES = [
    { id: 'metro', label: '都会核心', en: 'METRO CORE', density: 12000, bars: 5 },
    { id: 'urban', label: '城市建成区', en: 'URBAN', density: 4500, bars: 4 },
    { id: 'suburb', label: '郊区城镇', en: 'SUBURBAN', density: 1200, bars: 3 },
    { id: 'rural', label: '乡村原野', en: 'RURAL', density: 45, bars: 2 },
    { id: 'desert', label: '荒漠 / 无人区', en: 'UNINHABITED', density: 0.5, bars: 1 }
  ];

  /* 无预设情景：所有参数均由用户手动设定 */
  NE.SCENARIOS = [];

  /* 本地地名库：无需外部地理编码服务即可检索 */
  NE.PLACES = [
    /* —— 城市 —— */
    { id: 'beijing', name: '北京', en: 'Beijing', region: '中国', cat: 'city', lat: 39.9042, lon: 116.4074, aliases: 'beijing peking 北京 首都' },
    { id: 'shanghai', name: '上海', en: 'Shanghai', region: '中国', cat: 'city', lat: 31.2304, lon: 121.4737, aliases: 'shanghai 上海 魔都' },
    { id: 'guangzhou', name: '广州', en: 'Guangzhou', region: '中国 · 广东', cat: 'city', lat: 23.1291, lon: 113.2644, aliases: 'guangzhou canton 广州 羊城' },
    { id: 'shenzhen', name: '深圳', en: 'Shenzhen', region: '中国 · 广东', cat: 'city', lat: 22.5431, lon: 114.0579, aliases: 'shenzhen 深圳' },
    { id: 'chengdu', name: '成都', en: 'Chengdu', region: '中国 · 四川', cat: 'city', lat: 30.5728, lon: 104.0668, aliases: 'chengdu 成都 蓉城' },
    { id: 'chongqing', name: '重庆', en: 'Chongqing', region: '中国', cat: 'city', lat: 29.563, lon: 106.5516, aliases: 'chongqing 重庆 山城' },
    { id: 'wuhan', name: '武汉', en: 'Wuhan', region: '中国 · 湖北', cat: 'city', lat: 30.5928, lon: 114.3055, aliases: 'wuhan 武汉 江城' },
    { id: 'xian', name: '西安', en: "Xi'an", region: '中国 · 陕西', cat: 'city', lat: 34.3416, lon: 108.9398, aliases: "xian xi'an 西安 长安" },
    { id: 'nanjing', name: '南京', en: 'Nanjing', region: '中国 · 江苏', cat: 'city', lat: 32.0603, lon: 118.7969, aliases: 'nanjing 南京 金陵' },
    { id: 'hangzhou', name: '杭州', en: 'Hangzhou', region: '中国 · 浙江', cat: 'city', lat: 30.2741, lon: 120.1551, aliases: 'hangzhou 杭州 西湖' },
    { id: 'hongkong', name: '香港', en: 'Hong Kong, China', region: '中国', cat: 'city', lat: 22.3193, lon: 114.1694, aliases: 'hong kong 香港 中国香港' },
    { id: 'taipei', name: '台北', en: 'Taipei, China', region: '中国台湾', cat: 'city', lat: 25.033, lon: 121.5654, aliases: 'taipei 台北 中国台湾' },
    { id: 'tokyo', name: '东京', en: 'Tokyo', region: '日本', cat: 'city', lat: 35.6762, lon: 139.6503, aliases: 'tokyo 东京 東京' },
    { id: 'osaka', name: '大阪', en: 'Osaka', region: '日本', cat: 'city', lat: 34.6937, lon: 135.5023, aliases: 'osaka 大阪' },
    { id: 'seoul', name: '首尔', en: 'Seoul', region: '韩国', cat: 'city', lat: 37.5665, lon: 126.978, aliases: 'seoul 首尔 汉城' },
    { id: 'pyongyang', name: '平壤', en: 'Pyongyang', region: '朝鲜', cat: 'city', lat: 39.0392, lon: 125.7625, aliases: 'pyongyang 平壤' },
    { id: 'singapore', name: '新加坡', en: 'Singapore', region: '新加坡', cat: 'city', lat: 1.3521, lon: 103.8198, aliases: 'singapore 新加坡' },
    { id: 'bangkok', name: '曼谷', en: 'Bangkok', region: '泰国', cat: 'city', lat: 13.7563, lon: 100.5018, aliases: 'bangkok 曼谷' },
    { id: 'hanoi', name: '河内', en: 'Hanoi', region: '越南', cat: 'city', lat: 21.0278, lon: 105.8342, aliases: 'hanoi 河内' },
    { id: 'manila', name: '马尼拉', en: 'Manila', region: '菲律宾', cat: 'city', lat: 14.5995, lon: 120.9842, aliases: 'manila 马尼拉' },
    { id: 'jakarta', name: '雅加达', en: 'Jakarta', region: '印度尼西亚', cat: 'city', lat: -6.2088, lon: 106.8456, aliases: 'jakarta 雅加达' },
    { id: 'delhi', name: '新德里', en: 'New Delhi', region: '印度', cat: 'city', lat: 28.6139, lon: 77.209, aliases: 'delhi new delhi 新德里 印度' },
    { id: 'mumbai', name: '孟买', en: 'Mumbai', region: '印度', cat: 'city', lat: 19.076, lon: 72.8777, aliases: 'mumbai bombay 孟买' },
    { id: 'karachi', name: '卡拉奇', en: 'Karachi', region: '巴基斯坦', cat: 'city', lat: 24.8607, lon: 67.0011, aliases: 'karachi 卡拉奇' },
    { id: 'tehran', name: '德黑兰', en: 'Tehran', region: '伊朗', cat: 'city', lat: 35.6892, lon: 51.389, aliases: 'tehran 德黑兰' },
    { id: 'dubai', name: '迪拜', en: 'Dubai', region: '阿联酋', cat: 'city', lat: 25.2048, lon: 55.2708, aliases: 'dubai 迪拜' },
    { id: 'istanbul', name: '伊斯坦布尔', en: 'Istanbul', region: '土耳其', cat: 'city', lat: 41.0082, lon: 28.9784, aliases: 'istanbul 伊斯坦布尔' },
    { id: 'moscow', name: '莫斯科', en: 'Moscow', region: '俄罗斯', cat: 'city', lat: 55.7558, lon: 37.6173, aliases: 'moscow 莫斯科' },
    { id: 'stpetersburg', name: '圣彼得堡', en: 'Saint Petersburg', region: '俄罗斯', cat: 'city', lat: 59.9343, lon: 30.3351, aliases: 'st petersburg 圣彼得堡 列宁格勒' },
    { id: 'vladivostok', name: '符拉迪沃斯托克', en: 'Vladivostok', region: '俄罗斯', cat: 'city', lat: 43.1155, lon: 131.8855, aliases: 'vladivostok 符拉迪沃斯托克 海参崴' },
    { id: 'kyiv', name: '基辅', en: 'Kyiv', region: '乌克兰', cat: 'city', lat: 50.4501, lon: 30.5234, aliases: 'kyiv kiev 基辅' },
    { id: 'warsaw', name: '华沙', en: 'Warsaw', region: '波兰', cat: 'city', lat: 52.2297, lon: 21.0122, aliases: 'warsaw 华沙' },
    { id: 'berlin', name: '柏林', en: 'Berlin', region: '德国', cat: 'city', lat: 52.52, lon: 13.405, aliases: 'berlin 柏林' },
    { id: 'paris', name: '巴黎', en: 'Paris', region: '法国', cat: 'city', lat: 48.8566, lon: 2.3522, aliases: 'paris 巴黎' },
    { id: 'london', name: '伦敦', en: 'London', region: '英国', cat: 'city', lat: 51.5074, lon: -0.1278, aliases: 'london 伦敦' },
    { id: 'rome', name: '罗马', en: 'Rome', region: '意大利', cat: 'city', lat: 41.9028, lon: 12.4964, aliases: 'rome roma 罗马' },
    { id: 'madrid', name: '马德里', en: 'Madrid', region: '西班牙', cat: 'city', lat: 40.4168, lon: -3.7038, aliases: 'madrid 马德里' },
    { id: 'washington', name: '华盛顿', en: 'Washington, D.C.', region: '美国', cat: 'city', lat: 38.9072, lon: -77.0369, aliases: 'washington dc 华盛顿 华府' },
    { id: 'newyork', name: '纽约', en: 'New York City', region: '美国 · 纽约州', cat: 'city', lat: 40.7128, lon: -74.006, aliases: 'new york nyc 纽约 曼哈顿' },
    { id: 'losangeles', name: '洛杉矶', en: 'Los Angeles', region: '美国 · 加州', cat: 'city', lat: 34.0522, lon: -118.2437, aliases: 'los angeles la 洛杉矶' },
    { id: 'chicago', name: '芝加哥', en: 'Chicago', region: '美国 · 伊利诺伊州', cat: 'city', lat: 41.8781, lon: -87.6298, aliases: 'chicago 芝加哥' },
    { id: 'sanfrancisco', name: '旧金山', en: 'San Francisco', region: '美国 · 加州', cat: 'city', lat: 37.7749, lon: -122.4194, aliases: 'san francisco sf 旧金山 三藩市' },
    { id: 'houston', name: '休斯顿', en: 'Houston', region: '美国 · 得州', cat: 'city', lat: 29.7604, lon: -95.3698, aliases: 'houston 休斯顿' },
    { id: 'honolulu', name: '檀香山', en: 'Honolulu', region: '美国 · 夏威夷', cat: 'city', lat: 21.3069, lon: -157.8583, aliases: 'honolulu 檀香山 火奴鲁鲁 夏威夷' },
    { id: 'anchorage', name: '安克雷奇', en: 'Anchorage', region: '美国 · 阿拉斯加', cat: 'city', lat: 61.2181, lon: -149.9003, aliases: 'anchorage 安克雷奇 阿拉斯加' },
    { id: 'toronto', name: '多伦多', en: 'Toronto', region: '加拿大', cat: 'city', lat: 43.6532, lon: -79.3832, aliases: 'toronto 多伦多' },
    { id: 'mexicocity', name: '墨西哥城', en: 'Mexico City', region: '墨西哥', cat: 'city', lat: 19.4326, lon: -99.1332, aliases: 'mexico city 墨西哥城' },
    { id: 'saopaulo', name: '圣保罗', en: 'São Paulo', region: '巴西', cat: 'city', lat: -23.5505, lon: -46.6333, aliases: 'sao paulo 圣保罗 巴西' },
    { id: 'buenosaires', name: '布宜诺斯艾利斯', en: 'Buenos Aires', region: '阿根廷', cat: 'city', lat: -34.6037, lon: -58.3816, aliases: 'buenos aires 布宜诺斯艾利斯' },
    { id: 'cairo', name: '开罗', en: 'Cairo', region: '埃及', cat: 'city', lat: 30.0444, lon: 31.2357, aliases: 'cairo 开罗' },
    { id: 'lagos', name: '拉各斯', en: 'Lagos', region: '尼日利亚', cat: 'city', lat: 6.5244, lon: 3.3792, aliases: 'lagos 拉各斯' },
    { id: 'johannesburg', name: '约翰内斯堡', en: 'Johannesburg', region: '南非', cat: 'city', lat: -26.2041, lon: 28.0473, aliases: 'johannesburg 约翰内斯堡 南非' },
    { id: 'sydney', name: '悉尼', en: 'Sydney', region: '澳大利亚', cat: 'city', lat: -33.8688, lon: 151.2093, aliases: 'sydney 悉尼' },
    { id: 'melbourne', name: '墨尔本', en: 'Melbourne', region: '澳大利亚', cat: 'city', lat: -37.8136, lon: 144.9631, aliases: 'melbourne 墨尔本' },
    { id: 'auckland', name: '奥克兰', en: 'Auckland', region: '新西兰', cat: 'city', lat: -36.8485, lon: 174.7633, aliases: 'auckland 奥克兰 新西兰' },
    { id: 'reykjavik', name: '雷克雅未克', en: 'Reykjavík', region: '冰岛', cat: 'city', lat: 64.1466, lon: -21.9426, aliases: 'reykjavik 雷克雅未克 冰岛' }
  ];

  NE.CAT_LABELS = { city: '城市', custom: '自定义' };
})();
