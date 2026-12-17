'use strict';
const fs = require('node:fs');

function extractObject(source, marker) {
  const at = source.indexOf(marker);
  if (at < 0) throw new Error('Missing marker: ' + marker);
  const open = source.indexOf('{', at + marker.length);
  let depth = 0, quote = '', escaped = false;
  for (let i = open; i < source.length; i++) {
    const ch = source[i];
    if (quote) {
      if (escaped) escaped = false;
      else if (ch === '\\') escaped = true;
      else if (ch === quote) quote = '';
      continue;
    }
    if (ch === '"') { quote = ch; continue; }
    if (ch === '{') depth++;
    else if (ch === '}') {
      depth--;
      if (depth === 0) return JSON.parse(source.slice(open, i + 1));
    }
  }
  throw new Error('Unclosed object after marker: ' + marker);
}

const source = fs.readFileSync('index.html', 'utf8');
const bank = extractObject(source, 'const bank=');
const common = extractObject(source, 'const COMMON_EXTRA_CASES=');
const mock = extractObject(source, 'const MOCK_CASE_BANKS=');
const extra = extractObject(source, 'const EXTRA_UNIT_QUESTIONS=');
const errors = [];
const allStimuli = [...Object.values(common).flat(), ...Object.values(mock)];
for (const item of allStimuli) {
  const searchable = [item.stimulus, ...(item.qs || []).flatMap(q => [q[0], ...(q[1] || []), q[3]])].join(' ');
  if (/[\u0400-\u04FF]/.test(searchable)) errors.push(item.title + ': unexpected Cyrillic text in Japanese learning content');
}

const fossilCase = [...(common.earth || []), mock.earth].find(item => item && item.title === '地層と化石');
if (!fossilCase || !String(fossilCase.qs?.[3]?.[0] || '').includes('絶対年代') || !String(fossilCase.qs?.[3]?.[1]?.[1] || '').includes('放射性同位体')) {
  errors.push('earth / strata and fossils: fourth question must assess a valid absolute-dating method');
}
const fossilQuestion = fossilCase && fossilCase.qs?.[3];
if (!fossilQuestion || fossilQuestion[2] !== 1 || !String(fossilQuestion[1]?.[1] || '').includes('放射性同位体') || !String(fossilQuestion[3] || '').includes('絶対年代')) {
  errors.push('earth / strata and fossils: absolute-dating answer key and explanation must agree');
}
const planetPeriodCase = (common.earth || []).find(item => item && item.title === '惑星の公転周期と距離');
const planetChecks = [
  [0, 0, '8年'],
  [1, 1, '9 AU'],
  [2, 2, '2√2'],
  [3, 3, '長半径']
];
if (!planetPeriodCase || planetChecks.some(([qi, answer, expected]) => !planetPeriodCase.qs?.[qi] || planetPeriodCase.qs[qi][2] !== answer || !String(planetPeriodCase.qs[qi][1]?.[answer] || '').includes(expected) && !String(planetPeriodCase.qs[qi][3] || '').includes(expected))) {
  errors.push('earth / planetary orbital period: Kepler third-law answer keys and explanations must match the stated calculations');
}
const equilibriumCase = (common.chem || []).find(item => item && item.title === '化学平衡と条件変更');
const equilibriumChecks = [
  [0, 0, '右向き'],
  [1, 1, '右向き'],
  [2, 2, '平衡組成や平衡定数は変えない'],
  [3, 3, '左向き']
];
if (!equilibriumCase || equilibriumChecks.some(([qi, answer, expected]) => !equilibriumCase.qs?.[qi] || equilibriumCase.qs[qi][2] !== answer || !String(equilibriumCase.qs[qi][3] || '').includes(expected))) {
  errors.push('chemistry / equilibrium: pressure, concentration, catalyst, and temperature answer keys must match Le Chatelier principles');
}
const velocityCase = (common.phys || []).find(item => item && item.title === '速度と加速度の測定');
if (!velocityCase || !String(velocityCase.stimulus || '').includes('一定の割合で増加') || velocityCase.qs?.[0]?.[2] !== 0 || velocityCase.qs?.[1]?.[2] !== 1 || !String(velocityCase.qs?.[1]?.[1]?.[1] || '').includes('9 m') || !String(velocityCase.qs?.[1]?.[3] || '').includes('三角形')) {
  errors.push('physics / velocity and acceleration: constant-acceleration assumption must support the displacement calculation and answer key');
}
const energyCase = (common.phys || []).find(item => item && item.title === '位置エネルギーと運動エネルギー');
if (!energyCase || energyCase.qs?.[0]?.[2] !== 0 || !String(energyCase.qs?.[0]?.[1]?.[0] || '').includes('100 J') || energyCase.qs?.[1]?.[2] !== 1 || !String(energyCase.qs?.[1]?.[1]?.[1] || '').includes('100 J') || energyCase.qs?.[2]?.[2] !== 2 || !String(energyCase.qs?.[2]?.[1]?.[2] || '').includes('10 m/s')) {
  errors.push('physics / energy conversion: gravitational potential energy and speed answer keys must match conservation calculations');
}
const planetObservation = [...(common.earth || []), mock.earth].find(item => item && item.title === '惑星の観測記録');
if (!planetObservation || !String(planetObservation.qs?.[4]?.[0] || '').includes('同じ時刻帯') || !String(planetObservation.qs?.[4]?.[3] || '').includes('日周運動')) {
  errors.push('earth / planet observation: fifth question must assess the observation conditions described in its stimulus');
}
const observationLimitQuestion = mock.earth?.qs?.[7];
if (!observationLimitQuestion || observationLimitQuestion[2] !== 2 || !String(observationLimitQuestion[0] || '').includes('公転周期') || !String(observationLimitQuestion[3] || '').includes('観測期間')) {
  errors.push('earth / planet observation: final question must assess the limit of inferring a full orbital period from a shorter observation window');
}
const baseSubjects = ['bio', 'chem', 'phys', 'earth'];
for (const subject of baseSubjects) {
  const units = bank[subject] || {};
  if (Object.keys(units).length !== 5) errors.push(subject + ': expected five topic banks');
  for (const [unit, data] of Object.entries(units)) {
    const label = subject + ' / basic ' + unit;
    if (!Array.isArray(data.q) || data.q.length !== 4) errors.push(label + ': expected four basic questions');
    const prompts = new Set();
    const positions = [0, 0, 0, 0];
    for (const q of data.q || []) {
      if (!Array.isArray(q) || q.length < 4) { errors.push(label + ': malformed question'); continue; }
      if (!Array.isArray(q[1]) || q[1].length !== 4) errors.push(label + ': expected four choices');
      if (!Number.isInteger(q[2]) || q[2] < 0 || q[2] > 3) errors.push(label + ': invalid answer index');
      if (!q[3] || !String(q[3]).trim()) errors.push(label + ': missing explanation');
      if (Array.isArray(q[1]) && q[1][q[2]] !== undefined) positions[q[2]]++;
      const prompt = String(q[0] || '').normalize('NFKC').toLocaleLowerCase().replace(/\s+/g, '');
      if (prompts.has(prompt)) errors.push(label + ': duplicate basic question');
      prompts.add(prompt);
    }
    if (Math.max(...positions) - Math.min(...positions) > 2) errors.push(label + ': answer-position imbalance');
  }
}
const windQuestion = bank.earth && bank.earth['大気・海洋'] && bank.earth['大気・海洋'].q?.[2];
if (!windQuestion || !String(windQuestion[0] || '').includes('気圧傾度力') || windQuestion[2] !== 2 || !String(windQuestion[3] || '').includes('コリオリの力')) {
  errors.push('earth / atmosphere: distinguish pressure-gradient force from actual surface wind direction');
}
const waveQuestions = bank.phys && bank.phys['波'] && bank.phys['波'].q;
if (!Array.isArray(waveQuestions) || !String(waveQuestions[2]?.[0] || '').includes('横波') || !String(waveQuestions[2]?.[3] || '').includes('垂直')) {
  errors.push('physics / waves: the third basic question must assess transverse-wave direction, not repeat wave-speed calculation');
}
const globalCasePrompts = new Set();
const subjects = ['bio', 'chem', 'phys', 'earth', 'basic4'];
for (const subject of subjects) {
  if (!Array.isArray(common[subject]) || common[subject].length < 4) {
    errors.push(subject + ': too few common/advanced cases');
    continue;
  }
  if (!mock[subject] || typeof mock[subject] !== 'object') {
    errors.push(subject + ': missing mock case');
    continue;
  }
  const prompts = new Set();
  const allCases = [...common[subject], mock[subject]];
  for (const item of allCases) {
    const label = subject + ' / ' + item.title;
    if (typeof item.stimulus !== 'string' || item.stimulus.length < 200) errors.push(label + ': stimulus shorter than 200 characters');
    if (!Array.isArray(item.qs) || item.qs.length < 4) errors.push(label + ': fewer than four linked questions');
    const positions = [0, 0, 0, 0];
    for (const q of item.qs || []) {
      if (!Array.isArray(q) || q.length < 4) { errors.push(label + ': malformed question record'); continue; }
      if (typeof q[0] !== 'string' || !q[0].trim()) errors.push(label + ': empty question text');
      if (!Array.isArray(q[1]) || q[1].length !== 4 || q[1].some(x => typeof x !== 'string' || !x.trim())) errors.push(label + ': expected four non-empty choices');
      if (!Number.isInteger(q[2]) || q[2] < 0 || q[2] > 3) errors.push(label + ': invalid answer index');
      if (typeof q[3] !== 'string' || !q[3].trim()) errors.push(label + ': missing explanation');
      else if (Array.isArray(q[1]) && q[1][q[2]] !== undefined) positions[q[2]]++;
      const prompt = String(q[0] || '').normalize('NFKC').toLocaleLowerCase().replace(/\s+/g, '');
      if (prompt && prompts.has(prompt)) errors.push(label + ': duplicate prompt across case bank');
      if (prompt && globalCasePrompts.has(prompt)) errors.push(label + ': duplicate prompt across subjects');
      prompts.add(prompt);
      globalCasePrompts.add(prompt);
    }
    if (Math.max(...positions) - Math.min(...positions) > 2) errors.push(label + ': answer-position imbalance');
  }
}
if (!source.includes('function safeCaseFragment(') || !source.includes('article.appendChild(safeCaseFragment(q.caseText))') || source.includes('escHtml(q.caseText)')) {
  errors.push('stimulus markup is not rendered through the allow-list sanitizer');
}
// Regression checks for semantic-overlap revisions in basic and case banks.
const decomposerQuestion = bank.bio?.['生態系']?.q?.[3];
if (!decomposerQuestion || !String(decomposerQuestion[0]).includes('物質循環') ||
    decomposerQuestion[2] !== 1 || !String(decomposerQuestion[3]).includes('元素を無機物')) {
  errors.push('biology / decomposers: the fourth basic question must assess return of elements to the abiotic environment.');
}
const geneticCodeQuestion = extra.bio?.['遺伝情報']?.[0];
if (!geneticCodeQuestion || !String(geneticCodeQuestion[0]).includes('遺伝暗号の縮重') ||
    geneticCodeQuestion[2] !== 1 || !String(geneticCodeQuestion[3]).includes('同じアミノ酸')) {
  errors.push('biology / genetic information: the additional question must assess degeneracy of the genetic code.');
}
const humidityQuestion = extra.earth?.['大気・海洋']?.[0];
if (!humidityQuestion || !String(humidityQuestion[0]).includes('水蒸気が凝結し始める温度') ||
    humidityQuestion[2] !== 0 || humidityQuestion[1]?.[0] !== '露点' || !String(humidityQuestion[3]).includes('凝結')) {
  errors.push('earth science / atmosphere: the additional question must assess dew point rather than repeat relative-humidity calculation.');
}
if (extra.bio?.['遺伝情報']?.some(q => String(q[0]).includes('DNAの塩基どうしの相補的な組合せ'))) {
  errors.push('biology / genetic information: retired DNA base-pairing duplicate remains in the additional bank.');
}
if (extra.earth?.['大気・海洋']?.some(q => String(q[0]).includes('相対湿度の式'))) {
  errors.push('earth science / atmosphere: retired relative-humidity formula duplicate remains in the additional bank.');
}
const springCase = (common.phys || []).find(item => item && item.title === 'ばねの弾性エネルギーと復元力');
const springExpected = [
  [0, 1, '1.0 J'],
  [1, 1, '20 N'],
  [2, 2, '4.0 J'],
  [3, 2, '2.0 m/s']
];
if (!springCase || String(springCase.stimulus || '').length < 200 ||
    springExpected.some(([qi, answer, expected]) => !springCase.qs?.[qi] ||
      springCase.qs[qi][2] !== answer || !String(springCase.qs[qi][1]?.[answer] || '').includes(expected))) {
  errors.push('physics / spring energy: revised case must assess elastic energy, restoring force, scaling, and energy transfer with correct answers.');
}
if ((common.phys || []).some(item => item && item.title === '力学的エネルギーと落下運動')) {
  errors.push('physics / energy: retired duplicate falling-energy case remains.');
}
if (errors.length) {
  console.error(errors.join('\n'));
  process.exit(1);
}
console.log('Science case bank OK: five subjects, long stimuli, valid questions, balanced keys, and safe markup rendering.');
