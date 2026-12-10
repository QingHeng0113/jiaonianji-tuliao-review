import { readFileSync, writeFileSync, copyFileSync, existsSync } from 'fs';
import { marked } from 'marked';

function plainText(s){let r='';let i=0;while(i<s.length){const c=s[i];if(c==='<'){const gt=s.indexOf('>',i);if(gt<0){r+=s.slice(i);break;}i=gt+1;}else{r+=c;i++;}}return r.trim();}

function addIdsTag(html,tag,map){
  const open='<'+tag;const close='</'+tag+'>';
  let out='';let pos=0;
  while(true){
    const start=html.indexOf(open,pos);
    if(start<0){out+=html.slice(pos);break;}
    const gt=html.indexOf('>',start);
    const end=html.indexOf(close,gt);
    if(end<0){out+=html.slice(pos);break;}
    const inner=html.slice(gt+1,end);
    const plain=plainText(inner);
    let id='';
    for(const k of Object.keys(map)){if(plain===k||plain.startsWith(k)){id=map[k];break;}}
    if(id){out+=html.slice(pos,start)+'<'+tag+' id="'+id+'">'+inner+close;}
    else{out+=html.slice(pos,end+close.length);}
    pos=end+close.length;
  }
  return out;
}

function wrapAnswers(html){
  const phrase='参考答案与评分要点';
  let out='';let pos=0;
  while(true){
    const idx=html.indexOf(phrase,pos);
    if(idx<0){out+=html.slice(pos);break;}
    const h3start=html.lastIndexOf('<h3',idx);
    const h3end=html.indexOf('</h3>',idx);
    if(h3start<pos||h3start<0||h3end<0){out+=html.slice(pos,idx+phrase.length);pos=idx+phrase.length;continue;}
    const h3close=h3end+5;
    let next=html.indexOf('<h2',h3close);
    if(next<0){next=html.length;}
    out+=html.slice(pos,h3start);
    out+='<details class="answer"><summary>参考答案与评分要点（点击展开/收起）</summary>';
    out+=html.slice(h3close,next);
    out+='</details>';
    pos=next;
  }
  return out;
}

const outlinePath='../胶黏剂与涂料第2版_复习提纲.md';
const outlineMd=readFileSync(outlinePath,'utf8');
copyFileSync(outlinePath,'复习提纲.md');
const extraMd=readFileSync('模拟卷补充.md','utf8');

const oMap={};
oMap['0. 优先级与分值策略']='nav-priority';
oMap['第1篇 胶黏剂']='nav-adhesive';
oMap['第2篇 涂料']='nav-coating';
oMap['一、高频名词解释']='nav-terms';
oMap['二、易考简答/论述题']='nav-qa';
oMap['三、关键数字速记']='nav-numbers';
oMap['四、计算题模板']='nav-calc';
oMap['五、模拟卷']='nav-exam';
oMap['六、范围外速查']='nav-extra';

const eMap={};
eMap['模拟卷二']='exam2';
eMap['模拟卷三']='exam3';
eMap['模拟卷四']='exam4';

let outlineHtml=marked.parse(outlineMd,{gfm:true});
outlineHtml=addIdsTag(outlineHtml,'h1',oMap);
outlineHtml=addIdsTag(outlineHtml,'h2',oMap);
outlineHtml=wrapAnswers(outlineHtml);
let extraHtml=marked.parse(extraMd,{gfm:true});
extraHtml=addIdsTag(extraHtml,'h2',eMap);
extraHtml=wrapAnswers(extraHtml);

const CSS =
  ':root{--bg:#f6f7fb;--card:#fff;--ink:#1f2937;--sub:#6b7280;--acc:#2563eb;--acc2:#eef2ff;--line:#e5e7eb}' +
  '*{box-sizing:border-box}' +
  'body{margin:0;font-family:system-ui,-apple-system,"Segoe UI","Microsoft YaHei",sans-serif;background:var(--bg);color:var(--ink);line-height:1.75;font-size:15px}' +
  '.wrap{max-width:960px;margin:0 auto;padding:0 14px 70px}' +
  '.hero{padding:30px 16px 8px;text-align:center}' +
  '.hero h1{margin:0 0 6px;font-size:26px}' +
  '.hero p{margin:4px 0;color:var(--sub)}' +
  '.chips{display:flex;flex-wrap:wrap;gap:8px;justify-content:center;margin:10px 0}' +
  '.chip{font-size:13px;background:var(--card);border:1px solid var(--line);border-radius:999px;padding:4px 12px;color:var(--sub)}' +
  '.chip b{color:var(--ink)}' +
  '.bar{position:sticky;top:0;z-index:9;background:rgba(255,255,255,.94);backdrop-filter:blur(6px);border-bottom:1px solid var(--line);display:flex;gap:8px;overflow-x:auto;padding:8px 12px}' +
  '.bar a{flex:0 0 auto;padding:6px 12px;border-radius:999px;font-size:14px;color:var(--acc);background:var(--acc2);text-decoration:none;white-space:nowrap}' +
  '.bar a:hover{background:var(--acc);color:#fff}' +
  '.btns{display:flex;gap:10px;justify-content:center;margin:14px 0 4px}' +
  'button{border:0;background:var(--acc);color:#fff;padding:8px 16px;border-radius:10px;cursor:pointer;font-size:14px}' +
  'button.ghost{background:#fff;color:var(--acc);border:1px solid var(--acc)}' +
  '.content h1{font-size:21px;margin:26px 0 8px}' +
  '.content h2{margin:30px 0 10px;font-size:21px;border-left:4px solid var(--acc);padding-left:10px}' +
  '.content h3{margin:20px 0 8px;font-size:16px}' +
  '.content h1,.content h2,.content h3{scroll-margin-top:64px}' +
  '.content ul,.content ol{padding-left:22px;margin:8px 0}' +
  '.content li{margin:4px 0}' +
  '.content p{margin:8px 0}' +
  '.content strong{color:#0f172a}' +
  '.content table{border-collapse:collapse;width:100%;margin:10px 0;font-size:13.5px}' +
  '.content th,.content td{border:1px solid var(--line);padding:6px 9px;text-align:left;vertical-align:top}' +
  '.content th{background:var(--acc2)}' +
  '.content blockquote{margin:10px 0;padding:10px 14px;background:var(--acc2);border-radius:10px;color:#334155}' +
  '.content blockquote p{margin:6px 0}' +
  '.content hr{border:0;border-top:1px dashed var(--line);margin:22px 0}' +
  'details.answer{margin:12px 0;border:1px dashed #c7d2fe;border-radius:12px;background:#f8faff;padding:10px 14px}' +
  'details.answer summary{cursor:pointer;color:var(--acc);font-weight:600;user-select:none}' +
  'footer{text-align:center;color:var(--sub);font-size:13px;padding:20px 12px 44px}' +
  '.qr{margin:10px auto 6px}' +
  '.qr img{width:168px;height:168px;border-radius:10px;background:#fff;padding:6px;border:1px solid var(--line)}' +
  '@media print{.bar,.btns{display:none}body{background:#fff}details.answer summary{display:none}}';

const repoUrl='https://github.com/QingHeng0113/jiaonianji-tuliao-review';
const hasQr=existsSync('qr.png');
const qrHtml=hasQr?'<div class="qr"><img src="qr.png" alt="二维码"></div><div>手机扫码直接打开本站</div>':'';

const navArr=[
  ['#nav-priority','复习策略'],
  ['#nav-adhesive','胶黏剂篇'],
  ['#nav-coating','涂料篇'],
  ['#nav-terms','名词解释'],
  ['#nav-qa','简答题'],
  ['#nav-numbers','数字速记'],
  ['#nav-calc','计算模板'],
  ['#nav-exam','卷一'],
  ['#exam2','卷二'],
  ['#exam3','卷三'],
  ['#exam4','卷四'],
  ['#nav-extra','范围外'],
  ['复习提纲.md','提纲MD']
];
const navLinks=navArr.map(function(x){return '<a href="'+x[0]+'">'+x[1]+'</a>';}).join('');

const html =
  '<!DOCTYPE html><html lang="zh-CN"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1">' +
  '<title>胶黏剂与涂料(第2版)复习站</title><style>'+CSS+'</style></head><body>' +
  '<header class="hero"><h1>《胶黏剂与涂料》第2版 · 复习站</h1><p>顾继友 主编 · 中国林业出版社 2012 · ISBN 978-7-5038-6719-4</p>' +
  '<div class="chips"><span class="chip">考试范围：<b>1、2、3、4、5、6、8、11章 + 13章 + 14.1~14.3、14.5~14.7、14.9</b></span><span class="chip">题型：<b>填空4×5 · 判断10×1 · 名词5×2 · 问答4×10 · 计算2×10</b></span><span class="chip">模拟卷 <b>4 套</b>（含答案与评分要点）</span></div></header>' +
  '<nav class="bar">'+navLinks+'</nav>' +
  '<div class="wrap"><div class="btns"><button onclick="setAll(true)">全部展开答案</button><button class="ghost" onclick="setAll(false)">全部收起答案</button><button class="ghost" onclick="window.print()">打印 / 存PDF</button></div>' +
  '<div class="content">'+outlineHtml+extraHtml+'</div></div>' +
  '<footer>'+qrHtml+'<p>本站为个人复习笔记（内容为原创整理，教材版权归出版社所有）· <a href="'+repoUrl+'">GitHub仓库</a> · <a href="复习提纲.md">复习提纲.md</a> · <a href="模拟卷补充.md">模拟卷补充.md</a></p></footer>' +
  '<script>function setAll(open){document.querySelectorAll("details").forEach(function(d){d.open=open;});}</script></body></html>';

writeFileSync('index.html',html);
console.log('index.html written, bytes='+Buffer.byteLength(html));
