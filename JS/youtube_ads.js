/**
 * ============================================================
 *  YouTube 去广告 · Quantumult X 响应体脚本
 *  类型：script-response-body  (http-response)
 * ============================================================
 *
 *  原理说明：
 *  YouTube 并没有一个独立的「广告接口」可以一断了之。广告单是直接
 *  塞在正常接口的 JSON 里的：
 *
 *    /youtubei/v1/player  → adPlacements / playerAds / adSlots
 *    /youtubei/v1/next    → contents 数组里混着 adSlotRenderer、promotedVideoRenderer
 *    /youtubei/v1/search  → promotedSparklesWebRenderer、bannerPromoRenderer
 *    /youtubei/v1/browse  → 首页/推荐流的推广位
 *
 *  播放器拿到响应后如果发现 adPlacements 为空，就直接起播，
 *  不会再向 googlevideo 请求广告分片。所以在 JSON 层删除即可。
 *
 *  可调参数：
 *    TOP_AD_FIELDS     → 整个删掉的字段名（任意层级）
 *    AD_RENDERER_KEYS  → 数组里「唯一 key 是它」的节点整条丢弃
 *    DEBUG             → true 时在 QX 日志里打印命中情况
 * ============================================================
 */

const DEBUG = false;

// 播放器 / 信息流里承载广告的字段，出现就删
const TOP_AD_FIELDS = [
  'adPlacements',
  'playerAds',
  'adSlots',
  'adBreakHeartbeatParams',
  'adBreakParams',
  'adSignalsInfo',
  'importantForAds',
  'playerLegacyDesktopWatchAdsRenderer',
];

// 数组元素形如 { adSlotRenderer: {...} } 时，属于纯广告节点，整条丢掉
const AD_RENDERER_KEYS = new Set([
  'adSlotRenderer',
  'adSlotAndLayoutMetadata',
  'displayAdRenderer',
  'inFeedAdLayoutRenderer',
  'promotedSparklesWebRenderer',
  'promotedSparklesTextSearchRenderer',
  'promotedVideoRenderer',
  'compactPromotedVideoRenderer',
  'promoted16x9Renderer',
  'bannerPromoRenderer',
  'statementBannerRenderer',
  'brandVideoShelfRenderer',
  'brandVideoSingletonRenderer',
  'videoMastheadAdV3Renderer',
  'adThumbnailRenderer',
  'adEngagementPanelRenderer',
]);

/**
 * 判断数组元素是不是「纯广告节点」：
 * 只有一个 key，且这个 key 在广告渲染器名单里。
 * 保守起见只丢这种，避免误删带正常内容的复合节点。
 */
function isAdOnlyNode(node) {
  if (!node || typeof node !== 'object' || Array.isArray(node)) return false;
  const keys = Object.keys(node);
  if (keys.length !== 1) return false;
  return AD_RENDERER_KEYS.has(keys[0]);
}

/**
 * 递归清洗。返回新对象，不改原对象。
 */
function scrub(node) {
  if (Array.isArray(node)) {
    const out = [];
    for (let i = 0; i < node.length; i++) {
      const item = node[i];
      if (isAdOnlyNode(item)) continue;
      out.push(scrub(item));
    }
    return out;
  }

  if (node && typeof node === 'object') {
    const out = {};
    const keys = Object.keys(node);
    for (let i = 0; i < keys.length; i++) {
      const key = keys[i];
      if (TOP_AD_FIELDS.indexOf(key) !== -1) continue;
      out[key] = scrub(node[key]);
    }
    return out;
  }

  return node;
}

(function main() {
  let body = $response && $response.body;

  // 有的情况下 body 已经是对象了，兼容一下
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
    // 不是 JSON（比如某个接口返回了空串），原样放行
    $done({});
    return;
  }

  if (!json || typeof json !== 'object') {
    $done({});
    return;
  }

  const cleaned = scrub(json);
  const out = JSON.stringify(cleaned);

  if (DEBUG) {
    console.log(
      '[YouTube去广告] ' + $request.url +
      ' | 原长 ' + body.length + ' → ' + out.length
    );
  }

  $done({ body: out });
})();
