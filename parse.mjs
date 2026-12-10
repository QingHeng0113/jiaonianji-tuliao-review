// ============================================================
// parse.mjs —— 复习资料的「模板解析」模块
// ------------------------------------------------------------
// 职责：把 Markdown 里的固定格式内容解析成结构化数据，
//       供 build.mjs 渲染互动组件和刷题题库使用。
//
// 对外接口（每个函数只做一件事，方便按 Markdown 格式对号入座）：
//   1) parseTermList(md)    高频名词解释  -> [{num, term, def}]
//   2) parseNumberTips(md)  关键数字速记  -> ["UF：加成pH≈**7~8**；…", …]
//   3) parseQAList(md)      易考简答/论述 -> [{num, q, a}]
//   4) parseExam(md, opts)  模拟卷        -> {fill, judge, term, qa, calc}
//      卷面格式固定为：
//        ### 试卷
//        **一、填空题…**   每行一题，____ 为空
//        **二、判断题…**   每行一题，结尾（　）
//        **三、名词解释…** 一行内 "1. 词　2. 词…"
//        **四、问答题…** / **五、计算题…**  每行一题
//        ### 参考答案与评分要点
//        **填空**：1：a、b；2：c（段落可能跨行折行）
//        **判断**：1×（原因）2√ …
//        **名词**：词——释义；…（卷一为 "见高频名词解释条目4、17…"）
//        **问答…** / **计算**：换行的 "1. …" 逐条答案
// ============================================================

// 统一按 \n 切行（兼容 CRLF）
export function toLines(md) {
  return String(md).replace(/\r\n?/g, "\n").split("\n");
}

// 去掉行内 **粗体** 标记
export function plain(s) {
  return String(s).replace(/\*\*/g, "");
}

// ---------- 1) 高频名词解释 ----------
// 行格式：1. **胶黏剂**——借助界面黏附与内聚使物体表面连接的物质。
export function parseTermList(md) {
  const out = [];
  let on = false;
  for (const line of toLines(md)) {
    if (line.startsWith("## 一、高频名词解释")) { on = true; continue; }
    if (on && /^## /.test(line)) break;          // 下一个二级标题 -> 本节结束
    if (!on) continue;
    const m = line.match(/^(\d+)\.\s*\*\*(.+?)\*\*——(.+?)[。.]?\s*$/);
    if (m) out.push({ num: +m[1], term: m[2], def: m[3] });
  }
  return out;
}

// ---------- 2) 关键数字速记 ----------
// 每条一行列表项 "- …"，行内 **粗体** 就是需要"遮住自测"的答案。
export function parseNumberTips(md) {
  const out = [];
  let on = false;
  for (const line of toLines(md)) {
    if (line.startsWith("## 三、关键数字速记")) { on = true; continue; }
    if (on && /^## /.test(line)) break;
    if (!on) continue;
    const m = line.match(/^-\s+(.+?)\s*$/);
    if (m) out.push(m[1]);
  }
  return out;
}

// ---------- 3) 易考简答/论述 ----------
// 行格式：问题行 "1. **问题。**"，随后缩进行 "要点：…"（可折行）。
export function parseQAList(md) {
  const out = [];
  let on = false, cur = null;
  for (const line of toLines(md)) {
    if (line.startsWith("## 二、易考简答")) { on = true; continue; }
    if (on && /^## /.test(line)) break;
    if (!on) continue;
    const q = line.match(/^(\d+)\.\s*\*\*(.+?)\*\*\s*$/);
    if (q) { cur = { num: +q[1], q: q[2], a: "" }; out.push(cur); continue; }
    if (cur) {
      const t = line.trim();
      if (t) cur.a += (cur.a ? " " : "") + t.replace(/^要点[:：]\s*/, "");
    }
  }
  return out;
}

// ---------- 4) 模拟卷 ----------
const SEC = { "一": "fill", "二": "judge", "三": "term", "四": "qa", "五": "calc" };

export function parseExam(md, opts = {}) {
  const termList = opts.termList || [];
  const L = toLines(md);

  // 定位 "### 试卷" 与 "### 参考答案与评分要点"，以及本卷结束位置（下一个 "## "）
  let pS = -1, aS = -1, end = L.length;
  L.forEach((l, i) => {
    if (/^###\s*试卷/.test(l) && pS < 0) pS = i;
    if (/^###\s*参考答案/.test(l) && aS < 0) aS = i;
  });
  if (pS < 0) throw new Error("parseExam: 找不到 '### 试卷' 小节");
  const scanFrom = aS < 0 ? pS : aS;
  for (let i = scanFrom + 1; i < L.length; i++) {
    if (/^## /.test(L[i])) { end = i; break; }
  }
  const paper = L.slice(pS + 1, aS < 0 ? end : aS);
  const ansL = aS < 0 ? [] : L.slice(aS + 1, end);

  const exam = { fill: [], judge: [], term: [], qa: [], calc: [] };

  // ---- 解析试卷：按 "**一、"…"**五、" 切换题型，逐行收集 ----
  let type = null, cur = null;
  const termBuf = [];
  const flushTerm = () => {
    if (!termBuf.length) return;
    const text = termBuf.join("　");           // 名词条目用全角空格分隔
    for (const chunk of text.split(/(?=\d+\s*[.．])/)) {
      const m = chunk.match(/^(\d+)\s*[.．]\s*(.+?)\s*$/);
      if (m && m[2]) exam.term.push({ num: +m[1], term: m[2] });
    }
    termBuf.length = 0;
  };
  for (const raw of paper) {
    const line = raw.replace(/\s+$/, "");
    if (!line.trim()) continue;
    const h = line.match(/^\*\*([一二三四五])、/);
    if (h) { flushTerm(); type = SEC[h[1]]; cur = null; continue; }
    if (!type) continue;
    if (type === "fill") {
      // 形如：1.（5空）UF树脂…（____ 为空）
      const m = line.match(/^(\d+)\s*[.．]\s*(?:（(\d+)空）)?\s*(.+)$/);
      if (m) { cur = { num: +m[1], hint: m[2] || "", text: m[3], blanks: [] }; exam.fill.push(cur); }
      else if (cur) cur.text += line.trim();   // 题干折行续接
    } else if (type === "judge") {
      const m = line.match(/^(\d+)\s*[.．]\s*(.+?)（\s*）\s*$/);
      if (m) exam.judge.push({ num: +m[1], text: m[2] });
    } else if (type === "term") {
      termBuf.push(line);
    } else { // qa / calc
      const m = line.match(/^(\d+)\s*[.．]\s*(.+)$/);
      if (m) { cur = { num: +m[1], text: m[2] }; exam[type].push(cur); }
      else if (cur) cur.text += line.trim();
    }
  }
  flushTerm();

  // ---- 解析答案：按空行分段，段首 **关键词** 决定类型 ----
  const paras = [];
  let curP = null;
  for (const raw of ansL) {
    if (!raw.trim()) { if (curP) { paras.push(curP); curP = null; } continue; }
    if (!curP) curP = [];
    curP.push(raw);
  }
  if (curP) paras.push(curP);

  let fillAns = {}, judgeAns = [], termAns = [], qaAns = {}, calcAns = {};
  for (const p of paras) {
    const head = (p[0] || "").trim();
    if (head.startsWith("**填空")) fillAns = parseFillAns(p);
    else if (head.startsWith("**判断")) judgeAns = parseJudgeAns(p);
    else if (head.startsWith("**名词")) termAns = parseTermAns(p, termList);
    else if (head.startsWith("**问答")) qaAns = parseNumPara(p);
    else if (head.startsWith("**计算")) calcAns = parseNumPara(p);
  }

  // ---- 把答案合并回题目 ----
  exam.fill.forEach(q => {
    q.need = (q.text.match(/_{2,}/g) || []).length;   // ____ 的个数 = 空数
    q.blanks = fillAns[q.num] || [];
    q.ok = q.need > 0 && q.blanks.length === q.need;
  });
  const jmap = {};
  judgeAns.forEach(j => { jmap[j.num] = j; });
  exam.judge.forEach(q => {
    const a = jmap[q.num];
    q.val = a ? a.val : null;
    q.note = a ? a.note : "";
    q.ok = q.val !== null;
  });
  exam.term.forEach((q, i) => {
    // 精确匹配优先；否则包含匹配（如"表干与实干"同时命中答案里的"表干"和"实干"）
    let hits = termAns.filter(t => t.term === q.term);
    if (!hits.length) hits = termAns.filter(t => q.term.indexOf(t.term) >= 0 || t.term.indexOf(q.term) >= 0);
    if (!hits.length && termAns.length === exam.term.length) hits = [termAns[i]].filter(Boolean);  // 兜底：按顺序对齐
    q.def = hits.map(h => h.def).join("；");
    q.ok = !!q.def;
  });
  exam.qa.forEach(q => { q.points = qaAns[q.num] || ""; q.ok = !!q.points; });
  exam.calc.forEach(q => { q.steps = calcAns[q.num] || ""; q.ok = !!q.steps; });
  return exam;
}

// "**填空**：1：a、b、c；2：d…" -> {1:["a","b","c"], 2:["d"]}（段落先拼接，解决折行）
function parseFillAns(paraLines) {
  const text = paraLines.join("").replace(/^\*\*填空[^*]*\*\*[：:]?/, "");
  const map = {};
  for (const g of text.split("；")) {
    const m = g.match(/^\s*(\d+)\s*[：:]?\s*(.*)$/);
    if (!m) continue;
    map[+m[1]] = m[2].split("、").map(s => s.replace(/[。.]\s*$/, "").trim()).filter(Boolean);
  }
  return map;
}

// "**判断**：1×（原因）2√ 3×（原因）…" -> [{num, val, note}]
function parseJudgeAns(paraLines) {
  const text = paraLines.join("").replace(/^\*\*判断[^*]*\*\*[：:]?/, "");
  const out = [];
  const re = /(\d+)\s*([√×])\s*(?:（([^）]*)）)?/g;
  let m;
  while ((m = re.exec(text))) out.push({ num: +m[1], val: m[2] === "√", note: m[3] || "" });
  return out;
}

// 名词答案，两种写法：
//   a) "**名词**：开放陈化——…；保护胶体——…"      -> 按顺序对齐题目
//   b) "**名词解释**：见"高频名词解释"条目4、17…"  -> 用 termList 查表
function parseTermAns(paraLines, termList) {
  const text = paraLines.join("").replace(/^\*\*名词[^*]*\*\*[：:]?/, "").trim();
  const see = text.match(/^见.{0,12}?条目([0-9、，,\s]+)/);
  if (see) {
    return see[1].split(/[、，,]/).map(s => parseInt(s, 10)).filter(Boolean)
      .map(n => {
        const t = termList.find(x => x.num === n);
        return t ? { term: t.term, def: t.def } : null;
      }).filter(Boolean);
  }
  return text.split("；").map(seg => {
    const m = seg.match(/^(.+?)——(.+?)[。.]?$/);
    return m ? { term: m[1].trim(), def: m[2].trim() } : null;
  }).filter(Boolean);
}

// "**问答…**：/ **计算**：" 之后的 "1. …" 逐条答案（支持折行续接）
function parseNumPara(paraLines) {
  const map = {};
  let cur = null;
  for (const raw of paraLines) {
    const line = raw.trim();
    const m = line.match(/^(\d+)\s*[.．]\s*(.*)$/);
    if (m) { cur = +m[1]; map[cur] = m[2]; continue; }
    if (cur && line) map[cur] += line;
  }
  return map;
}
