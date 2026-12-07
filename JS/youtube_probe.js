/**
 * ============================================================
 *  YouTube App 诊断探针 · Quantumult X
 *  类型：script-response-body
 * ============================================================
 *  临时把 [rewrite_local] 里 player 那条脚本链接换成本文件，
 *  播一个有广告的视频，然后去 QX 日志（日志级别设为 debug）看输出。
 *
 *  它能告诉你三件关键的事：
 *   1. App 实际请求的是 youtubei.googleapis.com 还是 www.youtube.com
 *   2. 响应体是 JSON 还是 protobuf 二进制
 *   3. QX 有没有把 bodyBytes 暴露给脚本
 *
 *  看完记得把脚本链接换回去。
 * ============================================================
 */

(function main() {
  const req = $request || {};
  const res = $response || {};
  const body = res.body;

  let preview = '';
  if (typeof body === 'string') {
    preview = body.slice(0, 120).replace(/[^\x20-\x7e]/g, '.');
  } else if (body && typeof body === 'object') {
    preview = '[object/Array]';
  }

  console.log('[YT探针] URL: ' + (req.url || ''));
  console.log(
    '[YT探针] body 类型: ' + typeof body +
    ' | 长度: ' + (body ? String(body.length) : '0') +
    ' | bodyBytes: ' + (res.bodyBytes ? String(res.bodyBytes.length) : 'none')
  );
  console.log('[YT探针] 前120字节: ' + preview);

  $done({});
})();
