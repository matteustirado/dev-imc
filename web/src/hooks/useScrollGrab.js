import {useEffect,useRef} from 'react';
import {canScroll,createScrollGrabController} from './scrollGrabController';
export function useScrollGrab(options={}){
 const state=useRef(null);
 if(!state.current)state.current=createScrollGrabController();
 useEffect(()=>()=>state.current?.cancel(),[]);
 return {'data-scroll-grab':options.axis||'y',onPointerDown(event){if(event.target.closest?.('[data-scroll-grab]')===event.currentTarget)state.current.start(event,event.currentTarget,options);},onClickCapture(event){state.current.click(event);}};
}
// Fallback for modal/section scroll areas without their own drag binding.
export function useWorkspaceScrollGrab(){
 useEffect(()=>{
  const controller=createScrollGrabController();
  const down=event=>{
   if(event.pointerType==='mouse'&&event.button===0)controller.cancel();
   const target=event.target;
   if(!target?.closest||target.closest('[data-scroll-grab],[data-no-drag="true"],.dropdown-content,.glass-date-panel'))return;
   const boundary=target.closest('.operation-window,.workspace-frame,[role="dialog"],.people-dashboard-module');
   if(!boundary)return;
   for(let node=target;node;node=node.parentElement){
    const x=canScroll(node,'x'),y=canScroll(node,'y');
    if(x||y){controller.start(event,node,{axis:x&&y?'both':x?'x':'y',allowButtons:true});return;}
    if(node===boundary)break;
   }
  };
  document.addEventListener('pointerdown',down);document.addEventListener('click',controller.click,true);
  return ()=>{document.removeEventListener('pointerdown',down);document.removeEventListener('click',controller.click,true);controller.cancel();};
 },[]);
}