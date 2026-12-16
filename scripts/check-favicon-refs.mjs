import {readFile,readdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {resolve,join,relative} from 'node:path';
import {fileURLToPath} from 'node:url';

export const ICONS=Object.freeze({
 'favicon.ico':'84b07e120ee85b641a888b41ed62d46e31a08c42b529ca5807011782bebf2e5d',
 'favicon.svg':'8e2d66fc5a1a30e4bfb713da515ba7e86e515bbfaa4a391a57421f8ce8b6fee0',
 'apple-touch-icon.png':'c5d04b45817336dce014cf226605c7d35f2d08e5ae34a91fb7571e9e7653d787'
});
export const PAGES=Object.freeze(['about/index.html','coming-soon/index.html','contact/index.html','index.html','jinenjo/index.html','line/index.html','privacy/index.html','recipes/index.html','recipes/jinenjo-butter-soy/index.html','recipes/jinenjo-ume-shiso/index.html','recipes/mukago-anchovy-garlic/index.html','recipes/mukago-rice/index.html','recipes/tororo-rice/index.html','wholesale/index.html']);
export const iconHref=name=>'/'+name+'?v='+ICONS[name].slice(0,12);
// Conservative HTML head tokenizer. Ambiguous syntax is rejected rather than
// accepted as a browser-equivalent icon declaration. Scripting is enabled.
function tagAt(html,start){
 let quote=null,end=start+1;
 for(;end<html.length;end++){const c=html[end];if(quote){if(c===quote)quote=null;}else if(c==='"'||c==="'")quote=c;else if(c==='>')break;}
 if(end===html.length||quote)throw Error('FAVICON_HTML_UNCLOSED_TAG');
 const text=html.slice(start+1,end),m=text.match(/^(\/?)([a-zA-Z][a-zA-Z0-9:-]*)([\s\S]*)$/);
 if(!m)throw Error('FAVICON_HTML_TAG_SYNTAX');
 return {name:m[2].toLowerCase(),closing:!!m[1],tail:m[3],end:end+1};
}
function linkAttrs(tail){
 const out={};let rest=tail;
 while(rest.trim()){
  const m=rest.match(/^\s+([a-zA-Z_:][\w:.-]*)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/);
  if(!m) {if(/^\s*\/\s*$/.test(rest))break;throw Error('FAVICON_HTML_ATTRIBUTE_SYNTAX');}
  const key=m[1].toLowerCase(),value=m[2]??m[3]??m[4]??'';
  if(Object.hasOwn(out,key)||/[\u0000]/.test(value))throw Error('FAVICON_HTML_ATTRIBUTE_AMBIGUOUS');
  out[key]=value;rest=rest.slice(m[0].length);
 }
 return out;
}
export function effectiveHeadLinks(html){
 let i=0,inHead=false,closed=false;const links=[];
 while(i<html.length){
  if(html.startsWith('<!--',i)){const end=html.indexOf('-->',i+4);if(end<0||html.slice(i+4,end).includes('--!>'))throw Error('FAVICON_HTML_UNCLOSED_COMMENT');i=end+3;continue;}
  if(/^<!doctype\s/i.test(html.slice(i))&&!inHead){const end=html.indexOf('>',i);if(end<0)throw Error('FAVICON_HTML_DOCTYPE');i=end+1;continue;}
  if(html[i]!=='<'){const end=html.indexOf('<',i),text=html.slice(i,end<0?html.length:end);if(text.trim())throw Error('FAVICON_HTML_HEAD_TEXT');i=end<0?html.length:end;continue;}
  const t=tagAt(html,i);i=t.end;
  if(!inHead){if(t.name==='html'&&!t.closing)continue;if(t.name!=='head'||t.closing)throw Error('FAVICON_HTML_HEAD_MISSING');inHead=true;continue;}
  if(t.name==='head'&&t.closing){if(t.tail.trim())throw Error('FAVICON_HTML_HEAD_SYNTAX');closed=true;break;}
  if(t.closing||!['link','meta','base','title','script','style','noscript'].includes(t.name))throw Error('FAVICON_HTML_INVALID_HEAD_TAG: '+t.name);
  if(t.name==='base')throw Error('FAVICON_HTML_BASE_UNSUPPORTED');
  if(['title','script','style','noscript'].includes(t.name)){
   if(/\/\s*$/.test(t.tail))throw Error('FAVICON_HTML_RAW_SELF_CLOSE');
   const endTag=new RegExp('</'+t.name+'\\s*>','ig');endTag.lastIndex=i;const end=endTag.exec(html);if(!end)throw Error('FAVICON_HTML_UNCLOSED_RAW: '+t.name);i=endTag.lastIndex;continue;
  }
  if(t.name==='link'){const a=linkAttrs(t.tail);if((a.rel||'').toLowerCase().split(/\s+/).some(x=>['icon','apple-touch-icon','apple-touch-icon-precomposed','mask-icon'].includes(x)))links.push(a);}
 }
 if(!inHead||!closed)throw Error('FAVICON_HTML_HEAD_UNCLOSED');
 // This site's body has no link declarations; reject even ambiguous late markup.
 if(/<link\b/i.test(html.slice(i)))throw Error('FAVICON_REF_COUNT: link outside head unsupported');
 return links;
}
export async function checkFaviconRefs(root) {
 root=resolve(root); const evidence=[];
 for(const [name,expected] of Object.entries(ICONS)) {
  const actual=createHash('sha256').update(await readFile(join(root,name))).digest('hex');
  if(actual!==expected)throw Error('FAVICON_IMAGE_MISMATCH: '+name);
 }
 const all=[];
 async function visit(dir){for(const e of await readdir(dir,{withFileTypes:true})){
  if(e.name.startsWith('.')||['node_modules','scripts','tests','docs','tasks','backup'].includes(e.name))continue;
  const p=join(dir,e.name);if(e.isSymbolicLink())throw Error('FAVICON_UNEXPECTED_LINK: '+relative(root,p));
  if(e.isDirectory())await visit(p);else if(e.name.endsWith('.html'))all.push(relative(root,p).split('\\').join('/'));
 }}
 await visit(root);
 for(const page of PAGES)if(!all.includes(page))throw Error('FAVICON_PAGE_MISSING: '+page);
 for(const page of all){
  const html=await readFile(join(root,page),'utf8');
  if(!PAGES.includes(page)){if(/<link\b/i.test(html))throw Error('FAVICON_UNEXPECTED_PAGE: '+page);continue;}
  const links=effectiveHeadLinks(html);
  if(!PAGES.includes(page)){if(links.length)throw Error('FAVICON_UNEXPECTED_PAGE: '+page);continue;}
  if(links.length!==3)throw Error('FAVICON_REF_COUNT: '+page);
  const wanted=[{rel:'icon',sizes:'any',href:iconHref('favicon.ico')},{rel:'icon',type:'image/svg+xml',href:iconHref('favicon.svg')},{rel:'apple-touch-icon',href:iconHref('apple-touch-icon.png')}];
  for(const ref of wanted){if(links.filter(a=>Object.entries(ref).every(([k,v])=>a[k]===v)).length!==1)throw Error('FAVICON_REF_MISMATCH: '+page+' '+ref.href);evidence.push({page,...ref});}
 }
 if(evidence.length!==42)throw Error('FAVICON_TOTAL_MISMATCH');
 return {passed:true,pages:14,references:42,icons:ICONS,evidence};
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url))console.log(JSON.stringify(await checkFaviconRefs(process.argv[2]||resolve(fileURLToPath(new URL('..',import.meta.url)))),null,2));
