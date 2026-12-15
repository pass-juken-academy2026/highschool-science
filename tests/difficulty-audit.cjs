'use strict';
const fs = require('node:fs');

function extractArray(source, marker) {
  const at = source.indexOf(marker);
  if (at < 0) throw new Error('Missing marker: ' + marker);
  const open = source.indexOf('[', at + marker.length);
  let depth = 0, quote = '', escaped = false;
  for (let i = open; i < source.length; i++) {
    const ch = source[i];
    if (quote) {
      if (escaped) escaped = false;
      else if (ch === '\\\\') escaped = true;
      else if (ch === quote) quote = '';
      continue;
    }
    if (ch === '"') { quote = ch; continue; }
    if (ch === '[') depth++;
    else if (ch === ']') {
      if (--depth === 0) return JSON.parse(source.slice(open, i + 1));
    }
  }
  throw new Error('Unclosed array after marker: ' + marker);
}

const files = [
  {name:'biology', path:'practice.html', basic:'BIOLOGY_BASIC_INDICES', advanced:'ADVANCED_BIOLOGY_QUESTIONS', slot:7},
  {name:'chemistry', path:'chemistry/practice.html', basic:'CHEMISTRY_BASIC_INDICES', advanced:'ADVANCED_CHEMISTRY_QUESTIONS', slot:6},
  {name:'physics', path:'physics/practice.html', basic:'PHYSICS_BASIC_INDICES', advanced:'ADVANCED_PHYSICS_QUESTIONS', slot:6},
  {name:'earth science', path:'earth-science/practice.html', basic:'EARTH_BASIC_INDICES', advanced:'ADVANCED_EARTH_QUESTIONS', slot:6},
];
const errors = [];
for (const item of files) {
  const source = fs.readFileSync(item.path, 'utf8');
  let bank, basicIndices, advanced;
  try {
    bank = extractArray(source, 'BANK=');
    basicIndices = extractArray(source, 'const ' + item.basic + '=');
    advanced = extractArray(source, 'const ' + item.advanced + '=');
  } catch (error) {
    errors.push(item.name + ': ' + error.message);
    continue;
  }
  const label = item.name;
  if (!bank.length) errors.push(label + ': base question bank is empty');
  if (!basicIndices.length || basicIndices.length >= bank.length) errors.push(label + ': expected both basic and standard questions');
  if (!advanced.length) errors.push(label + ': advanced question bank is empty');
  const seenIndices = new Set();
  for (const index of basicIndices) {
    if (!Number.isInteger(index) || index < 0 || index >= bank.length) errors.push(label + ': invalid basic index ' + index);
    if (seenIndices.has(index)) errors.push(label + ': duplicate basic index ' + index);
    seenIndices.add(index);
  }
  const prompts = new Set();
  const answerPositions = [0, 0, 0, 0];
  for (let i = 0; i < bank.length; i++) {
    const q = bank[i], where = label + ' base question ' + (i + 1);
    if (!Array.isArray(q) || q.length < 5) { errors.push(where + ': malformed record'); continue; }
    if (typeof q[1] !== 'string' || !q[1].trim()) errors.push(where + ': empty prompt');
    if (!Array.isArray(q[2]) || q[2].length !== 4 || q[2].some(v => typeof v !== 'string' || !v.trim())) errors.push(where + ': expected four non-empty options');
    else if (new Set(q[2].map(v => String(v).normalize('NFKC').trim())).size !== q[2].length) errors.push(where + ': duplicate options');
    if (!Number.isInteger(q[3]) || q[3] < 0 || q[3] >= (q[2] || []).length) errors.push(where + ': invalid answer index');
    else answerPositions[q[3]]++;
    if (typeof q[4] !== 'string' || !q[4].trim()) errors.push(where + ': missing explanation');
    const statedAnswer = String(q[4] || '').match(/(?:正解は|答えは|正答は)\s*([A-D])/);
    if (statedAnswer && q[3] !== statedAnswer[1].charCodeAt(0) - 65) errors.push(where + ': explanation answer label does not match answer index');
    const prompt = String(q[1] || '').normalize('NFKC').toLocaleLowerCase().replace(/\s+/g, '');
    if (prompt && prompts.has(prompt)) errors.push(where + ': duplicate prompt');
    prompts.add(prompt);
  }
  for (let i = 0; i < advanced.length; i++) {
    const q = advanced[i], where = label + ' advanced question ' + (i + 1);
    if (!Array.isArray(q) || q.length < 5) { errors.push(where + ': malformed record'); continue; }
    if (typeof q[1] !== 'string' || !q[1].trim()) errors.push(where + ': empty prompt');
    if (!Array.isArray(q[2]) || q[2].length !== 4 || q[2].some(v => typeof v !== 'string' || !v.trim())) errors.push(where + ': expected four non-empty options');
    else if (new Set(q[2].map(v => String(v).normalize('NFKC').trim())).size !== q[2].length) errors.push(where + ': duplicate options');
    if (!Number.isInteger(q[3]) || q[3] < 0 || q[3] >= (q[2] || []).length) errors.push(where + ': invalid answer index');
    else answerPositions[q[3]]++;
    if (typeof q[4] !== 'string' || !q[4].trim()) errors.push(where + ': missing explanation');
    const statedAnswer = String(q[4] || '').match(/(?:正解は|答えは|正答は)\s*([A-D])/);
    if (statedAnswer && q[3] !== statedAnswer[1].charCodeAt(0) - 65) errors.push(where + ': explanation answer label does not match answer index');
    const prompt = String(q[1] || '').normalize('NFKC').toLocaleLowerCase().replace(/\s+/g, '');
    if (prompt && prompts.has(prompt)) errors.push(where + ': duplicate prompt across base/advanced banks');
    prompts.add(prompt);
  }
  if (Math.max(...answerPositions) - Math.min(...answerPositions) > 1) errors.push(label + ': correct answer positions must be balanced A-D; found ' + answerPositions.join(','));
  if (!source.includes('q[' + item.slot + ']=') || !source.includes('q[' + item.slot + ']=3')) errors.push(label + ': difficulty assignment missing or advanced level not set to 3');
  const expectedAdvancedAnswers = {
    biology: [
      ['AaBb同士を交配', '1/16'],
      ['ヘテロ接合体Aaの頻度', '0.42'],
      ['二次消費者に移るエネルギー量', '200 kJ'],
      ['40℃で25', 'この条件では40℃付近で活性が高く'],
      ['二酸化炭素濃度を高めると', '二酸化炭素の供給'],
      ['形質Xをもつ個体の生存率', '形質Xの割合が増える方向に働く'],
      ['環境収容力に近づくにつれて', '餌や生息場所などの資源が限られ'],
      ['DNAの塩基配列の一部が置換', '複数のコドンが同じアミノ酸を指定する場合がある']
    ],
    chemistry: [
      ['水素5.0 molと酸素2.0 mol', '水4.0 mol、水素1.0 mol'],
      ['塩酸20 mL', '約1.5'],
      ['0.50 molの理想気体', '12.5 L'],
      ['平衡時に[B]=0.20', '0.25'],
      ['反応熱が−394 kJ/mol', '−111 kJ/mol'],
      ['全体積200 mL', '0.050 mol/L'],
      ['MnO₄⁻がMn²⁺', '+7から+2へ5減少'],
      ['理論上8.0 g', '75％'],
      ['1価の酸25.0 mL', '0.080 mol/L']
    ],
    physics: [
      ['高さ20 mの位置', '2 s、12 m'],
      ['質量0.40 kgの台車', '右向き2.0 m/s'],
      ['6 Ωと3 Ωの抵抗', '2 A'],
      ['ばね定数200 N/m', '2.0 m/s'],
      ['焦点距離10 cm', 'レンズの反対側15 cm、倍率0.5'],
      ['200回巻きコイル', '30 V'],
      ['外部から500 Jの熱', '320 J増加'],
      ['半径2.0 mの円周上', '4.0 N']
    ],
    'earth science': [
      ['P波の速さを6 km/s', '60 km'],
      ['軌道長半径が地球の4倍', '8年'],
      ['年周視差が0.20秒角', '5.0 pc'],
      ['半減期は13億年', '26億年'],
      ['平均6 cm/年', '600 km'],
      ['距離が2倍', '1/4倍'],
      ['気圧差は12 hPa', 'A-B間。100 kmあたり4 hPa'],
      ['海水の密度が周囲より大きい', '同じ体積で質量が大きく']
    ]
  }[item.name];
  for (const [promptPart, expected] of expectedAdvancedAnswers || []) {
    const question = advanced.find(q => String(q[1]).includes(promptPart));
    if (!question || !String(question[2][question[3]]).includes(expected)) {
      errors.push(label + ': advanced answer mismatch for "' + promptPart + '" (expected "' + expected + '").');
    }
  }
  if (item.name === 'biology') {
    const enzymeQuestion = bank.find(q => String(q[1]).includes('アミラーゼの反応速度に対する温度の影響'));
    const expected = '温度だけを変え、pH・基質量・酵素量・反応時間をそろえる';
    if (!enzymeQuestion || enzymeQuestion[2][enzymeQuestion[3]] !== expected || !String(enzymeQuestion[4]).includes('酵素量')) {
      errors.push('biology: enzyme temperature experiment must control pH, substrate amount, enzyme amount, and reaction time.');
    }
  }
  if (item.name === 'chemistry') {
    const elementQuestion = bank.find(q => String(q[1]).includes('元素と単体の違い'));
    if (!elementQuestion || elementQuestion[2][elementQuestion[3]] !== '元素は原子の種類、単体は1種類の元素からできた純物質') {
      errors.push('chemistry: element/simple-substance definition must distinguish atom type from a pure substance made of one element.');
    }
  }
  if (item.name === 'physics') {
    const expectedStandard = [
      ['初速度2 m/sの物体が3 m/s²の加速度で4秒間', '14 m/s、32 m'],
      ['質量5 kgの物体を水平面上で20 N', '3 m/s²'],
      ['高さ5 mから静かに落とした。高さ2 m', '約7.7 m/s'],
      ['力の向きと60°の角度をなす方向へ', '25 J'],
      ['媒質Bでの振動数と速さ', '4 Hz、8 m/s'],
      ['120 Vで使用し、0.50 Aの電流が2.0分間', '7200 J'],
      ['運動量ベクトルの和の大きさ', '約7.2 kg·m/s'],
      ['ばね定数200 N/mのばねに質量0.50 kg', '0.31 s'],
      ['距離を3倍にしたとき、引力の大きさ', '2/9倍'],
      ['磁束密度0.20 Tの一様な磁場中', '0.30 N']
    ];
    for (const [promptPart, expected] of expectedStandard) {
      const question = bank.find(q => String(q[1]).includes(promptPart));
      if (!question || !String(question[2][question[3]]).includes(expected)) {
        errors.push('physics: standard question answer mismatch for "' + promptPart + '" (expected "' + expected + '").');
      }
      if (question && basicIndices.includes(bank.indexOf(question))) {
        errors.push('physics: multi-step standard question is incorrectly classified as basic: "' + promptPart + '".');
      }
    }
    if (basicIndices.length !== 27 || bank.length - basicIndices.length !== 11) {
      errors.push('physics: expected 27 basic and 11 standard questions after difficulty review.');
    }
  }
  if (item.name === 'biology') {
    for (const promptPart of ['植物ホルモンのオーキシン', '生態系でエネルギーが移動', '完全優性で、ヘテロ接合体']) {
      const question = bank.find(q => String(q[1]).includes(promptPart));
      if (!question || !basicIndices.includes(bank.indexOf(question))) errors.push('biology: direct recall/Mendel ratio item should be basic: ' + promptPart);
    }
  }
  if (item.name === 'chemistry') {
    const calculation = bank.find(q => String(q[1]).includes('0.50 mol/LのNaCl水溶液250 mL'));
    if (!calculation || calculation[2][calculation[3]] !== '7.31 g' || basicIndices.includes(bank.indexOf(calculation))) errors.push('chemistry: concentration-to-mass multi-step calculation must remain standard and calculate 7.31 g.');
    const dilution = bank.find(q => String(q[1]).includes('溶質0.50 molを含む溶液2.0 Lから250 mL'));
    if (!dilution || dilution[2][dilution[3]] !== '0.0625 mol/L' || basicIndices.includes(bank.indexOf(dilution))) errors.push('chemistry: aliquot-and-dilution multi-step calculation must remain standard and calculate 0.0625 mol/L.');
  }
  if (item.name === 'physics') {
    const firstLaw = bank.find(q => String(q[1]).includes('気体に200 Jの熱を加えたところ'));
    if (!firstLaw || firstLaw[2][firstLaw[3]] !== '80 J' || basicIndices.includes(bank.indexOf(firstLaw))) errors.push('physics: first-law calculation must yield 80 J of work and remain standard.');
    for (const promptPart of ['水平面内で東向き3 m/s', '回転軸からの垂直距離が2倍']) {
      const question = bank.find(q => String(q[1]).includes(promptPart));
      if (!question || !basicIndices.includes(bank.indexOf(question))) errors.push('physics: direct one-step item should be basic: ' + promptPart);
    }
  }
  if (item.name === 'earth science') {
    for (const promptPart of ['ケプラーの第3法則の内容', '海洋の表層循環に大きく関係', '地球で季節が生じる主な理由', '乱されていない地層Aの下にB', '初期微動継続時間が長い', '遠方の銀河のスペクトルに赤方偏移']) {
      const question = bank.find(q => String(q[1]).includes(promptPart));
      if (!question || !basicIndices.includes(bank.indexOf(question))) errors.push('earth science: direct knowledge item should be basic: ' + promptPart);
    }
  }
  console.log(label + ': ' + bank.length + ' base (' + basicIndices.length + ' basic, ' + (bank.length - basicIndices.length) + ' standard), ' + advanced.length + ' advanced');
}
if (errors.length) {
  console.error(errors.join('\\n'));
  process.exit(1);
}
console.log('Science difficulty and question-bank structure checks passed.');
