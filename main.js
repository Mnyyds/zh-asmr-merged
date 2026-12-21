// 中文ASMR合并模块：asmrmoon.com + asmrgay.com
// 分区：全部(App自带) / 中文音声ASMRmoon / 中文音声ASMRgay / 步非烟(仅moon，按季拆分)

const PAGE_SIZE = 30;

const SITES = {
  moon: {
    key: "moon",
    name: "ASMRmoon",
    base: "https://asmrmoon.com",
    root: "/中文音声",
    bufeiFolder: "步非烟工作室",
  },
  gay: {
    key: "gay",
    name: "ASMRgay",
    base: "https://www.asmrgay.com",
    root: "/asmr/中文音声",
    bufeiFolder: "步非烟",
  },
};

// ASMRmoon 账号：仅支持模块页手动登录自己的账号，不预置任何账号
// 状态通过 host.saveState / loadState 持久化，重启后仍保持登录
const AUTH_STATE_KEY = "moon_auth";
const LOGIN_REQUIRED_MESSAGE =
  "此内容需要登录 ASMRmoon：请先在模块页点「账号登录」，登录自己的账号后再访问";

let moonToken = null;
let moonTokenExpire = 0;
let moonAccountName = "";

function loadAuthState() {
  try {
    const s = host.loadState(AUTH_STATE_KEY);
    if (s && typeof s === "object") return s;
  } catch (e) {}
  return null;
}

function saveAuthState(obj) {
  try {
    host.saveState(AUTH_STATE_KEY, obj || null);
  } catch (e) {}
}

function clearMoonToken() {
  moonToken = null;
  moonTokenExpire = 0;
  moonAccountName = "";
}

function applyAuthState(st) {
  if (!st || !st.token) {
    clearMoonToken();
    return false;
  }
  moonToken = st.token;
  moonTokenExpire = st.expire || 0;
  moonAccountName = st.name || st.user || "";
  return true;
}

function hasManualLoginState(st) {
  return !!(st && st.user && st.pass);
}

// 启动时仅恢复用户手动登录后保存的状态；旧版自动兜底留下的 token-only 状态直接清除
(function restoreAuthOnLoad() {
  const st = loadAuthState();
  if (hasManualLoginState(st)) {
    applyAuthState(st);
  } else if (st) {
    clearMoonToken();
    saveAuthState(null);
  }
})();

function doMoonLogin(username, password, rememberPassword) {
  const res = host.fetch({
    url: "https://asmrmoon.com/api/auth/login",
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "User-Agent":
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
    },
    body: JSON.stringify({
      username: username,
      password: password,
    }),
  });
  if (res.status !== 200) {
    throw new Error("登录失败: HTTP " + res.status);
  }
  let data;
  try {
    data = JSON.parse(res.body);
  } catch (e) {
    throw new Error("登录响应解析失败");
  }
  if (data.code !== 200 || !data.data || !data.data.token) {
    throw new Error((data && data.message) || "登录失败");
  }
  const now = Date.now() / 1000;
  moonToken = data.data.token;
  moonTokenExpire = now + 72000; // 约 20 小时
  moonAccountName = username;
  const authState = {
    token: moonToken,
    expire: moonTokenExpire,
    name: username,
    user: username,
  };
  if (rememberPassword) {
    authState.pass = password;
    authState.manual = true;
  }
  saveAuthState(authState);
  return moonToken;
}

function ensureMoonToken(force) {
  const now = Date.now() / 1000;
  const st = loadAuthState();

  // 没有用户手动登录保存的凭据时不自动登录任何账号；公开内容走无 token 请求
  if (!hasManualLoginState(st)) {
    clearMoonToken();
    if (st) saveAuthState(null);
    return null;
  }

  if (!force && moonToken && now < moonTokenExpire - 60) return moonToken;

  // 1) 尝试用已保存状态里的 token（可能刚恢复）
  if (!force && st.token && st.expire && now < st.expire - 60) {
    applyAuthState(st);
    return moonToken;
  }

  // 2) 用用户手动登录时保存的账号密码重新登录
  try {
    return doMoonLogin(st.user, st.pass, true);
  } catch (e) {
    clearMoonToken();
    throw e;
  }
}

function authHeaders(site, forceLogin) {
  const h = {
    "Content-Type": "application/json",
    Referer: site.base + "/",
    "User-Agent":
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
  };
  if (site.key === "moon") {
    try {
      const token = ensureMoonToken(!!forceLogin);
      if (token) h.Authorization = token;
    } catch (e) {
      // 已保存登录失效时仍尝试无 token 请求（公开目录可访问）；
      // 若接口明确要求登录，下方 API 层会给出手动登录引导
    }
  }
  return h;
}

function isAuthError(res, data) {
  if (!res) return false;
  if (res.status === 401 || res.status === 403) return true;
  if (data && (data.code === 401 || data.code === 403)) return true;
  if (
    data &&
    data.message &&
    /token|登录|auth|unauthorized|未授权|过期/i.test(String(data.message))
  ) {
    return true;
  }
  return false;
}

function loginRequiredError() {
  return new Error(LOGIN_REQUIRED_MESSAGE);
}

function isLoginRequiredError(e) {
  return !!(e && String(e.message || e).indexOf("此内容需要登录 ASMRmoon") === 0);
}

function isLoggedIn() {
  const now = Date.now() / 1000;
  const st = loadAuthState();
  if (!hasManualLoginState(st)) return false;
  if (moonToken && now < moonTokenExpire - 30) return true;
  return !!(st.token && st.expire && now < st.expire - 30);
}

function currentAccountName() {
  const st = loadAuthState();
  if (!hasManualLoginState(st)) return "";
  if (moonAccountName) return moonAccountName;
  return st.name || st.user || "";
}

// 步非烟分季定义（仅 moon）
const BUFEI_SEASONS = [
  {
    id: "S1",
    name: "步非烟·第一季",
    folder: "第一季",
    desc: "步非烟 第一季（asmrgay）",
  },
  {
    id: "S2",
    name: "步非烟·第二季",
    folder: "第二季",
    desc: "步非烟 第二季（asmrgay）",
  },
  {
    id: "S3",
    name: "步非烟·第三季",
    folder: "第三季",
    desc: "步非烟 第三季（asmrgay）",
  },
  {
    id: "S4",
    name: "步非烟·第四季",
    folder: "第四季",
    desc: "步非烟 第四季（asmrgay）",
  },
];

function apiListPage(site, path, page, perPage) {
  function doFetch(forceLogin) {
    return host.fetch({
      url: site.base + "/api/fs/list",
      method: "POST",
      headers: authHeaders(site, forceLogin),
      body: JSON.stringify({
        path: path,
        password: "",
        page: page || 1,
        per_page: perPage == null ? 0 : perPage,
        refresh: false,
        order_by: "modified",
        order_direction: "desc",
      }),
    });
  }
  let res = doFetch(false);
  let data = null;
  try {
    data = JSON.parse(res.body);
  } catch (e) {
    data = null;
  }
  if (site.key === "moon" && isAuthError(res, data)) {
    clearMoonToken();
    res = doFetch(true);
    try {
      data = JSON.parse(res.body);
    } catch (e) {
      data = null;
    }
  }
  if (site.key === "moon" && isAuthError(res, data)) {
    throw loginRequiredError();
  }
  if (res.status !== 200) {
    throw new Error("列表请求失败(" + site.name + "): " + res.status);
  }
  if (!data || data.code !== 200) {
    throw new Error((data && data.message) || "列表失败(" + site.name + ")");
  }
  return data.data || { content: [], total: 0 };
}

// 翻页拉全量，避免 per_page=0 或单页截断导致内容不全
function apiList(site, path) {
  // 先尝试一次拉全
  try {
    const first = apiListPage(site, path, 1, 0);
    const content = first.content || [];
    const total = first.total || content.length;
    if (content.length >= total || content.length === 0) {
      return content;
    }
  } catch (e) {
    if (isLoginRequiredError(e)) throw e;
    // fall through to paged
  }

  const all = [];
  const seen = {};
  const perPage = 100;
  for (let page = 1; page <= 50; page++) {
    let data;
    try {
      data = apiListPage(site, path, page, perPage);
    } catch (e) {
      if (isLoginRequiredError(e)) throw e;
      break;
    }
    const batch = data.content || [];
    if (!batch.length) break;
    for (let i = 0; i < batch.length; i++) {
      const it = batch[i];
      const key = (it.is_dir ? "D:" : "F:") + (it.name || "");
      if (seen[key]) continue;
      seen[key] = true;
      all.push(it);
    }
    const total = data.total || 0;
    if (total > 0 && all.length >= total) break;
    if (batch.length < perPage) break;
  }
  return all;
}

function apiGet(site, path) {
  function doFetch(forceLogin) {
    return host.fetch({
      url: site.base + "/api/fs/get",
      method: "POST",
      headers: authHeaders(site, forceLogin),
      body: JSON.stringify({ path: path, password: "" }),
    });
  }
  let res = doFetch(false);
  let data = null;
  try {
    data = JSON.parse(res.body);
  } catch (e) {
    data = null;
  }
  if (site.key === "moon" && isAuthError(res, data)) {
    clearMoonToken();
    res = doFetch(true);
    try {
      data = JSON.parse(res.body);
    } catch (e) {
      data = null;
    }
  }
  if (site.key === "moon" && isAuthError(res, data)) {
    throw loginRequiredError();
  }
  if (res.status !== 200) {
    throw new Error("获取文件失败(" + site.name + "): " + res.status);
  }
  if (!data || data.code !== 200) {
    throw new Error((data && data.message) || "获取文件失败(" + site.name + ")");
  }
  return data.data;
}

function apiSearch(site, parent, keywords, perPage) {
  function doFetch(forceLogin) {
    return host.fetch({
      url: site.base + "/api/fs/search",
      method: "POST",
      headers: authHeaders(site, forceLogin),
      body: JSON.stringify({
        parent: parent || "/",
        keywords: keywords || "",
        scope: 0,
        page: 1,
        per_page: perPage || 2000,
        password: "",
      }),
    });
  }
  let res = doFetch(false);
  let data = null;
  try {
    data = JSON.parse(res.body);
  } catch (e) {
    return [];
  }
  if (site.key === "moon" && isAuthError(res, data)) {
    clearMoonToken();
    res = doFetch(true);
    try {
      data = JSON.parse(res.body);
    } catch (e) {
      return [];
    }
  }
  if (site.key === "moon" && isAuthError(res, data)) {
    throw loginRequiredError();
  }
  if (res.status !== 200 || !data || data.code !== 200) return [];
  return (data.data && data.data.content) || [];
}

function isAudio(name) {
  // 含 HLS(.m3u8) 与常见音视频：不少创作者整夹只有 m3u8
  const lower = (name || "").toLowerCase();
  return (
    lower.endsWith(".mp3") ||
    lower.endsWith(".m4a") ||
    lower.endsWith(".flac") ||
    lower.endsWith(".wav") ||
    lower.endsWith(".ogg") ||
    lower.endsWith(".aac") ||
    lower.endsWith(".wma") ||
    lower.endsWith(".opus") ||
    lower.endsWith(".ape") ||
    lower.endsWith(".m3u8") ||
    lower.endsWith(".mp4") ||
    lower.endsWith(".m4v") ||
    lower.endsWith(".webm") ||
    lower.endsWith(".mkv") ||
    lower.endsWith(".ts")
  );
}

function mediaTypeOf(name) {
  const lower = (name || "").toLowerCase();
  if (
    lower.endsWith(".m3u8") ||
    lower.endsWith(".mp4") ||
    lower.endsWith(".m4v") ||
    lower.endsWith(".webm") ||
    lower.endsWith(".mkv") ||
    lower.endsWith(".ts")
  ) {
    return "video";
  }
  return "audio";
}

function sortByName(a, b) {
  // 前缀字母（A/B）+ 数字 排序，保证 B001 在 B037 前，且同号按文件名
  const ma = a.name.match(/^([A-Za-z]*)(\d+)/);
  const mb = b.name.match(/^([A-Za-z]*)(\d+)/);
  const pa = ma ? ma[1] : "";
  const pb = mb ? mb[1] : "";
  if (pa !== pb) return pa.localeCompare(pb);
  const na = ma ? parseInt(ma[2], 10) : 99999;
  const nb = mb ? parseInt(mb[2], 10) : 99999;
  if (na !== nb) return na - nb;
  return a.name.localeCompare(b.name, "zh");
}

// 从最近更新到旧（modified 降序），时间相同则回退到名称排序
function sortByModifiedDesc(a, b) {
  const ta = a.modified || a.created || "";
  const tb = b.modified || b.created || "";
  if (ta > tb) return -1;
  if (ta < tb) return 1;
  return sortByName(a, b);
}

function stripExt(name) {
  return String(name || "").replace(
    /\.(mp3|m4a|flac|wav|ogg|aac|wma|opus|ape|m3u8|mp4|m4v|webm|mkv|ts)$/i,
    ""
  );
}

function cleanTitleText(raw) {
  let s = String(raw || "").trim();
  // 去掉文件名里重复的「ASMR / 中文音声」类前缀（所有分区通用）
  const prefixes = [
    /^ASMR[_\s\-]*中文音声[_\s\-]*/i,
    /^ASMR中文音声[_\s\-]*/i,
    /^中文音声[_\s\-]*/i,
    /^ASMR[_\s\-]*/i,
    /^【ASMR】[_\s\-]*/i,
    /^\[ASMR\][_\s\-]*/i,
  ];
  let prev = "";
  while (s !== prev) {
    prev = s;
    for (let i = 0; i < prefixes.length; i++) {
      s = s.replace(prefixes[i], "");
    }
    s = s.replace(/^[\s_\-·.]+/, "").trim();
  }
  // 去掉开头的耳机等装饰符号
  s = s.replace(/^[🎧🔊🎵🎤]+\s*/, "").trim();
  return s || String(raw || "").trim();
}

function episodeTitle(name, index) {
  // 连续序号 + 精简后的标题（全分区统一去掉冗余前缀）
  const seq = String(index + 1).padStart(3, "0");
  const raw = cleanTitleText(stripExt(name));
  return seq + " · " + raw;
}

// 普通创作者：list 递归收集（最多 4 层），失败则 search 兜底
function collectEpisodesFromItems(items, folderPath, depth) {
  const eps = [];
  if (!items || depth > 4) return eps;
  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    if (!item.is_dir && isAudio(item.name)) {
      eps.push({
        name: item.name,
        path: folderPath + "/" + item.name,
        size: item.size || 0,
        modified: item.modified || item.created || "",
      });
    } else if (item.is_dir) {
      const subPath = folderPath + "/" + item.name;
      let sub = [];
      try {
        sub = apiList(siteRef.current, subPath);
      } catch (e) {
        if (isLoginRequiredError(e)) throw e;
        continue;
      }
      const nested = collectEpisodesFromItems(sub, subPath, depth + 1);
      for (let j = 0; j < nested.length; j++) eps.push(nested[j]);
    }
  }
  return eps;
}

// 供递归使用的站点引用
const siteRef = { current: null };

function collectEpisodesList(site, folderPath) {
  siteRef.current = site;
  let items = [];
  try {
    items = apiList(site, folderPath);
  } catch (e) {
    if (isLoginRequiredError(e)) throw e;
    items = [];
  }
  let eps = collectEpisodesFromItems(items, folderPath, 1);

  // 仅当 list 完全为空时才 search 一次兜底（避免每次详情都狂搜拖慢速度）
  if (!eps.length) {
    const parts = folderPath.split("/");
    const creator = parts[parts.length - 1] || "";
    if (creator) {
      const seen = {};
      let found = [];
      try {
        found = apiSearch(site, site.root || "/", creator, 100);
      } catch (e) {
        if (isLoginRequiredError(e)) throw e;
        found = [];
      }
      for (let i = 0; i < found.length; i++) {
        const f = found[i];
        if (f.is_dir || !isAudio(f.name)) continue;
        const parent = f.parent || "";
        if (parent.indexOf("/" + creator) < 0 && parent !== folderPath) continue;
        const fullPath = parent + "/" + f.name;
        if (seen[fullPath]) continue;
        seen[fullPath] = true;
        eps.push({
          name: f.name,
          path: fullPath,
          size: f.size || 0,
          modified: f.modified || f.created || "",
        });
      }
    }
  }

  // 内容从最近更新到旧
  eps.sort(sortByModifiedDesc);
  return eps;
}

// 步非烟：改用 asmrgay，目录可 list，速度快且完整
function collectBufeiSeason(seasonId) {
  let season = null;
  for (let i = 0; i < BUFEI_SEASONS.length; i++) {
    if (BUFEI_SEASONS[i].id === seasonId) {
      season = BUFEI_SEASONS[i];
      break;
    }
  }
  if (!season) return [];

  const site = SITES.gay;
  const folderPath = site.root + "/" + site.bufeiFolder + "/" + season.folder;
  // 直接 list 递归，不再对 moon 做上百次 search
  return collectEpisodesList(site, folderPath);
}


const creatorCache = {};
function listCreators(site) {
  if (creatorCache[site.key]) return creatorCache[site.key];
  const items = apiList(site, site.root);
  const dirs = [];
  for (let i = 0; i < items.length; i++) {
    if (items[i].is_dir) {
      const n = items[i].name;
      // 步非烟单独放「步非烟」分区，创作者列表里跳过
      if (n.indexOf("步非烟") >= 0) continue;
      dirs.push({
        name: n,
        modified: items[i].modified || items[i].created || "",
      });
    }
  }
  // 创作者列表从最近更新到旧
  dirs.sort(function (a, b) {
    if (a.modified > b.modified) return -1;
    if (a.modified < b.modified) return 1;
    return a.name.localeCompare(b.name, "zh");
  });
  const names = dirs.map(function (d) {
    return d.name;
  });
  creatorCache[site.key] = names;
  return names;
}

function makeSourceId(siteKey, name) {
  return siteKey + ":" + name;
}

function makeBufeiSourceId(seasonId) {
  return "gay:bufei:" + seasonId;
}

function parseSourceId(sourceId) {
  const s = String(sourceId || "");
  if (s.indexOf("gay:bufei:") === 0 || s.indexOf("moon:bufei:") === 0) {
    const sid = s.indexOf("gay:bufei:") === 0
      ? s.slice("gay:bufei:".length)
      : s.slice("moon:bufei:".length);
    return {
      type: "bufei",
      siteKey: "gay",
      seasonId: sid,
    };
  }
  const idx = s.indexOf(":");
  if (idx <= 0) return null;
  return {
    type: "creator",
    siteKey: s.slice(0, idx),
    name: s.slice(idx + 1),
  };
}

// 封面白名单：仅官网实际存在 img/{名}.webp 的创作者（已实测 50 个）
// 不在名单里的不设 cover，避免 App 对 404 超时导致卡顿
const COVER_NAMES = new Set([
  "黧落大总攻",
  "摇摇星光",
  "迟早早",
  "芝恩㱏",
  "烛灵儿",
  "桥桥超温柔",
  "幼花yola",
  "妮可船长",
  "兰兰小苍",
  "林三岁",
  "林暮色",
  "小馨又没睡觉",
  "扶桑大红花",
  "酸柚粥sayo",
  "是噗sugar啊",
  "露珀塔",
  "林晓蜜",
  "轩子巨2兔",
  "苏米米w",
  "催眠听晚",
  "小鸟大王",
  "催眠红茶",
  "白水Jimmy",
  "Jok",
  "暴走蛋子",
  "想睡觉",
  "希丝奈cisne",
  "玛奇March",
  "奈兔sama",
  "洛萝贝",
  "是喵宝呀",
  "秋水",
  "AD学姐",
  "三点水社",
  "婉儿别闹",
  "梵拉",
  "龙眠旅社",
  "鲨鲨才不困",
  "小元",
  "南晚姐姐",
  "在下月十一",
  "Flora圆圆",
  "圈圈",
  "费莉西亚",
  "三酉酒",
  "焱绯",
  "月一姐姐",
  "七巧想不出名字了",
  "幽荧大人",
  "North"
]);

// 无官方封面时，在用户提供的自定义封面中按名字轮换
// 自定义封面放在本模块仓库 covers/ 下，走 jsDelivr CDN（与软件拉模块同一 CDN）
// 原先放在外部图床，手机端连不上导致封面不显示，1.0.4 起改仓库 CDN
const NEUTRAL_COVERS = [
  "https://cdn.jsdelivr.net/gh/Mnyyds/zh-asmr-merged@main/covers/cover-01.jpg",
  "https://cdn.jsdelivr.net/gh/Mnyyds/zh-asmr-merged@main/covers/cover-02.jpg",
  "https://cdn.jsdelivr.net/gh/Mnyyds/zh-asmr-merged@main/covers/cover-03.jpg",
  "https://cdn.jsdelivr.net/gh/Mnyyds/zh-asmr-merged@main/covers/cover-04.jpg",
  "https://cdn.jsdelivr.net/gh/Mnyyds/zh-asmr-merged@main/covers/cover-05.jpg",
  "https://cdn.jsdelivr.net/gh/Mnyyds/zh-asmr-merged@main/covers/cover-06.jpg",
  "https://cdn.jsdelivr.net/gh/Mnyyds/zh-asmr-merged@main/covers/cover-07.jpg",
  "https://cdn.jsdelivr.net/gh/Mnyyds/zh-asmr-merged@main/covers/cover-08.jpg",
  "https://cdn.jsdelivr.net/gh/Mnyyds/zh-asmr-merged@main/covers/cover-09.jpg",
  "https://cdn.jsdelivr.net/gh/Mnyyds/zh-asmr-merged@main/covers/cover-10.jpg",
  "https://cdn.jsdelivr.net/gh/Mnyyds/zh-asmr-merged@main/covers/cover-11.jpg",
  "https://cdn.jsdelivr.net/gh/Mnyyds/zh-asmr-merged@main/covers/cover-12.jpg"
];

function neutralCoverByIndex(index) {
  const list = NEUTRAL_COVERS;
  if (!list.length) return "";
  const i = index < 0 ? 0 : index;
  return list[i % list.length];
}

// 按该站创作者列表中「无官网封面」的固定次序取序号（列表/详情一致，不会换图）
function neutralIndexFor(siteKey, name) {
  if (!name || COVER_NAMES.has(name)) return null;
  if (!SITES[siteKey]) return 0;
  let all = [];
  try {
    all = listCreators(SITES[siteKey]);
  } catch (e) {
    return 0;
  }
  let ni = 0;
  for (let i = 0; i < all.length; i++) {
    if (COVER_NAMES.has(all[i])) continue;
    if (all[i] === name) return ni;
    ni++;
  }
  return 0;
}

function coverOf(name, siteKey) {
  if (!name) return "";
  let key = String(name);
  if (key.indexOf("步非烟") === 0) key = "步非烟";
  if (COVER_NAMES.has(key)) {
    try {
      return "https://asmrmoon.com/img/" + encodeURIComponent(key) + ".webp";
    } catch (e) {
      /* fallthrough */
    }
  }
  // 无官网封面：按分区列表顺序固定取用户图
  const ni = neutralIndexFor(siteKey || "moon", name);
  if (ni == null) return "";
  return neutralCoverByIndex(ni);
}

function withCover(d, cover) {
  const c = cover || "";
  if (c) {
    d.cover = c;
    d.coverUrl = c;
  }
  return d;
}

function dramaOfCreator(siteKey, name) {
  return withCover(
    {
      id: host.dramaId(makeSourceId(siteKey, name)),
      source: host.source,
      sourceId: makeSourceId(siteKey, name),
      title: name,
      name: name,
      desc: "",
      intro: "中文音声创作者「" + name + "」。",
      categoryName: "",
      tags: ["ASMR", "中文音声", name],
    },
    coverOf(name, siteKey)
  );
}

function dramaOfBufeiSeason(season) {
  let intro = (season.desc || "").trim();
  if (intro) intro += "。";
  return withCover(
    {
      id: host.dramaId(makeBufeiSourceId(season.id)),
      source: host.source,
      sourceId: makeBufeiSourceId(season.id),
      title: season.name,
      name: season.name,
      desc: "",
      intro: intro,
      categoryName: "",
      tags: ["ASMR", "步非烟", "中文音声", season.id],
      badge: "步非烟",
    },
    coverOf("步非烟")
  );
}

module.exports = {
  // 声明 cover 能力后，App 会回调此函数补封面
  coverAddress: function (drama, sourceId) {
    let name = "";
    if (drama && drama.title) name = drama.title;
    if (drama && drama.sourceId) {
      const p = parseSourceId(drama.sourceId);
      if (p) {
        if (p.type === "bufei") name = "步非烟";
        else if (p.name) name = p.name;
      }
    }
    if (!name && sourceId) {
      const p = parseSourceId(sourceId);
      if (p) {
        if (p.type === "bufei") name = "步非烟";
        else if (p.name) name = p.name;
      }
    }
    let siteKey = "moon";
    if (drama && drama.sourceId) {
      const p = parseSourceId(drama.sourceId);
      if (p && p.siteKey) siteKey = p.siteKey;
    } else if (sourceId) {
      const p = parseSourceId(sourceId);
      if (p && p.siteKey) siteKey = p.siteKey;
    }
    return coverOf(name, siteKey);
  },

  categories: function () {
    return [
      { id: "moon", name: "中文音声ASMRmoon" },
      { id: "gay", name: "中文音声ASMRgay" },
      { id: "bufei", name: "步非烟" },
    ];
  },

  validCategory: function (category) {
    return (
      category === "all" ||
      category === "moon" ||
      category === "gay" ||
      category === "bufei" ||
      category === "" ||
      category == null
    );
  },

  catalogPage: function (page, category) {
    if (category === "" || category == null) category = "all";
    if (!this.validCategory(category)) throw new Error("无此分类");

    if (category === "bufei") {
      if (page > 1) return { items: [], hasMore: false };
      return {
        items: BUFEI_SEASONS.map(dramaOfBufeiSeason),
        hasMore: false,
      };
    }

    if (category === "moon" || category === "gay") {
      const site = SITES[category];
      const all = listCreators(site);
      const start = (page - 1) * PAGE_SIZE;
      if (start >= all.length) return { items: [], hasMore: false };
      const slice = all.slice(start, start + PAGE_SIZE);
      return {
        items: slice.map(function (name) {
          return dramaOfCreator(site.key, name);
        }),
        hasMore: start + PAGE_SIZE < all.length,
      };
    }

    // 全部
    const moonList = listCreators(SITES.moon).map(function (n) {
      return { type: "creator", siteKey: "moon", name: n };
    });
    const gayList = listCreators(SITES.gay).map(function (n) {
      return { type: "creator", siteKey: "gay", name: n };
    });
    const bufeiItems = BUFEI_SEASONS.map(function (s) {
      return { type: "bufei", season: s };
    });
    const combined = bufeiItems.concat(moonList).concat(gayList);
    const start = (page - 1) * PAGE_SIZE;
    if (start >= combined.length) return { items: [], hasMore: false };
    const slice = combined.slice(start, start + PAGE_SIZE);
    const items = slice.map(function (x) {
      if (x.type === "bufei") return dramaOfBufeiSeason(x.season);
      return dramaOfCreator(x.siteKey, x.name);
    });
    return {
      items: items,
      hasMore: start + PAGE_SIZE < combined.length,
    };
  },

  search: function (page, query) {
    if (page > 1 || !query || !String(query).trim()) {
      return { items: [], hasMore: false };
    }
    const q = String(query).trim().toLowerCase();
    const matched = [];

    if (
      q.indexOf("步非") >= 0 ||
      q.indexOf("bufei") >= 0 ||
      q.indexOf("第一季") >= 0 ||
      q.indexOf("第二季") >= 0 ||
      q.indexOf("第三季") >= 0 ||
      q.indexOf("第四季") >= 0
    ) {
      for (let i = 0; i < BUFEI_SEASONS.length; i++) {
        const s = BUFEI_SEASONS[i];
        matched.push({ type: "bufei", season: s });
      }
    }

    ["moon", "gay"].forEach(function (key) {
      const site = SITES[key];
      let creators = [];
      try {
        creators = listCreators(site);
      } catch (e) {
        return;
      }
      for (let i = 0; i < creators.length; i++) {
        const name = creators[i];
        if (name.toLowerCase().indexOf(q) >= 0) {
          matched.push({ type: "creator", siteKey: key, name: name });
        }
      }
    });

    // 标题搜索：用站点 search 接口搜音频标题，归到所属创作者
    ["moon", "gay"].forEach(function (key) {
      const site = SITES[key];
      let hits = [];
      try { hits = apiSearch(site, site.root, String(query).trim(), 200); } catch (e) { return; }
      const seen = {};
      for (let i = 0; i < hits.length; i++) {
        const h = hits[i];
        const path = h.parent || h.path || "";
        const parts = String(path).split("/").filter(Boolean);
        // root 如 /中文音声 或 /asmr/中文音声，下一段是创作者
        const rootParts = site.root.split("/").filter(Boolean);
        let creator = "";
        if (parts.length > rootParts.length) creator = parts[rootParts.length];
        if (!creator || creator.indexOf("步非烟") >= 0) continue;
        if (seen[creator]) continue;
        seen[creator] = 1;
        let exists = false;
        for (let j = 0; j < matched.length; j++) {
          if (matched[j].type === "creator" && matched[j].siteKey === key && matched[j].name === creator) exists = true;
        }
        if (!exists) matched.push({ type: "creator", siteKey: key, name: creator });
      }
    });

    const items = matched.map(function (x) {
      if (x.type === "bufei") return dramaOfBufeiSeason(x.season);
      return dramaOfCreator(x.siteKey, x.name);
    });
    return { items: items, hasMore: false };
  },

  detail: function (sourceId) {
    if (!sourceId || !String(sourceId).trim()) {
      throw new Error("剧集 ID 为空");
    }
    const parsed = parseSourceId(sourceId);
    if (!parsed) throw new Error("无效的剧集 ID: " + sourceId);

    let eps = [];
    let d = null;

    if (parsed.type === "bufei") {
      eps = collectBufeiSeason(parsed.seasonId);
      let season = null;
      for (let i = 0; i < BUFEI_SEASONS.length; i++) {
        if (BUFEI_SEASONS[i].id === parsed.seasonId) {
          season = BUFEI_SEASONS[i];
          break;
        }
      }
      if (!season) throw new Error("未知季: " + parsed.seasonId);
      d = dramaOfBufeiSeason(season);
      if (!eps.length) {
        throw new Error("该季暂未找到音频文件，请稍后重试");
      }
    } else {
      if (!SITES[parsed.siteKey]) {
        throw new Error("无效站点: " + parsed.siteKey);
      }
      const site = SITES[parsed.siteKey];
      const folderPath = site.root + "/" + parsed.name;
      eps = collectEpisodesList(site, folderPath);
      if (!eps.length) {
        try {
          apiList(site, folderPath);
        } catch (e) {
          if (isLoginRequiredError(e)) throw e;
          throw new Error(
            "找不到创作者: " + parsed.name + " (" + site.name + ")"
          );
        }
        throw new Error("该目录下没有音频文件");
      }
      d = dramaOfCreator(parsed.siteKey, parsed.name);
    }

    const chapters = [];
    for (let i = 0; i < eps.length; i++) {
      const e = eps[i];
      chapters.push({
        id: host.chapterId(sourceId, e.path),
        source: host.source,
        title: episodeTitle(e.name, i),
        currentEpisode: i + 1,
        mediaType: mediaTypeOf(e.name),
        pageUrl: e.path,
      });
    }
    d.totalEpisode = chapters.length;
    return { drama: d, chapters: chapters };
  },

  resolveMedia: function (task) {
    let path = null;
    let siteKey = "moon";

    if (task && task.chapter) {
      if (task.chapter.pageUrl) path = task.chapter.pageUrl;
      if (task.chapter.id) {
        const cid = String(task.chapter.id);
        if (cid.indexOf("gay:") >= 0) siteKey = "gay";
        else if (cid.indexOf("moon:") >= 0) siteKey = "moon";
      }
    }
    if (!path && task && task.pageUrl) path = task.pageUrl;

    if (task && task.drama && task.drama.sourceId) {
      const p = parseSourceId(task.drama.sourceId);
      if (p) {
        if (p.type === "bufei") siteKey = "gay";
        else if (p.siteKey) siteKey = p.siteKey;
      }
    }
    if (path && path.indexOf("/asmr/") === 0) siteKey = "gay";

    if (!path) {
      throw new Error("无法解析媒体路径，请重新打开详情页");
    }

    const site = SITES[siteKey] || SITES.moon;
    const info = apiGet(site, path);
    if (!info || !info.raw_url) {
      throw new Error("未获取到播放地址");
    }
    return {
      url: info.raw_url,
      headers: {
        Referer: site.base + "/",
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
      },
    };
  },

  // 模块页「账号登录 / 退出登录」入口（需在 capabilities 声明 account）
  account: function (command, payload) {
    const cmd = command || "";
    if (cmd === "" || cmd === "status") {
      if (isLoggedIn()) {
        return {
          loggedIn: true,
          name: currentAccountName() || "已登录",
        };
      }
      return {
        loggedIn: false,
        name: "",
        hint: "请登录自己的 ASMRmoon 账号后访问完整内容；未登录时仅可访问公开内容",
        fields: [
          {
            key: "identifier",
            label: "邮箱",
            type: "text",
            required: true,
            hint: "ASMRmoon 注册邮箱",
          },
          {
            key: "password",
            label: "密码",
            type: "password",
            required: true,
          },
        ],
      };
    }
    if (cmd === "login") {
      const p = payload || {};
      const user = String(p.identifier || p.username || p.email || "").trim();
      const pass = String(p.password || "");
      if (!user || !pass) {
        throw new Error("请输入邮箱和密码");
      }
      doMoonLogin(user, pass, true);
      // 额外保存密码以便 token 过期后自动重登（仅本模块本地）
      const st = loadAuthState() || {};
      st.user = user;
      st.pass = pass;
      st.manual = true;
      st.name = user;
      saveAuthState(st);
      return {
        loggedIn: true,
        name: user,
      };
    }
    if (cmd === "logout") {
      clearMoonToken();
      saveAuthState(null);
      return {
        loggedIn: false,
        name: "",
      };
    }
    throw new Error("未知账号命令: " + cmd);
  },
};
