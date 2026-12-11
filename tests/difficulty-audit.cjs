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
    const statedAnswer = String(q[4] || '').match(/(?:正解は|答えは|正答は)\\s*([A-D])/);
    if (statedAnswer && q[3] !== statedAnswer[1].charCodeAt(0) - 65) errors.push(where + ': explanation answer label does not match answer index');
    const prompt = String(q[1] || '').normalize('NFKC').toLocaleLowerCase().replace(/\\s+/g, '');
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
    const statedAnswer = String(q[4] || '').match(/(?:正解は|答えは|正答は)\\s*([A-D])/);
    if (statedAnswer && q[3] !== statedAnswer[1].charCodeAt(0) - 65) errors.push(where + ': explanation answer label does not match answer index');
    const prompt = String(q[1] || '').normalize('NFKC').toLocaleLowerCase().replace(/\\s+/g, '');
    if (prompt && prompts.has(prompt)) errors.push(where + ': duplicate prompt across base/advanced banks');
    prompts.add(prompt);
  }
  if (Math.max(...answerPositions) - Math.min(...answerPositions) > 1) errors.push(label + ': correct answer positions must be balanced A-D; found ' + answerPositions.join(','));
  if (!source.includes('q[' + item.slot + ']=') || !source.includes('q[' + item.slot + ']=3')) errors.push(label + ': difficulty assignment missing or advanced level not set to 3');
  console.log(label + ': ' + bank.length + ' base (' + basicIndices.length + ' basic, ' + (bank.length - basicIndices.length) + ' standard), ' + advanced.length + ' advanced');
}
if (errors.length) {
  console.error(errors.join('\\n'));
  process.exit(1);
}
console.log('Science difficulty and question-bank structure checks passed.');
