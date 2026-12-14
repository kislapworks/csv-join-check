import {createHash} from 'node:crypto';
import {readFileSync, writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';

const local = file => fileURLToPath(new URL(file, import.meta.url));
const source = file => readFileSync(local(file), 'utf8').replace(/\r\n?/g, '\n').trimEnd();
function panel(id, name) {
  const side = id.toUpperCase();
  return `<article>
<h2><i>${side}</i> ${name}</h2>
<label class="picker"><span id="${id}Name">Choose file</span><b>Browse</b>
<input type="file" id="${id}File" aria-label="File ${side}" aria-describedby="${id}Status" accept=".csv,.tsv,.txt,text/csv,text/tab-separated-values" autocomplete="off"></label>
<p class="status" id="${id}Status" role="status"></p>
<div class="fields">
<label>ID column in ${side}<select id="${id}Column" autocomplete="off" disabled></select></label>
<label>Separator<select id="${id}Delim" aria-label="Separator in ${side}" autocomplete="off" disabled>
<option value="auto">Auto</option><option value=",">Comma</option><option value=";">Semicolon</option><option value="&#9;">Tab</option>
</select></label>
</div>
</article>`;
}

const js = [source('join.cjs'), source('ui.js')].join('\n\n');
if (/<\/script/i.test(js)) throw Error('Unexpected closing tag in script.');
const digest = createHash('sha256').update(js).digest('base64');
const page = source('page.html.in').replace('@@DIGEST@@', digest)
  .replace('@@PANELS@@', () => panel('a','Keep these rows') + '\n' + panel('b','Look for matches here'))
  .replace('@@SCRIPT@@', () => js) + '\n';
if (process.argv.includes('--check')) {
  if (source('index.html') !== page.trimEnd()) throw Error('Rebuild index.html first.');
} else {
  writeFileSync(local('index.html'), page);
}
