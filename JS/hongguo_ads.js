/**
 * ============================================================
 *  红果短剧 去广告 · Quantumult X 响应体脚本
 *  类型：script-response-body  (http-response)
 * ============================================================
 *
 *  ⚠️ 先看清楚定位：
 *  红果的广告是字节「巨量引擎」下发的，入口是
 *      ad.zijieapi.com/api/ad/v1/recall_ads/...
 *  会被 TTNet 调度到 ads3-normal-lq.zijieapi.com 这类节点，
 *  另有穿山甲（Pangle）SDK 和广点通作为补充通道。
 *  开屏 / 激励视频 / 插屏 / 信息流 / 直播 / 章节末广告
 *  都由同一套域名下发 —— 所以**域名 REJECT 才是主力**（见 adblock.conf）。
 *
 *  这个脚本是给「REJECT 导致 App 反复重试 / 转圈」时准备的温和替代：
 *  不掐断连接，而是让广告接口返回一个空结果，SDK 判定「无广告可用」。
 *  开启方式：注释掉 adblock.conf 里对应的 REJECT 行，打开 rewrite 那一行。
 *
 *  它做三件事：
 *   1. 命中广告类 URL 时直接返回空 JSON
 *   2. 递归删除 key 命中广告命名规则的字段（ad_info / adList / splash_ad ...）
 *   3. 丢弃数组里「整条都是广告字段」的元素
 *
 *  可调参数在下面 CONFIG 区，注释写清楚了。
 * ============================================================
 */

const CONFIG = {
  // 打印日志到 Quantumult X 的日志面板，排查时开
  DEBUG: false,

  // 第 1 条：命中这些 URL 时直接返回 EMPTY_BODY
  // 如果你发现红果出现「暂无广告 / 请稍后再试」的异常弹窗，改成 false
  URL_BLOCK_ENABLED: true,

  URL_BLOCK_PATTERNS: [
    // 巨量引擎广告下发（红果主力）
    /zijieapi\.com\/api\/ad/i,
    /recall_ads/i,
    /ads[0-9]*(-[a-z0-9]+)*\.zijieapi\.com/i,
    // 通用广告路径
    /\/ad(s)?\//i,
    /\/advert/i,
    /\/ad_?(api|config|list|info|get|load)/i,
    /splash/i,
    /(^|[^a-z])adunit/i,
    // 穿山甲 / 聚合
    /pangolin/i,
    /gromore/i,
    /pangle/i,
  ],

  // 被拦空时返回的内容。{} 最不刺激 SDK，一般会被当成「无广告可用」
  EMPTY_BODY: '{}',
};

// ------------------------------------------------------------
// 广告字段识别
// ------------------------------------------------------------

// 完整单词命中即判广告（注意：是 token 相等，不是包含）
const AD_TOKENS = new Set([
  'ad', 'ads', 'advert', 'adverts', 'advertise', 'advertisement',
  'advertising', 'adsense', 'adsorption',
  'pangle', 'gromore', 'pangolin', 'csj',
  'gdt', 'splash', 'rewardvideo',
]);

// 前缀命中即判广告：adinfo / adslot / adunit / adlist ...
const AD_PREFIX = /^ad(s|vert|unit|slot|id|type|count|list|info|data|log|track|param|config|setting|source|request|response|show|hide|style|pos|time|interval|num|key|value|tag|flag)([A-Z_]|$)/i;

/**
 * 把 key 切成 token：adUnitId → [ad, unit, id]；ad_info → [ad, info]
 */
function tokenize(key) {
  return String(key)
    .replace(/([a-z0-9])([A-Z])/g, '$1_$2')
    .split(/[^a-zA-Z0-9]+/)
    .filter(Boolean)
    .map(function (t) { return t.toLowerCase(); });
}

function isAdKey(key) {
  const tokens = tokenize(key);
  if (!tokens.length) return false;
  for (let i = 0; i < tokens.length; i++) {
    if (AD_TOKENS.has(tokens[i])) return true;
  }
  return AD_PREFIX.test(key);
}

/**
 * 整个对象都是广告字段 → 认为这一条就是广告，直接丢
 */
function isAllAdObject(node) {
  if (!node || typeof node !== 'object' || Array.isArray(node)) return false;
  const keys = Object.keys(node);
  if (!keys.length) return false;
  for (let i = 0; i < keys.length; i++) {
    if (!isAdKey(keys[i])) return false;
  }
  return true;
}

let removedCount = 0;

function scrub(node) {
  if (Array.isArray(node)) {
    const out = [];
    for (let i = 0; i < node.length; i++) {
      if (isAllAdObject(node[i])) {
        removedCount++;
        continue;
      }
      out.push(scrub(node[i]));
    }
    return out;
  }

  if (node && typeof node === 'object') {
    const out = {};
    const keys = Object.keys(node);
    for (let i = 0; i < keys.length; i++) {
      const key = keys[i];
      if (isAdKey(key)) {
        removedCount++;
        continue;
      }
      out[key] = scrub(node[key]);
    }
    return out;
  }

  return node;
}

// ------------------------------------------------------------
// 主流程
// ------------------------------------------------------------

(function main() {
  const url = ($request && $request.url) || '';

  // 第 1 条：明确的广告接口，直接空响应
  if (CONFIG.URL_BLOCK_ENABLED) {
    for (let i = 0; i < CONFIG.URL_BLOCK_PATTERNS.length; i++) {
      if (CONFIG.URL_BLOCK_PATTERNS[i].test(url)) {
        if (CONFIG.DEBUG) {
          console.log('[红果去广告] 拦截广告接口 → ' + url);
        }
        $done({ body: CONFIG.EMPTY_BODY });
        return;
      }
    }
  }

  let body = $response && $response.body;

  if (body && typeof body === 'object') {
    try {
      body = JSON.stringify(body);
    } catch (e) {
      $done({});
      return;
    }
  }

  if (typeof body !== 'string' || body.length < 2) {
    $done({});
    return;
  }

  let json;
  try {
    json = JSON.parse(body);
  } catch (e) {
    $done({});
    return;
  }

  if (!json || typeof json !== 'object') {
    $done({});
    return;
  }

  const cleaned = scrub(json);
  const out = JSON.stringify(cleaned);

  if (CONFIG.DEBUG && removedCount > 0) {
    console.log(
      '[红果去广告] ' + url +
      ' | 删除 ' + removedCount + ' 个广告字段 | ' +
      body.length + ' → ' + out.length
    );
  }

  // 一个字段都没动就别改了，省得动到不该动的接口
  if (removedCount === 0) {
    $done({});
    return;
  }

  $done({ body: out });
})();
