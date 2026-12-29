/**
 * Bilingual i18n module for Timber Zen · 伐木听风 (zh / en).
 * Auto-detects browser language (English for overseas players, Chinese for zh-* locales),
 * supports ?lang=en / ?lang=zh URL override, and persists user toggles in localStorage.
 */

const LANG_KEY = 'timber-zen-lang';

function detectInitialLang() {
  try {
    const params = new URLSearchParams(window.location.search);
    const q = params.get('lang');
    if (q === 'en' || q === 'zh') return q;
    const saved = localStorage.getItem(LANG_KEY);
    if (saved === 'en' || saved === 'zh') return saved;
  } catch {}
  const nav = (navigator.language || navigator.userLanguage || 'en').toLowerCase();
  return nav.startsWith('zh') ? 'zh' : 'en';
}

let currentLang = detectInitialLang();

export function getLang() {
  return currentLang;
}

export function setLang(lang) {
  currentLang = lang === 'zh' ? 'zh' : 'en';
  try {
    localStorage.setItem(LANG_KEY, currentLang);
  } catch {}
  return currentLang;
}

export function toggleLang() {
  return setLang(currentLang === 'zh' ? 'en' : 'zh');
}

export function getSpeciesName(speciesObj) {
  if (!speciesObj) return currentLang === 'zh' ? '原木' : 'Timber';
  return currentLang === 'zh' ? speciesObj.name : speciesObj.en;
}

const STRINGS = {
  zh: {
    docTitle: '伐木听风 · 伐树·截木·劈柴·围炉',
    brandTitle: '伐木听风',
    brandSubtitle: 'Timber Zen',
    loaderInit: '踏入晨雾松林，整备伐木场…',
    loaderForest: '铺设苔藓林地与山谷光影…',
    loaderGear: '整备伐木斧、截木架与林间篝火…',
    loaderReady: '林间清风已至',

    tabFell: '伐树',
    tabBuck: '截木',
    tabSplit: '劈柴',
    tabCampfire: '围炉',
    badgeTrees: '{n}棵',
    badgeTrunks: '{n}根',
    badgeRounds: '{n}段',
    badgeFirewood: '🔥 {n}柴',

    hintFell: '点击砍树 ✦ 长按蓄力重砍 ✦ 拖动绕树选方向',
    hintBuck: '点击沿金环截成木段 ✦ 长按蓄力一斧利落斩断',
    hintSplit: '← 拖动旋转视角 → ✦ 点击劈开木段，自动堆入柴火棚',
    hintCampfire: '点击火堆添柴 ✦ 可选4种食材长按烧烤 ✦ 水开点铁壶喝茶',

    chargeHold: '蓄力',
    chargeReady: '重砍!',

    // Stage 1 toasts
    fellTitle: '✦ 轰然倒下 ✦',
    fellSub: '收集这棵{sp}放进林间原木堆',
    fellBtnCollectMobile: '收集原木 (+1) · 砍下一棵',
    fellBtnCollectDesktop: '收集原木 (+1) · 砍下一棵 (Space)',
    fellBtnGoBuck: '收集并立刻去截成木头 →',

    // Stage 2 toasts & status
    buckEmptyTitle: '原木架空了',
    buckEmptySub: '先去林间砍倒几棵树收集起来吧！',
    buckEmptyStatus: '原木堆为空',
    buckBtnBackFell: '← 返回林间伐树',
    buckBtnGoSplit: '去劈已有 {n} 段木头 →',
    buckActiveStatus: '{sp}原木 · 剩余 {n} 段',
    buckDoneStatus: '整根截木完成！',
    buckDoneTitle: '✦ 原木已截成整齐木段 ✦',
    buckDoneSub: '当前共储备 {n} 段待劈木头',
    buckBtnNextTrunk: '继续截下一根原木 (剩 {n} 根)',
    buckBtnGoSplitCount: '去树桩劈成柴 ({n} 段待劈) →',

    // Stage 3 toasts & status
    splitEmptyStatus: '待劈木段已空',
    splitDoneTitle: '木段全部劈完啦！',
    splitDoneSub: '柴火棚已整整齐齐堆了 {n} 块木柴',
    splitBtnGoFire: '🔥 去围炉烧柴烤美味 ({n} 柴) →',
    splitBtnGoBuck: '去截木架截新木段 (剩 {n} 根)',
    splitBtnGoFell: '← 去林间伐新树',
    splitActiveStatus: '正在劈 · {sp}木段',
    splitIdleStatus: '劈柴桩 · 剩余 {n} 段待劈',

    // Stage 4 Campfire
    fireEmptyTitle: '柴火篮空啦',
    fireEmptySub: '先去劈几块木柴，或回林间伐一棵新树吧！',
    fireBtnGoSplit: '去劈柴 ({n}段) →',
    fireBtnGoFell: '去林间伐树 →',
    fireBtnWatchEmbers: '先静静看余烬',
    fireStageRoaring: '熊熊篝火 · 水已沸腾',
    fireStageBoiling: '旺火噼啪 · 水已烧开',
    fireStageEmbers: '暖红余烬 · 水温 {t}°C',
    fireStageHeating: '火势正旺 · 烧水中 {t}°C',

    btnAddLog: '🪵 添柴',
    btnRoastHold: '{icon} 按住烤{name}',
    btnTeaPour: '🫖 倒热茶!',
    btnTeaBoiling: '🫖 煮水 {t}°',
    teaNotBoiled: '水温 {t}°C · 添一根柴几秒就能烧开喝茶啦',
    teaPoured: '🫖 斟上一杯{flavor} · 暖身听火声 (第 {n} 杯)',
    teaFlavors: ['松针热茶', '红枫焙茶', '山林姜茶', '白桦清茶'],

    roastSwap: '换上新{name}…',
    roastUnderdone: '{name}还差一点火候 · 再长按一会儿更香哦',
    roastPerfectSuffix: ' (累计 {n} 份)',

    foods: {
      marshmallow: {
        chip: '🍡 棉花糖',
        name: '棉花糖',
        raw: '雪白软绵',
        warm: '微微上色…',
        perfect: '焦糖金黄 · 松手出炉!',
        charred: '烤成小黑炭啦!',
        perfectBanner: '✦ 焦糖流心棉花糖 · 完美出炉！✦',
        charredBanner: '💨 棉花糖烤成小黑炭啦 · 换一颗继续烤',
      },
      sweetpotato: {
        chip: '🍠 红薯',
        name: '红薯',
        raw: '紫皮生红薯',
        warm: '烘出薯香…',
        perfect: '焦皮流蜜 · 松手出炉!',
        charred: '皮烤黑啦!',
        perfectBanner: '✦ 焦皮流蜜烤红薯 · 软糯出炉！✦',
        charredBanner: '💨 红薯烤成黑炭球啦 · 换一个继续烘',
      },
      sausage: {
        chip: '🌭 香肠',
        name: '香肠',
        raw: '鲜嫩生肠',
        warm: '滋滋冒油…',
        perfect: '外焦里嫩 · 松手出炉!',
        charred: '烤糊啦!',
        perfectBanner: '✦ 炭烤香肠外焦里嫩 · 滋滋爆汁！✦',
        charredBanner: '💨 香肠烤糊啦 · 换一根再来',
      },
      corn: {
        chip: '🌽 玉米',
        name: '玉米',
        raw: '水嫩甜玉米',
        warm: '奶香微焦…',
        perfect: '金黄焦斑 · 松手出炉!',
        charred: '烤焦啦!',
        perfectBanner: '✦ 焦香甜玉米 · 奶香金黄出炉！✦',
        charredBanner: '💨 玉米烤黑啦 · 换一根鲜玉米',
      },
    },

    // Menu Drawer
    secSpecies: '林间树种（伐树阶段）',
    spPine: '🌲 高山红松',
    spMaple: '🍁 秋日红枫',
    spBirch: '🌳 林间白桦',
    spOak: '🪵 千年巨橡',
    secAtmo: '林间气候',
    atmoMorning: '晨光',
    atmoAutumn: '暖秋',
    atmoMist: '幽雾',
    btnNextTree: '换下一棵新树 (N)',
    btnAutoCycleOn: '自动轮换树种：开',
    btnAutoCycleOff: '自动轮换树种：关',
    btnResetSave: '重置木场库存',
    statTrees: '已伐巨树',
    statTrunks: '待截原木',
    statRounds: '待劈木段',
    statFirewood: '柴垛木柴',
    langBtnLabel: 'EN',
    langBtnTitle: 'Switch to English (L)',
  },

  en: {
    docTitle: 'Timber Zen · Fell · Buck · Split · Campfire',
    brandTitle: 'Timber Zen',
    brandSubtitle: '伐木听风',
    loaderInit: 'Stepping into the misty pine forest…',
    loaderForest: 'Shaping mossy hills & dappled sunlight…',
    loaderGear: 'Preparing axe, sawhorses & stone hearth…',
    loaderReady: 'The woodland breeze awaits',

    tabFell: 'Fell',
    tabBuck: 'Buck',
    tabSplit: 'Split',
    tabCampfire: 'Fire',
    badgeTrees: '{n}',
    badgeTrunks: '{n}',
    badgeRounds: '{n}',
    badgeFirewood: '🔥 {n}',

    hintFell: 'Tap to chop ✦ Hold for power chop ✦ Drag to orbit 360°',
    hintBuck: 'Tap to chop along gold ring ✦ Hold for clean sever',
    hintSplit: '← Drag to orbit → ✦ Tap round to split & stack in shed',
    hintCampfire: 'Tap fire to add log ✦ Hold to roast 4 snacks ✦ Boil kettle for tea',

    chargeHold: 'Hold',
    chargeReady: 'Power!',

    // Stage 1 toasts
    fellTitle: '✦ TIMBER! ✦',
    fellSub: 'Collect this {sp} into your log yard',
    fellBtnCollectMobile: 'Collect Log (+1) · Next Tree',
    fellBtnCollectDesktop: 'Collect Log (+1) · Next Tree (Space)',
    fellBtnGoBuck: 'Collect & Go Buck into Rounds →',

    // Stage 2 toasts & status
    buckEmptyTitle: 'Sawhorse Is Empty',
    buckEmptySub: 'Head to the forest and fell a tree first!',
    buckEmptyStatus: 'Log Yard Empty',
    buckBtnBackFell: '← Back to Fell Trees',
    buckBtnGoSplit: 'Split Existing {n} Rounds →',
    buckActiveStatus: '{sp} Log · {n} left',
    buckDoneStatus: 'Trunk Bucked!',
    buckDoneTitle: '✦ Cleanly Bucked into Rounds ✦',
    buckDoneSub: '{n} log rounds ready for the chopping stump',
    buckBtnNextTrunk: 'Buck Next Trunk ({n} left)',
    buckBtnGoSplitCount: 'Go Split Firewood ({n} rounds) →',

    // Stage 3 toasts & status
    splitEmptyStatus: 'No Rounds Left',
    splitDoneTitle: 'All Rounds Split!',
    splitDoneSub: '{n} firewood billets neatly stacked in your woodshed',
    splitBtnGoFire: '🔥 Light Campfire & Roast ({n} logs) →',
    splitBtnGoBuck: 'Buck More Rounds ({n} trunks left)',
    splitBtnGoFell: '← Go Fell a New Tree',
    splitActiveStatus: 'Splitting · {sp}',
    splitIdleStatus: 'Chopping Stump · {n} rounds left',

    // Stage 4 Campfire
    fireEmptyTitle: 'Firewood Basket Empty',
    fireEmptySub: 'Split a few more billets or fell a fresh tree!',
    fireBtnGoSplit: 'Go Split Rounds ({n}) →',
    fireBtnGoFell: 'Go Fell Trees →',
    fireBtnWatchEmbers: 'Watch the Embers',
    fireStageRoaring: 'Roaring Fire · Kettle Boiling!',
    fireStageBoiling: 'Crackling Fire · Water Boiled!',
    fireStageEmbers: 'Warm Embers · Kettle {t}°C',
    fireStageHeating: 'Warming Up · Kettle {t}°C',

    btnAddLog: '🪵 Log',
    btnRoastHold: '{icon} Hold {name}',
    btnTeaPour: '🫖 Pour Tea!',
    btnTeaBoiling: '🫖 Tea {t}°',
    teaNotBoiled: 'Water is {t}°C · Toss 1 log to boil in seconds!',
    teaPoured: '🫖 Poured a steaming cup of {flavor} (Cup #{n})',
    teaFlavors: ['Pine Needle Tea', 'Roasted Maple Tea', 'Forest Ginger Tea', 'Silver Birch Tea'],

    roastSwap: 'Fresh {name} ready…',
    roastUnderdone: '{name} needs a little more heat — hold a bit longer!',
    roastPerfectSuffix: ' ({n} roasted)',

    foods: {
      marshmallow: {
        chip: '🍡 Mallow',
        name: 'Mallow',
        raw: 'Soft & Raw',
        warm: 'Warming up…',
        perfect: 'Golden Caramel · Release!',
        charred: 'Charred!',
        perfectBanner: '✦ Golden Caramel Marshmallow · Perfect! ✦',
        charredBanner: '💨 Toasted a bit too crisp! Grabbing a fresh one',
      },
      sweetpotato: {
        chip: '🍠 Yam',
        name: 'Yam',
        raw: 'Fresh Sweet Potato',
        warm: 'Roasting fragrant…',
        perfect: 'Honey-Soft · Release!',
        charred: 'Burnt Skin!',
        perfectBanner: '✦ Honey-Soft Roasted Sweet Potato · Perfect! ✦',
        charredBanner: '💨 Charred sweet potato! Putting on a fresh one',
      },
      sausage: {
        chip: '🌭 Sausage',
        name: 'Sausage',
        raw: 'Uncooked Sausage',
        warm: 'Sizzling nicely…',
        perfect: 'Crispy & Juicy · Release!',
        charred: 'Overcooked!',
        perfectBanner: '✦ Sizzling Campfire Sausage · Perfect! ✦',
        charredBanner: '💨 Burnt the sausage! Skewering a fresh one',
      },
      corn: {
        chip: '🌽 Corn',
        name: 'Corn',
        raw: 'Fresh Sweet Corn',
        warm: 'Toasting golden…',
        perfect: 'Char-Sweet Gold · Release!',
        charred: 'Scorched!',
        perfectBanner: '✦ Char-Sweet Golden Corn · Perfect! ✦',
        charredBanner: '💨 Scorched corn! Putting on a fresh cob',
      },
    },

    // Menu Drawer
    secSpecies: 'Tree Species (Fell Stage)',
    spPine: '🌲 Alpine Pine',
    spMaple: '🍁 Autumn Maple',
    spBirch: '🌳 Silver Birch',
    spOak: '🪵 Ancient Oak',
    secAtmo: 'Atmosphere',
    atmoMorning: 'Morning',
    atmoAutumn: 'Autumn',
    atmoMist: 'Mist',
    btnNextTree: 'Spawn Next Tree (N)',
    btnAutoCycleOn: 'Auto-Cycle Species: On',
    btnAutoCycleOff: 'Auto-Cycle Species: Off',
    btnResetSave: 'Reset Woodyard Save',
    statTrees: 'Trees Felled',
    statTrunks: 'Logs Ready',
    statRounds: 'Rounds Ready',
    statFirewood: 'Firewood',
    langBtnLabel: '中',
    langBtnTitle: '切换为中文 (L)',
  },
};

export function t(key, vars = null) {
  const pack = STRINGS[currentLang] || STRINGS.en;
  let val = pack[key] ?? STRINGS.en[key] ?? key;
  if (typeof val === 'string' && vars) {
    for (const [k, v] of Object.entries(vars)) {
      val = val.replaceAll(`{${k}}`, String(v));
    }
  }
  return val;
}

export function getFoodText(foodId) {
  const pack = STRINGS[currentLang] || STRINGS.en;
  return pack.foods[foodId] || STRINGS.en.foods.marshmallow;
}
