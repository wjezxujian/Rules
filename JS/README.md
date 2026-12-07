# Quantumult X 去广告：YouTube + 红果短剧

两个响应体脚本 + 一份配置片段。YouTube 走「JSON 层摘广告单」，红果走「域名拦截」。

> 更新于 2026-12-07：红果的广告域名已按实测抓包结果修正（见下方「红果的广告到底从哪来」）。

## 文件

| 文件 | 类型 | 作用 |
|---|---|---|
| `youtube_ads.js` | `script-response-body` | 清洗 `/youtubei/v1/player`、`/next`、`/browse`、`/search` 响应中的 `adPlacements`、`playerAds`、`adSlots` 及各类 `*AdRenderer` 节点 |
| `hongguo_ads.js` | `script-response-body` | 备用的温和方案：让广告接口返回 `{}`，而不是掐断连接 |
| `adblock.conf` | 配置片段 | `[rewrite_local]` + `[filter_local]` + `[mitm]` 三段，合并进你自己的配置 |

## 安装

1. 把 `.js` 传到你能直接访问的地方（GitHub raw / Gist 都行），拿到直链。
2. 打开 `adblock.conf`，把 `https://raw.githubusercontent.com/USER/REPO/main/...` 换成你的真实直链。
3. QX → 配置文件 → 编辑，三段分别合并进同名 section（`[mitm]` 的 `hostname` 用 `%APPEND%` 追加，别覆盖原有的）。
4. 保存 → 重载 → **信任 MITM 证书**（设置 → MitM 生成并安装 → 再去「设置 → 通用 → 关于本机 → 证书信任设置」手动打开完全信任）。
5. 验证 YouTube：播一个长视频，QX 日志里应出现 `player` 请求被 rewrite 命中，起播前没有广告。

## 原理

**YouTube** 没有独立的广告接口。广告单塞在正常 JSON 响应里：`player` 里的 `adPlacements` / `playerAds`，`next` 和 `search` 列表里混着的 `adSlotRenderer`、`promotedVideoRenderer`。清空这些字段后播放器直接起播，压根不会去 `googlevideo` 拉广告分片——所以改响应体就够，不用碰视频 CDN。

**红果** 相反，广告是独立域名下发的，所以靠域名 `REJECT` 解决。

## 红果的广告到底从哪来

依据 2026-11 对红果 Android 7.4.1.32 的抓包（包名 `com.phoenix.read`）：

```
ad.zijieapi.com/api/ad/v1/recall_ads/banner/
   └─ TTNet 调度 → ads3-normal-lq.zijieapi.com
```

开屏、激励视频、插屏、信息流、直播、章节末广告**都由这一套域名下发**，所以拦掉 `ad.zijieapi.com` 和 `ads*.zijieapi.com` 就能一次覆盖，不用逐个广告位处理。实测拦截后视频播放不受影响。

配套的还有 `ad.oceanengine.com`、广告素材签名 `p3-ad-sign.byteimg.com`、第三方监测 `kuiniuca.com`、开屏 `splash.click`。

> 这是第三方实测结论，建议你用 QX 的「网络活动」自己复核一遍——红果换域名的频率不低。

## 坑

**1. 域名必须走代理，不能 DIRECT。**
MITM 只解密经过 QX 的流量。分流规则里要是有更靠前的 DIRECT 把 `youtube.com` 抢走，脚本永远不触发。

**2. 证书要单独去「关于本机 → 证书信任设置」开开关。**
装完描述文件不算完。这步漏了的表现是 YouTube 直接报网络错误，很容易误判成脚本写错。

**3. 穿山甲有轮换域名，只拦主域会「拦了还有广告」。**
`pangolin-sdk-toutiao.com` 不可用时 SDK 会依次重试 `pangolin-sdk-toutiao1.com` ~ `-toutiao4.com`，还有 `-b.com`、`pangolin-x.com`、`csjplatform.com`。`adblock.conf` 里都列了，别自己删。

**4. 新装账号本来就看不到广告。**
红果新号处于「新人免广告」状态，正常刷剧不下发广告。**别拿新号验证**，否则你会以为规则生效了，其实压根没触发过。要用 App 里的广告预览开关，或等免广告期过了再测。

## 已知限制

- **YouTube 服务端插播（SSAI）拦不掉。** 部分视频和 Shorts 的广告直接拼进视频流，客户端看到的只是一条长视频，没有广告标记可删。
- **YouTube 在打击拦截器。** 官方明确表示屏蔽广告违反服务条款，会弹「关闭广告拦截器」提示甚至阻止播放。QX 这种网络层改写比浏览器插件更难被检测，但风险不为零——请自行权衡。
- **红果「看广告领金币」会失效。** 广告拉不到，奖励自然发不下来。靠这个攒钱的账号，这套方案和你的用途是冲突的。
- **开屏可能白屏 1~2 秒**，而不是直接跳过——App 还在等那个被拦掉的接口超时。
- 红果走 REJECT 时 App 可能反复重试。如果出现转圈，改用「温和方案」：注释掉对应的 REJECT 行，打开 `adblock.conf` 里注释的那条 rewrite。

## 排查

- YouTube 广告没消失：看 QX 日志里 `/youtubei/v1/player` 有没有被 rewrite 命中。没命中就是 MITM 或分流问题，不是脚本问题。
- 红果还有广告：开 QX「网络活动」，看广告请求实际打在哪个域名，把新域名补进 `[filter_local]`。
- 红果异常转圈：改用上面的「温和方案」，或把 `hongguo_ads.js` 的 `URL_BLOCK_ENABLED` 改成 `false`。
- 误删了正常内容：`youtube_ads.js` 从 `AD_RENDERER_KEYS` 移除对应项；`hongguo_ads.js` 从 `AD_TOKENS` / `AD_PREFIX` 收紧规则。

两个脚本都对 `JSON.parse` 失败、空 body、body 已是对象做了兜底，解析不了就原样放行，不会把页面搞挂。YouTube 脚本只丢「唯一 key 是广告渲染器」的数组节点，多 key 的复合节点一律保留——宁可漏一点，不误删你的推荐流。
