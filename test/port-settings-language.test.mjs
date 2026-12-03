import test from 'node:test';
import assert from 'node:assert/strict';
import {runInNewContext} from 'node:vm';
import {injectLocale} from '../board/src/locale.ts';
import {boardFeatures} from '../board/src/config.ts';
function mount(enabled,hasSettings){
  const children=[],settings={querySelector:()=>null,append:e=>children.push(e),prepend:e=>children.push(e)};
  let header;
  const node=()=>({dataset:{},append(){},setAttribute(){},addEventListener(){},querySelectorAll:()=>[],remove(){header=null;}});
  const nav={querySelector:()=>null,append:e=>header=e};
  const doc={readyState:'complete',documentElement:{},body:{querySelectorAll:()=>[]},getElementById:()=>hasSettings?settings:null,
    querySelector:s=>s==='nav.top'?nav:s==='.lang-switch'?header:null,createElement:node,createTextNode:s=>s,
    createTreeWalker:()=>({nextNode:()=>null})};
  const script=injectLocale('<body></body>',enabled).match(/<script>([\s\S]*?)<\/script>/)[1];
  const window={};runInNewContext(script,{window,document:doc,localStorage:{getItem:()=>null},NodeFilter:{SHOW_TEXT:4},MutationObserver:class{observe(){}},addEventListener(){}});
  return {header,children,lang:doc.documentElement.lang};
}
test('settings-only mode mounts one language control and defaults to English',()=>{
  const result=mount(true,true);assert.equal(result.header,undefined);assert.equal(result.children.length,1);assert.equal(result.lang,'en');
  assert.equal(boardFeatures().settingsLanguage,true);assert.equal(boardFeatures({settingsLanguage:false}).settingsLanguage,false);
});
test('missing settings preserves reachable language control; disabled mode keeps header switch',()=>{
  assert.ok(mount(true,false).header);assert.ok(mount(false,true).header);
});
