'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {createHash} = require('node:crypto');
const {readFileSync} = require('node:fs');
const {join} = require('node:path');
const {parseTable, analyze, exportPositions, LIMITS} = require('./join.cjs');
const table = keys => parseTable('ID\n' + keys.map(s => '"' + s.replaceAll('"','""') + '"').join('\n'));
const check = (a,b,trim=false) => analyze(table(a),0,table(b),0,trim);

test('one repeated key on each side can multiply several rows', () => {
  const r = check(['01','02','03','04','04',''], ['01','02','02','04','04','05']);
  assert.deepEqual([r.leftRows, r.pairs, r.extra, r.safe, r.both, r.gapsA, r.gapsB], [9,7,3,1,3,2,1]);
  assert.deepEqual([r.duplicateA,r.duplicateB,r.expandedKeys], [1,2,2]);
  assert.deepEqual(r.groups[0], {kind:'Many to many',left:[5,6],right:[5,6],added:2});
  assert.equal(r.groups.length,5);
});
test('many to one keeps the original row count and remains visible', () => {
  const r = check(['0','0','__proto__'], ['__proto__','0']);
  assert.equal(r.leftRows,3);
  assert.deepEqual(r.groups,[{kind:'Many to one',left:[2,3],right:[3],added:0}]);
});
test('a clean pair has no review rows', () => {
  const r = check(['😀','零','A','a'], ['A','a','零','😀']);
  assert.equal(r.safe,4);
  assert.deepEqual(r.groups,[]);
});
test('only the explicit option changes nonblank keys', () => {
  const a = ['007','A',' 12 ','12','12 '], b = ['7','a','12'];
  assert.equal(check(a,b).pairs,1);
  assert.equal(check(a,b,true).pairs,3);
  assert.deepEqual(check(a,b).spaces,[2,0]);
});
test('blank and all-space IDs never match, including after trimming', () => {
  for (const trim of [true,false]) {
    const r = check([' ','','\t'],['  ',''],trim);
    assert.deepEqual([r.blankA,r.blankB,r.pairs,r.leftRows,r.groups.length], [3,2,0,3,5]);
  }
});
test('quoted line breaks, literal quotes and blank records preserve positions', () => {
  const t = parseTable('\uFEFF"Order, ref";Name\r\n"ab""cd";"North\nSouth"\r\n\r\nK;X\r\n');
  assert.deepEqual(t.header,['Order, ref','Name']);
  assert.equal(t.delim,';');
  assert.deepEqual(t.rows,[{record:2,fields:['ab"cd','North\nSouth']},{record:4,fields:['K','X']}]);
  assert.equal(parseTable('A\tB\nv\tw').delim,'\t');
  assert.equal(parseTable('ID\na,b', ';').rows[0].fields[0],'a,b');
});
test('rejects malformed and structurally ambiguous inputs', () => {
  for (const input of ['','ID\n','\nID\n1','a,b\n1','a,a\nx,y','a,  \nx,y','id\n"test','ID\nx"z','id\n"a"x','id\n\0']) {
    assert.throws(() => parseTable(input));
  }
  assert.throws(() => analyze(table(['x']),2,table(['y']),0));
});
test('downloads include only positions and generated labels', () => {
  const left = parseTable('Visible name,Hidden value\n=HIDDEN(),mock.person@example.invalid\n"=HIDDEN()",123.91\nother,CONFIDENTIAL');
  const right = table(['=HIDDEN()', '@hidden','']);
  const csv = exportPositions(analyze(left,0,right,0));
  assert.doesNotMatch(csv,/visible|hidden|other|123\.91|@|confidential/i);
  const out = parseTable(csv);
  assert.equal(out.rows.length,6);
  assert.equal(out.header.length,8);
  assert.deepEqual(out.rows.map(x => x.fields[2]+x.fields[3]).sort(),['A2','A3','A4','B2','B3','B4']);
});
test('compares against an independent nested loop on small random samples', () => {
  let seed = 919;
  const rnd = n => { seed = (Math.imul(1_664_525,seed)+1_013_904_223) >>> 0; return seed % n; };
  const values = ['0','00','r','R','',' 山','山','   ','9',' 9 '];
  const sample = () => Array.from({length:1+rnd(29)}, () => values[rnd(values.length)]);
  for (let i=0;i<300;i++) {
    const a = sample(), b = sample(), trim = i%2 === 0;
    const key = k => trim ? k.trim() : k;
    const count = (k,data) => !k.trim() ? 0 : data.filter(v=>key(k)===key(v)).length;
    const r = check(a,b,trim);
    const matches = a.map(k=>count(k,b));
    assert.equal(r.gapsA,matches.filter(n=>!n).length);
    assert.equal(r.gapsB,b.filter(k=>!count(k,a)).length);
    assert.equal(r.leftRows,matches.reduce((n,x)=>n+Math.max(1,x),0));
    assert.equal(r.pairs,matches.reduce((n,x)=>n+x,0));
    assert.equal(r.safe,a.filter(k=>count(k,b)===1 && count(k,a)===1).length);
    assert.equal(r.groups.reduce((n,x)=>n+x.left.length+x.right.length,0)+2*r.safe,a.length+b.length);
  }
});
test('counts a large product without building it and enforces the limit', () => {
  const t = parseTable('id\n' + 'X\n'.repeat(LIMITS.rows));
  const r = analyze(t,0,t,0);
  assert.equal(r.pairs,400_000_000);
  assert.equal(r.extra,399_980_000);
  assert.equal(r.groups.length,1);
  assert.equal(exportPositions(r).trimEnd().split('\r\n').length,40_001);
  assert.throws(() => parseTable('id\n' + 'X\n'.repeat(LIMITS.rows+1)),/20,000/);
  assert.throws(() => parseTable('x,'.repeat(128)+'y\n'),/128/);
  assert.throws(() => parseTable('ID,'+'x,'.repeat(26)+'z\n'+'x,'.repeat(27)+'z\n'),/unique/);
  assert.throws(() => parseTable(Array.from({length:26},(_,i)=>'x'+i).join(',')+'\n'+('x,'.repeat(25)+'y\n').repeat(19500)),/500,000/);
});
test('offline copy allows just the single built-in script and no connections', () => {
  const html = readFileSync(join(__dirname,'index.html'),'utf8').replace(/\r\n?/g,'\n');
  const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)];
  assert.equal(scripts.length,1);
  const hash = createHash('sha256').update(scripts[0][1]).digest('base64');
  assert.ok(html.includes("script-src 'sha256-"+hash+"'"));
  assert.ok(html.includes("connect-src 'none'"));
  assert.doesNotMatch(html,/<(?:script|link|img)\s[^>]*(?:src|href)="https?:/i);
});
