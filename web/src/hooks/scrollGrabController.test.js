import {test} from 'node:test';
import assert from 'node:assert/strict';
import {canScroll,canStartScrollGrab,findScrollTarget,createScrollGrabController} from './scrollGrabController.js';
function element(parent=null,{scroll=false,wide=false,hard=false,button=false,row=false}={}){
 return {parentElement:parent,scrollHeight:scroll?500:100,clientHeight:100,scrollWidth:wide?500:100,clientWidth:100,scrollTop:50,scrollLeft:50,style:{overflowY:scroll?'auto':'visible',overflowX:wide?'auto':'visible'},attrs:new Set(),setAttribute(k){this.attrs.add(k)},removeAttribute(k){this.attrs.delete(k)},contains(t){for(let n=t;n;n=n.parentElement)if(n===this)return true;return false},querySelector(){return null},closest(selector){if(selector.startsWith('input'))return hard?this:parent?.closest(selector)||null;if(selector.startsWith('button'))return button?this:parent?.closest(selector)||null;return null},matches(){return row;}};
}
globalThis.getComputedStyle=e=>e.style;
function event(type,props){return Object.assign(new Event(type,{cancelable:true}),props)};
function setup(){globalThis.window=new EventTarget();window.getSelection=()=>({removeAllRanges(){}});const root=element(null,{scroll:true}),row=element(root,{button:true,row:true});const c=createScrollGrabController();const down={pointerType:'mouse',button:0,isPrimary:true,pointerId:1,target:row,clientX:10,clientY:100};return {root,row,c,down};}
test('nearest scrollable surface wins, control exclusion is inherited, rows support drag',()=>{
 const root=element(null,{scroll:true}),child=element(root,{scroll:true,wide:true}),row=element(child,{button:true,row:true}),field=element(row,{hard:true});
 assert.equal(findScrollTarget(row,root,'y'),child);assert.equal(canScroll(child,'x'),true);assert.equal(canStartScrollGrab(row),true);assert.equal(canStartScrollGrab(field,{allowButtons:true}),false);assert.equal(canStartScrollGrab(element(child,{button:true})),false);
});
test('drag scrolls, suppresses only drag-generated click, and allows subsequent real click',()=>{
 const {root,row,c,down}=setup();c.start(down,root);window.dispatchEvent(event('pointermove',{pointerId:1,buttons:1,clientX:10,clientY:60}));assert.equal(root.scrollTop,90);assert.ok(root.attrs.has('data-scroll-grabbing'));window.dispatchEvent(event('pointerup',{pointerId:1}));assert.ok(!root.attrs.has('data-scroll-grabbing'));let prevented=0;c.click({detail:1,target:row,preventDefault(){prevented++},stopPropagation(){}});assert.equal(prevented,1);c.start(down,root);window.dispatchEvent(event('pointerup',{pointerId:1}));c.click({detail:1,target:row,preventDefault(){prevented++},stopPropagation(){}});assert.equal(prevented,1);c.cancel();
});
test('touch, inputs, and tiny motion do not drag; keyboard clicks remain untouched',()=>{
 const {root,row,c,down}=setup();for(const p of [{...down,pointerType:'touch'},{...down,target:element(row,{hard:true})},down]){c.start(p,root);window.dispatchEvent(event('pointermove',{pointerId:1,buttons:1,clientX:10,clientY:97}));window.dispatchEvent(event('pointerup',{pointerId:1}));}assert.equal(root.scrollTop,50);c.start(down,root);window.dispatchEvent(event('pointermove',{pointerId:1,buttons:1,clientX:10,clientY:50}));window.dispatchEvent(event('pointerup',{pointerId:1}));c.click({detail:0,target:row,preventDefault(){assert.fail('keyboard click intercepted')},stopPropagation(){}});c.cancel();
});