import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../../services/api';
import { TUTORIALS } from './catalog';
import { CARD_TUTORIALS, cardKeyForTarget } from './cardCatalog';

function config(account) {
  return { headers: { 'X-Vortice-Tutorial-Account': account }, skipGlobalErrorBanner: true, timeout: 8000 };
}
export function useModuleTutorials({user,mode,card,ready,autoReady,cardReady}) {
  const account=user?.id || null;
  const profileKey=JSON.stringify([account,user?.role,user?.effectiveRole,user?.position,user?.consumptionStation]);
  const [listing,setListing]=useState(null), [dialog,setDialog]=useState(null), [requested,setRequested]=useState(null);
  const [replaying,setReplaying]=useState(false), [revision,setRevision]=useState(0);
  const requests=useRef(new Map()),shown=useRef(new Set()),manual=useRef(false);
  const known=listing?.profileKey===profileKey?listing:null;
  const visible=dialog?.profileKey===profileKey&&ready?dialog:null;
  const replayLoading=replaying&&ready;
  const available=known?.data?.modes?.filter(key=>Object.hasOwn(TUTORIALS,key)) || [];
  const availableCards=known?.data?.cards?.filter(key=>Object.hasOwn(CARD_TUTORIALS,key)) || [];
  const records=known?.data?.records || [];
  const eligibleMode=autoReady&&available.includes(mode)&&!records.some(r=>r.moduleKey===mode);
  const actualCard=requested || card;
  const target=eligibleMode?mode:cardReady&&availableCards.includes(actualCard)&&!records.some(r=>r.moduleKey===actualCard)?actualCard:null;
  const current=useRef({});
  current.current={account,profileKey,mode,target,ready,cardReady,visible};
  const retry=useCallback(()=>setRevision(n=>n+1),[]);
  useEffect(()=>{
    requests.current.clear();shown.current.clear();manual.current=false;
    setDialog(null);setListing(null);setReplaying(false);setRequested(null);
  },[profileKey]);
  useEffect(()=>{
    if (!ready||!account) return;
    let live=true,timer;
    async function read(attempt=0){
      try{
        const {data}=await api.get('/profile/tutorials',config(account));
        if(!live||current.current.profileKey!==profileKey) return;
        if(!Array.isArray(data?.modes)||!Array.isArray(data?.records)) throw new Error('Invalid tutorial status');
        setListing({account,profileKey,data,error:false});
      }catch{
        if(!live)return;
        if(!attempt)timer=setTimeout(()=>read(1),1500);
        else setListing({account,profileKey,data:null,error:true});
      }
    }
    read();return()=>{live=false;clearTimeout(timer)};
  },[account,profileKey,ready,revision]);

  function remember(accountId,record){
    if(!record||current.current.profileKey!==profileKey||current.current.account!==accountId)return;
    setListing(previous=>previous?.profileKey===profileKey&&previous.account===accountId&&previous.data?
      {...previous,data:{...previous.data,records:[...previous.data.records.filter(r=>r.moduleKey!==record.moduleKey),record]}}:previous);
  }
  // Intercept only explicit tutorial triggers (PDV and live DJ controls), never generic action buttons.
  useEffect(()=>{
    if(!ready||!known?.data)return;
    const onClick=event=>{
      const element=event.target instanceof Element?event.target.closest('[data-tutorial-trigger]'):null;
      const key=cardKeyForTarget(element?.dataset.tutorialTrigger);
      if(!key||!availableCards.includes(key)||records.some(r=>r.moduleKey===key)||shown.current.has(profileKey+':'+key)||visible)return;
      event.preventDefault();event.stopImmediatePropagation();
      setRequested(key);
    };
    document.addEventListener('click',onClick,true);
    return()=>document.removeEventListener('click',onClick,true);
  },[ready,known?.data,profileKey,visible]);
  useEffect(()=>{
    if(!ready||!account||!target||visible||replayLoading||manual.current||!known?.data)return;
    const key=profileKey+':'+target;
    if(shown.current.has(key))return;
    let live=true,timer,retryTimer;
    function run(attempt=0){
      if(!live||current.current.profileKey!==profileKey||current.current.target!==target||manual.current)return;
      if(!requests.current.has(key))requests.current.set(key,api.post('/profile/tutorials/'+target+'/start',{},config(account)).then(r=>r.data));
      const request=requests.current.get(key);
      request.then(result=>{
        if(!live||current.current.profileKey!==profileKey||current.current.target!==target||manual.current)return;
        shown.current.add(key);
        remember(account,result.record);
        if(result?.claimed===true)setDialog({account,profileKey,mode:target,claimed:true,manual:false});
        else setRequested(null);
      }).catch(()=>{
        if(requests.current.get(key)===request)requests.current.delete(key);
        if(live&&!attempt)retryTimer=setTimeout(()=>run(1),1800);
        else if(live)setRequested(null);
      });
    }
    timer=setTimeout(run,350);
    return()=>{live=false;clearTimeout(timer);clearTimeout(retryTimer)};
  },[account,profileKey,target,ready,known?.data,Boolean(visible),replayLoading]);

  async function replay(key,beforeOpen,previewRole){
    if(!ready||!account||manual.current||visible)return false;
    // Read-only review: no start/finish calls, no employee progress mutation.
    if(availableCards.includes(key)||(previewRole&&user?.role==='DEVELOPER'&&available.includes(key))){
      setDialog({account,profileKey,mode:key,claimed:false,manual:true,preview:true,previewRole});return true;
    }
    if(!available.includes(key))return false;
    manual.current=true;setReplaying(true);
    try{
      const {data}=await api.post('/profile/tutorials/'+key+'/replay',{},config(account));
      if(current.current.profileKey!==profileKey||!current.current.ready||data?.replay!==true)return false;
      shown.current.add(profileKey+':'+key);remember(account,data.record);
      beforeOpen?.(key);
      setDialog({account,profileKey,mode:key,claimed:data.record?.finishedAt==null,manual:true});return true;
    }catch{return false}
    finally{if(current.current.profileKey===profileKey){manual.current=false;setReplaying(false)}}
  }
  function finish(disposition){
    const entry=visible;setDialog(null);setRequested(null);
    if(!entry?.claimed||current.current.profileKey!==entry.profileKey)return;
    const save=async(retryOnce=true)=>{
      if(current.current.profileKey!==entry.profileKey)return;
      try{
        const {data}=await api.post('/profile/tutorials/'+entry.mode+'/finish',{disposition},config(entry.account));remember(entry.account,data.record);
      }catch{if(retryOnce&&current.current.profileKey===entry.profileKey)setTimeout(()=>save(false),1500);}
    };
    save();
  }
  return {available,availableCards,records,loading:!known&&ready,error:known?.error,retry,replay,replayLoading,dialog:visible,finish,isDev:user?.role==='DEVELOPER'};
}
