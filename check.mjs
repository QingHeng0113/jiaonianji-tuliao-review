// 临时构建产物自检脚本：node check.mjs
import { readFileSync } from 'fs';
const html = readFileSync('index.html', 'utf8');
const must = ['id="fcGrid"', 'id="fcSearch"', 'class="cloze"', 'class="hole"', 'id="calc-uf"', 'id="calc-pu"', 'id="quizApp"', 'id="nav-quiz"', 'id="nav-sample"', 'id="nav-terms"', 'id="nav-qa"', 'id="nav-numbers"', 'id="nav-calc"', 'id="nav-exam"', 'id="exam2"', 'id="exam3"', 'id="exam4"', 'id="nav-sprint"', 'id="sprint-paper"', 'details class="answer"'];
const missing = must.filter(m => html.indexOf(m) < 0);
console.log('组件检查：', missing.length ? '缺失 ' + missing.join(', ') : '全部通过');
// 解析注入的 QUIZ
const start = html.indexOf('window.QUIZ=') + 'window.QUIZ='.length;
const end = html.indexOf(';</script>', start);
const quiz = JSON.parse(html.slice(start, end).replace(/\\u003c/g, '<'));
const total = quiz.decks.reduce((s, d) => s + d.questions.length, 0);
console.log('题库：', quiz.decks.map(d => d.id + '=' + d.questions.length).join(' '), '总 ' + total);
const bad = [];
quiz.decks.forEach(d => d.questions.forEach(q => {
  if (q.type === 'fill' && (!q.blanks || !q.blanks.length)) bad.push(q.id + ' 无空答案');
  if (q.type === 'judge' && q.val === undefined) bad.push(q.id + ' 无判断答案');
  if (q.type === 'term' && !q.def) bad.push(q.id + ' 无释义');
  if (q.type === 'qa' && !q.points) bad.push(q.id + ' 无要点');
  if (q.type === 'calc' && !q.steps) bad.push(q.id + ' 无过程');
}));
console.log('数据检查：', bad.length ? bad.join('; ') : '全部通过');
// 抽查两个计算题答案文本
const exam1Deck = quiz.decks.find(d => d.id === 'exam1');
const s1 = exam1Deck ? exam1Deck.questions.filter(q => q.type === 'calc') : [];
if (s1[0]) console.log('卷一计算1步骤：', s1[0].steps);
if (s1[1]) console.log('卷一计算2步骤：', s1[1].steps);
