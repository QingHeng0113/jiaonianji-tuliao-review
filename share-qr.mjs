// ============================================================
// share-qr.mjs —— 生成「分享用」静态二维码（可反复使用）
// 用法：npm run qr   （或 node share-qr.mjs）
// 产物：
//   qrcode-plain.png  纯码大图（1200px，纠错等级H，适合发群/打印）
//   share-qrcode.svg  带标题的卡片版（矢量，张贴/打印任意缩放）
// 卡片 PNG 渲染（可选，浏览器无头截图）：
//   "C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe"
//     --headless=new --disable-gpu --screenshot=share-qrcode.png
//     --window-size=960,1120 --default-background-color=FFFFFFFF
//     file:///<本目录>/share-qrcode.svg
// ============================================================
import qrcode from 'qrcode';
import { writeFileSync } from 'fs';

const TARGET = 'https://qingheng0113.github.io/jiaonianji-tuliao-review/';

/* 1) 纯码 PNG：最高纠错 H（破损/遮挡 30% 仍可扫） */
await qrcode.toFile('qrcode-plain.png', TARGET, {
  errorCorrectionLevel: 'H',
  width: 1200,
  margin: 3,
  color: { dark: '#111827', light: '#ffffff' }
});

/* 2) 卡片 SVG：标题 + 二维码 + 网址说明 */
const qrSvg = await qrcode.toString(TARGET, {
  errorCorrectionLevel: 'H',
  margin: 0,
  color: { dark: '#111827', light: '#ffffff' }
});
const viewBox = (qrSvg.match(/viewBox="([^"]+)"/) || [])[1] || '0 0 33 33';
const body = qrSvg.replace(/^<svg[^>]*>/, '').replace(/<\/svg>\s*$/, '');

const font = 'Microsoft YaHei, PingFang SC, Noto Sans SC, sans-serif';
const svg =
  '<svg xmlns="http://www.w3.org/2000/svg" width="100%" height="100%" viewBox="0 0 480 560">' +
  '<rect x="4" y="4" width="472" height="552" rx="24" fill="#ffffff" stroke="#e5e7eb" stroke-width="2"/>' +
  '<text x="240" y="66" text-anchor="middle" font-family="' + font + '" font-size="28" font-weight="700" fill="#111827">《胶黏剂与涂料》复习站</text>' +
  '<text x="240" y="98" text-anchor="middle" font-family="' + font + '" font-size="15" fill="#6b7280">互动刷题 · 计算器 · 示例题 · 4套模拟卷</text>' +
  '<rect x="76" y="118" width="328" height="328" rx="16" fill="none" stroke="#e5e7eb"/>' +
  '<svg x="80" y="122" width="320" height="320" viewBox="' + viewBox + '" shape-rendering="crispEdges">' + body + '</svg>' +
  '<text x="240" y="486" text-anchor="middle" font-family="' + font + '" font-size="14" fill="#2563eb">qingheng0113.github.io/jiaonianji-tuliao-review</text>' +
  '<text x="240" y="516" text-anchor="middle" font-family="' + font + '" font-size="12" fill="#9ca3af">手机扫码即用 · 建议收藏网址 · 进度保存在各自手机上</text>' +
  '</svg>';
writeFileSync('share-qrcode.svg', svg);

console.log('已生成：qrcode-plain.png / share-qrcode.svg（目标：' + TARGET + '）');
