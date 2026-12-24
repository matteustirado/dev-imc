const hardControl='input,textarea,select,a,label,summary,[contenteditable],[data-no-drag="true"],[role="slider"],[draggable="true"]';
const buttonSelector='button,[role="button"]';
const rowSelector='[data-grab-option],.people-directory-row,.workspace-chat-row,.list-card,.dropdown-item';
export function canScroll(element,axis){
 if(!element)return false;
 const style=getComputedStyle(element);
 return (axis==='x'||axis==='both')&&/^(auto|scroll)$/.test(style.overflowX)&&element.scrollWidth-element.clientWidth>1||
  (axis==='y'||axis==='both')&&/^(auto|scroll)$/.test(style.overflowY)&&element.scrollHeight-element.clientHeight>1;
}
export function canStartScrollGrab(target,{allowButtons=false}={}){
 if(!target?.closest||target.closest(hardControl))return false;
 const button=target.closest(buttonSelector);
 return !button||allowButtons||button.matches(rowSelector);
}
export function findScrollTarget(target,root,axis,inner){
 for(let node=target;node&&node!==root;node=node.parentElement){if(canScroll(node,axis))return node;}
 const candidate=inner?root.querySelector(inner):null;
 return canScroll(candidate,axis)&&candidate.contains(target)?candidate:canScroll(root,axis)?root:null;
}
export function createScrollGrabController(){
 let cleanup=null,suppressUntil=0,suppressRoot=null;
 function cancel(){cleanup?.();cleanup=null;suppressUntil=0;suppressRoot=null;}
 function start(event,root,{axis='y',inner,allowButtons=false,suppressWithoutOverflow=false}={}){
  if(event.pointerType!=='mouse'||event.button!==0||!event.isPrimary||event.defaultPrevented||!root)return;
  cancel();
  const target=event.target;
  if(!canStartScrollGrab(target,{allowButtons}))return;
  const scroll=findScrollTarget(target,root,axis,inner);
  if(!scroll&&!suppressWithoutOverflow)return;
  const controller=new AbortController(),{signal}=controller,pointerId=event.pointerId;
  const sx=event.clientX,sy=event.clientY,ox=scroll?.scrollLeft??0,oy=scroll?.scrollTop??0;
  const x=axis==='x'||axis==='both',y=axis==='y'||axis==='both';let dragging=false;
  function stop(){controller.abort();scroll?.removeAttribute('data-scroll-grabbing');if(dragging){suppressRoot=root;suppressUntil=performance.now()+350;}cleanup=null;}
  cleanup=stop;
  window.addEventListener('pointermove',move=>{
   if(move.pointerId!==pointerId)return;
   if(!(move.buttons&1)){stop();return;}
   const dx=move.clientX-sx,dy=move.clientY-sy;
   if(!dragging&&(suppressWithoutOverflow?Math.hypot(dx,dy):Math.hypot(x?dx:0,y?dy:0))<6)return;
   if(!dragging){dragging=true;window.getSelection()?.removeAllRanges();scroll?.setAttribute('data-scroll-grabbing','');}
   move.preventDefault();if(scroll){if(x)scroll.scrollLeft=ox-dx;if(y)scroll.scrollTop=oy-dy;}
  },{passive:false,signal});
  const finish=end=>{if(end.pointerId===pointerId)stop();};
  window.addEventListener('dragstart',drag=>{if(root.contains(drag.target))drag.preventDefault();},{signal});
  window.addEventListener('pointerup',finish,{signal});window.addEventListener('pointercancel',finish,{signal});window.addEventListener('blur',stop,{signal});
 }
 function click(event){
  if(!event.detail||!suppressRoot?.contains(event.target)||performance.now()>suppressUntil)return;
  suppressUntil=0;suppressRoot=null;event.preventDefault();event.stopPropagation();
 }
 return {start,click,cancel};
}