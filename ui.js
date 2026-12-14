'use strict';
const byId = id => document.getElementById(id);
const fmt = n => n.toLocaleString('en-US');
const label = (n, what) => fmt(n) + ' ' + what + (n === 1 ? '' : 's');
const samples = [
  'Order ID,Zone\nKW-01,East\nKW-02,West\nKW-03,North\nKW-04,South\nKW-04,South\n,West',
  'Reference,Status\nKW-01,Packed\nKW-02,Sent\nKW-02,Refunded\nKW-04,Sent\nKW-04,Returned\nKW-05,Packed'
];
const slots = ['a','b'].map(id => ({
  file: byId(id + 'File'), column: byId(id + 'Column'), delim: byId(id + 'Delim'),
  status: byId(id + 'Status'), name: byId(id + 'Name'), version: 0, table: null, source: null
}));
let demo = false, latest = null;

function displayTable(slot) {
  slot.column.replaceChildren(new Option('Choose a column', ''));
  slot.column.disabled = true;
  slot.table = null;
  if (slot.source !== null) {
    slot.delim.disabled = false;
    try {
      const table = parseTable(slot.source, slot.delim.value);
      table.header.forEach((name, idx) => slot.column.add(new Option(name, String(idx))));
      const key = table.header.findIndex(s => /^(?:(?:order|purchase|invoice|transaction)[ _-]?)?(?:id|reference|ref|number|no\.?|#)$/i.test(s));
      if (key >= 0 || table.header.length === 1) slot.column.value = String(Math.max(0, key));
      slot.table = table;
      slot.column.disabled = false;
      slot.status.textContent = label(table.rows.length, 'record') + ' · ' + label(table.header.length, 'column');
    } catch (e) { slot.status.textContent = e.message; }
  }
  refresh();
}

function resetSlot(slot) {
  slot.version++;
  slot.file.value = '';
  slot.source = slot.table = null;
  slot.delim.value = 'auto';
  slot.delim.disabled = true;
  slot.column.disabled = true;
  slot.column.replaceChildren(new Option('Choose a column', ''));
  slot.name.textContent = 'Choose file';
  slot.status.textContent = 'CSV or TSV with column names';
}

function clearAll(useSamples) {
  demo = useSamples;
  byId('trim').checked = false;
  byId('mode').textContent = demo ? 'Fictional sample' : 'Your files';
  slots.forEach(resetSlot);
  if (demo) slots.forEach((slot, i) => {
    slot.source = samples[i];
    slot.name.textContent = ['orders.csv', 'events.csv'][i];
    displayTable(slot);
  });
  refresh();
}

async function readFile(slot, file) {
  if (!file) return;
  if (demo) clearAll(false);
  resetSlot(slot);
  slot.name.textContent = file.name;
  slot.status.textContent = 'Reading this file…';
  const version = slot.version;
  refresh();
  if (file.size > LIMITS.bytes) { slot.status.textContent = 'Choose a file of 5 MiB or less.'; return; }
  try {
    const data = await file.arrayBuffer();
    if (version !== slot.version) return;
    slot.source = new TextDecoder('utf-8', {fatal:true}).decode(data);
    displayTable(slot);
  } catch {
    if (version === slot.version) slot.status.textContent = 'Could not read this file. Save a UTF-8 CSV copy.';
  }
}

function positionText(nums) {
  if (!nums.length) return '—';
  const start = nums.slice(0, 5).join(', ');
  return nums.length > 5 ? start + ' and ' + fmt(nums.length - 5) + ' more' : start;
}

function refresh() {
  byId('body').replaceChildren();
  byId('result').hidden = true;
  byId('empty').hidden = false;
  latest = null;
  if (!slots.every(s => s.table && s.column.value !== '')) return;
  const [a,b] = slots;
  const r = analyze(a.table, Number(a.column.value), b.table, Number(b.column.value), byId('trim').checked);
  latest = r;
  byId('empty').hidden = true;
  byId('result').hidden = false;
  byId('flag').textContent = r.extra ? 'Rows multiply' : r.groups.length ? 'Check the exceptions' : 'One to one';
  byId('result').classList.toggle('warn', !!r.groups.length);
  byId('headline').textContent = label(r.rowsA,'row') + ' in A → ' + fmt(r.leftRows) + ' after a left join';
  byId('detail').textContent = r.extra ?
    label(r.expandedKeys,'shared ID') + (r.expandedKeys === 1 ? ' repeats' : ' repeat') + ' in B, adding ' + label(r.extra,'row') + '. Check those records before summing amounts from A.' :
    r.groups.length ? 'The row count stays the same. Check blanks, missing matches or repeated IDs before you merge.' :
      'Every ID occurs once in each file. Amounts and other fields have not been compared.';
  byId('shared').textContent = fmt(r.safe) + ' / ' + fmt(r.both);
  byId('inner').textContent = fmt(r.pairs);
  byId('missing').textContent = fmt(r.gapsA) + ' / ' + fmt(r.gapsB);
  byId('repeat').textContent = fmt(r.duplicateA) + ' / ' + fmt(r.duplicateB);
  byId('blanks').textContent = 'Blank ID records in A and B: ' + fmt(r.blankA) + ' and ' + fmt(r.blankB) + '. Nonblank IDs with outer spaces: ' +
    fmt(r.spaces[0]) + ' and ' + fmt(r.spaces[1]) + (r.trim ? '. Outer spaces ignored.' : '. Outer spaces matter.');
  const limit = 12;
  byId('exceptions').hidden = !r.groups.length;
  byId('clearResult').hidden = !!r.groups.length;
  byId('howMany').textContent = r.groups.length > limit ? 'Showing the first ' + limit + ' of ' + fmt(r.groups.length) + ' groups. The CSV includes every exception.' :
    label(r.groups.length,'group') + ' to check. The header counts as record 1.';
  for (const g of r.groups.slice(0, limit)) {
    const tr = document.createElement('tr');
    for (const value of [g.kind, positionText(g.left), positionText(g.right), g.added ? '+' + fmt(g.added) : '0']) {
      const td = document.createElement('td');
      td.textContent = value;
      tr.append(td);
    }
    byId('body').append(tr);
  }
}

slots.forEach(slot => {
  slot.file.addEventListener('change', () => readFile(slot, slot.file.files[0]));
  slot.delim.addEventListener('change', () => displayTable(slot));
  slot.column.addEventListener('change', refresh);
});
byId('trim').addEventListener('change', refresh);
byId('example').addEventListener('click', () => clearAll(true));
byId('clear').addEventListener('click', () => clearAll(false));
byId('save').addEventListener('click', () => {
  if (!latest || !latest.groups.length) return;
  const url = URL.createObjectURL(new Blob([exportPositions(latest)], {type:'text/csv;charset=utf-8'}));
  const link = document.createElement('a');
  link.href = url;
  link.download = 'join-exceptions.csv';
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
});
window.addEventListener('pagehide', () => clearAll(false));
clearAll(true);
