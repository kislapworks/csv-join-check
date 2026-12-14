'use strict';

const LIMITS = Object.freeze({bytes: 5 * 1024 * 1024, rows: 20000, columns: 128, cells: 500000});

function separator(text) {
  const counts = new Map([[',', 0], [';', 0], ['\t', 0]]);
  let quoted = false;
  for (const ch of text) {
    if (ch === '"') quoted = !quoted;
    if (quoted) continue;
    if (ch === '\r' || ch === '\n') break;
    if (counts.has(ch)) counts.set(ch, counts.get(ch) + 1);
  }
  return [...counts].sort((a, b) => b[1] - a[1])[0][0];
}

function parseTable(source, choice = 'auto') {
  if (typeof source !== 'string' || source.includes('\0')) throw Error('Choose a UTF-8 text file.');
  const text = source.replace(/^\uFEFF/, '');
  const delim = choice === 'auto' ? separator(text) : choice;
  if (![',', ';', '\t'].includes(delim)) throw Error('Choose a separator.');
  let value = '', fields = [], quoted = false, closed = false, started = false;
  let record = 1, header = null, cells = 0;
  const rows = [];
  function endCell() {
    if (fields.length >= LIMITS.columns) throw Error('Keep at most 128 columns.');
    if (++cells > LIMITS.cells) throw Error('Keep at most 500,000 cells. A file with only the ID column works.');
    fields.push(value);
    value = '';
    closed = false;
  }
  function endRecord() {
    if (record > LIMITS.rows + 1) throw Error('Keep at most 20,000 records after the header, including empty lines.');
    if (started) {
      endCell();
      if (!header) {
        header = fields.map(s => s.trim());
        if (header.some(s => !s || s.length > 160) || new Set(header).size !== header.length) {
          throw Error('Give each column a unique, nonempty name of up to 160 characters.');
        }
      } else {
        if (fields.length !== header.length) {
          throw Error('Record ' + record + ' has ' + fields.length + ' fields, expected ' + header.length + '. Check the separator.');
        }
        rows.push({record, fields});
      }
    } else if (!header) {
      throw Error('The first record must contain column names.');
    }
    started = false;
    fields = [];
    record++;
  }
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch !== '"') value += ch;
      else if (text[i + 1] === '"') { value += '"'; i++; }
      else { quoted = false; closed = true; }
    } else if (ch === delim) {
      started = true;
      endCell();
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      endRecord();
    } else if (closed || (ch === '"' && value.length)) {
      throw Error('Check the quotation marks in record ' + record + '.');
    } else {
      started = true;
      if (ch === '"') quoted = true;
      else value += ch;
    }
  }
  if (quoted) throw Error('A quoted field is still open in record ' + record + '.');
  if (started) endRecord();
  if (!header || !rows.length) throw Error('Include a header and at least one data record.');
  return {header, rows, delim};
}

function analyze(a, ai, b, bi, trim = false) {
  const index = new Map(), groups = [];
  const blanks = [[], []], spaces = [0, 0];
  for (const [side, table, col] of [[0, a, ai], [1, b, bi]]) {
    if (!Number.isInteger(col) || col < 0 || col >= table.header.length) throw Error('Select a column on both sides.');
    for (const row of table.rows) {
      const raw = row.fields[col];
      const clean = raw.trim();
      if (!clean) { blanks[side].push(row.record); continue; }
      if (raw !== clean) spaces[side]++;
      const key = trim ? clean : raw;
      if (!index.has(key)) index.set(key, [[], []]);
      index.get(key)[side].push(row.record);
    }
  }
  let pairs = 0, extra = 0, safe = 0, both = 0, leftOnly = 0, rightOnly = 0;
  let expandedKeys = 0, duplicateA = 0, duplicateB = 0;
  for (const [left, right] of index.values()) {
    const m = left.length, n = right.length;
    if (m > 1) duplicateA++;
    if (n > 1) duplicateB++;
    if (m === 1 && n === 1) { safe++; pairs++; both++; continue; }
    let kind;
    if (!m) { kind = 'Only in B'; rightOnly += n; }
    else if (!n) { kind = 'Only in A'; leftOnly += m; }
    else {
      both++;
      kind = n === 1 ? 'Many to one' : m === 1 ? 'One to many' : 'Many to many';
    }
    const added = m * Math.max(0, n - 1);
    if (added) expandedKeys++;
    pairs += m * n;
    extra += added;
    groups.push({kind, left, right, added});
  }
  groups.sort((x,y) => y.added - x.added);
  for (const [side, nums] of blanks.entries()) {
    for (const num of nums) groups.push({kind: 'Blank in ' + (side ? 'B' : 'A'),
      left: side ? [] : [num], right: side ? [num] : [], added: 0});
  }
  const rowsA = a.rows.length, rowsB = b.rows.length;
  const gapsA = leftOnly + blanks[0].length, gapsB = rightOnly + blanks[1].length;
  if (pairs + gapsA !== rowsA + extra) throw Error('Record counts disagree. Check your files.');
  return {rowsA, rowsB, pairs, extra, safe, both, gapsA, gapsB, expandedKeys,
    leftRows: pairs + gapsA, duplicateA, duplicateB, blankA: blanks[0].length, blankB: blanks[1].length,
    spaces, groups, trim};
}

// Use one line per source record. Large groups never create a cross product here.
// All output values originate from labels or counts. User-supplied strings are excluded.
function exportPositions(result) {
  const lines = ['Group,Finding,Source,CSV record,Records in A,Records in B,Extra rows per A record,Ignore outer spaces'];
  result.groups.forEach(({kind, left, right}, i) => {
    for (const [source, nums] of [['A', left], ['B', right]]) {
      for (const record of nums) {
        lines.push([i + 1, kind, source, record, left.length, right.length,
          source === 'A' ? Math.max(0, right.length - 1) : '', result.trim ? 'Yes' : 'No'].join(','));
      }
    }
  });
  return lines.join('\r\n') + '\r\n';
}

if (typeof module !== 'undefined') module.exports = {parseTable, analyze, exportPositions, LIMITS};
