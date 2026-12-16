import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,copyFile,readFile,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,dirname} from 'node:path';
import {ICONS,PAGES,iconHref,checkFaviconRefs} from '../scripts/check-favicon-refs.mjs';
const base=new URL('../',import.meta.url);
async function fixture(fn){const root=await mkdtemp(join(tmpdir(),'hs-icon-gate-'));try{
 for(const name of Object.keys(ICONS))await copyFile(new URL(name,base),join(root,name));
 for(const page of PAGES){const target=join(root,page);await mkdir(dirname(target),{recursive:true});let html=await readFile(new URL(page,base),'utf8');for(const name of Object.keys(ICONS))html=html.replace(new RegExp('href="/'+name.replaceAll('.','\\.')+'(?:\\?v=[^"]*)?"','g'),'href="'+iconHref(name)+'"');await writeFile(target,html);}
 await fn(root);
}finally{await rm(root,{recursive:true,force:true});}}
test('normal: all 14 pages and 42 immutable-content versioned references',()=>fixture(async root=>{const result=await checkFaviconRefs(root);assert.equal(result.references,42);assert.equal(result.pages,14);}));
for(const name of Object.keys(ICONS))test('old unversioned '+name+' stops',()=>fixture(async root=>{const p=join(root,'index.html');await writeFile(p,(await readFile(p,'utf8')).replace(iconHref(name),'/'+name));await assert.rejects(checkFaviconRefs(root),/REF_MISMATCH/);}));
test('missing one reference stops',()=>fixture(async root=>{const p=join(root,'index.html');await writeFile(p,(await readFile(p,'utf8')).replace(/<link rel="apple-touch-icon"[^>]*>/,''));await assert.rejects(checkFaviconRefs(root),/REF_COUNT/);}));
test('missing page stops',()=>fixture(async root=>{await rm(join(root,PAGES[0]));await assert.rejects(checkFaviconRefs(root),/PAGE_MISSING/);}));
test('duplicate reference stops',()=>fixture(async root=>{const p=join(root,'index.html');await writeFile(p,(await readFile(p,'utf8'))+'<link rel="icon" href="'+iconHref('favicon.ico')+'">');await assert.rejects(checkFaviconRefs(root),/REF_COUNT/);}));
test('wrong version stops',()=>fixture(async root=>{const p=join(root,'index.html');await writeFile(p,(await readFile(p,'utf8')).replace(iconHref('favicon.svg'),'/favicon.svg?v=old'));await assert.rejects(checkFaviconRefs(root),/REF_MISMATCH/);}));
test('other page with old reference stops',()=>fixture(async root=>{await writeFile(join(root,'other.html'),'<link rel="icon" href="/favicon.ico">');await assert.rejects(checkFaviconRefs(root),/UNEXPECTED_PAGE/);}));
for(const name of Object.keys(ICONS))test('altered image '+name+' stops even if references unchanged',()=>fixture(async root=>{await writeFile(join(root,name),'different image');await assert.rejects(checkFaviconRefs(root),/IMAGE_MISMATCH/);}));

const svg='<link rel="icon" type="image/svg+xml" href="'+iconHref('favicon.svg')+'">';
for(const [name,replacement] of [['comment','<!--'+svg+'-->'],['script','<script type="text/plain">'+svg+'</script>'],['style','<style>'+svg+'</style>'],['title','<title>'+svg+'</title>'],['template','<template>'+svg+'</template>'],['noscript','<noscript>'+svg+'</noscript>'],['body','</head><body>'+svg]])test('pseudo reference '+name+' cannot replace live head icon',()=>fixture(async root=>{const p=join(root,'index.html');await writeFile(p,(await readFile(p,'utf8')).replace(svg,replacement));await assert.rejects(checkFaviconRefs(root));}));
for(const [name,replacement] of [['unclosed comment','<!--'+svg],['unclosed quote','<link rel="icon type="image/svg+xml" href="'+iconHref('favicon.svg')+'">'],['duplicate href',svg.replace('href=', 'href="/old.svg" href=')],['escaped attribute',svg.replace('image/svg+xml','image/svg&#43;xml')]])test('ambiguous syntax '+name+' stops',()=>fixture(async root=>{const p=join(root,'index.html');await writeFile(p,(await readFile(p,'utf8')).replace(svg,replacement));await assert.rejects(checkFaviconRefs(root));}));
test('unrelated comments and script strings do not add icons',()=>fixture(async root=>{const p=join(root,'index.html');await writeFile(p,(await readFile(p,'utf8')).replace('</head>','<!--'+svg+'--><script type="text/plain">'+svg+'</script></head>'));assert.equal((await checkFaviconRefs(root)).references,42);}));
