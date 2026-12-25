import {useEffect,useRef,useState} from 'react';
import {useQuery} from '@tanstack/react-query';
import {Camera,MapPin,LockKeyhole,RotateCcw,ExternalLink} from 'lucide-react';
import {api} from '../../services/api';
import {useAuth} from '../../contexts/AuthContext';

const officialUrl='https://app.tangerino.com.br/';
const initial={available:false,hasCredentials:false,blocked:false};
export const frontCameraConstraints={audio:false,video:{facingMode:{ideal:'user'},width:{ideal:640},height:{ideal:480}}};
function stop(stream){stream?.getTracks().forEach(track=>track.stop());}
export default function EmployeeWebPunch(){
 const {user}=useAuth();
 const demoAllowed=user?.role==='DEVELOPER'&&user?.effectiveRole!=='SYSTEM';
 const query=useQuery({queryKey:['web-punch',user?.id,user?.unitId],queryFn:async({signal})=>(await api.get('/solides/me/web-punch',{signal,skipGlobalErrorBanner:true})).data,enabled:Boolean(user?.id),retry:false,staleTime:0,gcTime:0});
 const state=query.data||initial,active=state.available===true;
 const [opened,setOpened]=useState(false),[streaming,setStreaming]=useState(false),[photo,setPhoto]=useState(''),[code,setCode]=useState(''),[pin,setPin]=useState(''),[remember,setRemember]=useState(false),[replace,setReplace]=useState(false),[location,setLocation]=useState(null),[message,setMessage]=useState(''),[working,setWorking]=useState(false),[confirmed,setConfirmed]=useState(false),[blocked,setBlocked]=useState(false);
 const video=useRef(null),stream=useRef(null),generation=useRef(0),submitting=useRef(false),mounted=useRef(true);
 const demo=!active&&demoAllowed;
 const askCredentials=!state.hasCredentials||replace||demo;
 function release(){generation.current++;stop(stream.current);stream.current=null;setStreaming(false);}
 useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;generation.current++;stop(stream.current);stream.current=null;};},[]);
 useEffect(()=>{setOpened(false);setPhoto('');setCode('');setPin('');setRemember(false);setLocation(null);setConfirmed(false);setBlocked(false);setMessage('');release();},[user?.id,active]);
 useEffect(()=>{if(streaming&&video.current&&stream.current){video.current.srcObject=stream.current;video.current.play().catch(()=>setMessage('A câmera não iniciou. Tente novamente ou use o ponto oficial.'));}},[streaming]);
 async function camera(){
  release();setPhoto('');setMessage('');
  if(!navigator.mediaDevices?.getUserMedia){setMessage('Câmera indisponível neste dispositivo. Use o ponto oficial.');return;}
  const current=generation.current;
  try{const Media=await navigator.mediaDevices.getUserMedia(frontCameraConstraints);if(!mounted.current||generation.current!==current){stop(Media);return;}stream.current=Media;setStreaming(true);}
  catch{if(mounted.current&&generation.current===current)setMessage('Permissão da câmera indisponível. Verifique as permissões do dispositivo ou use a Sólides.');}
 }
 function capture(){
  const v=video.current;if(!v?.videoWidth||!v.videoHeight){setMessage('Aguarde a imagem da câmera.');return;}
  const canvas=document.createElement('canvas');const ratio=Math.min(1,480/Math.max(v.videoWidth,v.videoHeight));
  canvas.width=Math.round(v.videoWidth*ratio);canvas.height=Math.round(v.videoHeight*ratio);
  const ctx=canvas.getContext('2d');if(!ctx){setMessage('Não foi possível capturar a foto.');return;}
  ctx.drawImage(v,0,0,canvas.width,canvas.height);
  const data=canvas.toDataURL('image/jpeg',.72);
  if(!data.startsWith('data:image/jpeg;base64,')||data.length>350000){setMessage('Foto inválida ou grande demais. Tente novamente.');return;}
  setPhoto(data);setMessage('');release();
 }
 function locate(){
  if(!navigator.geolocation){setMessage('Localização indisponível neste dispositivo.');return;}
  navigator.geolocation.getCurrentPosition(({coords})=>{if(mounted.current){setLocation({latitude:coords.latitude,longitude:coords.longitude});setMessage('Localização obtida.');}},()=>{if(mounted.current)setMessage('Localização não autorizada. Se exigida pela empresa, use o ponto oficial.');},{enableHighAccuracy:true,maximumAge:0,timeout:8000});
 }
 function close(){release();setOpened(false);setPhoto('');setCode('');setPin('');setRemember(false);setLocation(null);setConfirmed(false);setMessage('');}
 async function forget(){
  try{await api.delete('/solides/me/web-punch/credentials',{skipGlobalErrorBanner:true});setReplace(true);setCode('');setPin('');await query.refetch();setMessage('Credenciais removidas do perfil.');}
  catch{setMessage('Não foi possível remover as credenciais.');}
 }
 async function submit(){
  if(!active||demo||submitting.current||state.blocked||blocked||!photo||!confirmed||(askCredentials&&(!code||!pin)))return;
  submitting.current=true;setWorking(true);setMessage('');
  const payload={requestId:crypto.randomUUID(),confirmed:true,photoContent:photo.slice('data:image/jpeg;base64,'.length),remember:askCredentials?remember:true,...(askCredentials?{employerCode:code,pin}:{}),...(location||{})};
  try{
   const r=await api.post('/solides/me/web-punch',payload,{timeout:30000,skipGlobalErrorBanner:true});
   if(!['APPROVED','PENDING'].includes(r.data?.status))throw Error('unconfirmed');
   setMessage(r.data.status==='APPROVED'?'Marcação confirmada pela Sólides. Consulte o comprovante oficial.':'Marcação recebida pela Sólides; aguardando confirmação.');
   setPhoto('');setConfirmed(false);setReplace(false);await query.refetch();
  }catch(e){
   const status=e.response?.status,reason=e.response?.data?.code;
   if(status===400&&['DP_PUNCH_INVALID','DP_PUNCH_PHOTO','DP_PUNCH_CREDENTIALS','DP_PUNCH_LOCATION'].includes(reason)){setMessage(e.response.data.error);setReplace(true);}
   else{setBlocked(true);setMessage('Não foi possível confirmar a marcação. Confira diretamente na Sólides antes de usar outro registro.');}
   setPhoto('');setConfirmed(false);
  }finally{setPin('');setCode('');setWorking(false);submitting.current=false;}
 }
 return <section className="employee-portal-card voucher-work employee-punch-native" aria-label="Registro de ponto no Vórtice">
  <div className="employee-punch-heading"><h2>Registrar ponto</h2>{!active&&<span className="workspace-pending-inline" data-tone="yellow" aria-label="Integração em validação"/>}</div>
  {!active&&!demo&&<p>Registro nativo em validação. Continue registrando o ponto pelo portal oficial.</p>}
  {demo&&<p>Prévia do registro nativo para o desenvolvedor. Nenhum dado será enviado à Sólides.</p>}
  {(active||demo)&&!opened&&<button className="btn-primary employee-portal-link" type="button" disabled={state.blocked||blocked} onClick={()=>{setOpened(true);setRemember(state.hasCredentials);}}>{demo?'Visualizar registro de ponto':'Bater ponto'}</button>}
  {(state.blocked||blocked)&&<p role="alert">Existe uma marcação em conferência. Antes de tentar outra, confira o histórico oficial.</p>}
  {opened&&(active||demo)&&<div className="employee-punch-form">
   {askCredentials?<div className="employee-punch-fields">
    <label>Código do empregador<input autoComplete="off" value={code} inputMode="text" maxLength={32} placeholder={demo?'Código do empregador (prévia)':'Digite o código'} disabled={demo||working} onChange={e=>setCode(e.target.value)}/></label>
    <label>PIN<input type="password" autoComplete="off" inputMode="numeric" value={pin} maxLength={16} placeholder="Seu PIN" disabled={demo||working} onChange={e=>setPin(e.target.value)}/></label>
    <label className="employee-punch-check"><input type="checkbox" checked={remember} disabled={demo||working} onChange={e=>setRemember(e.target.checked)}/> Guardar as credenciais criptografadas no meu perfil após a confirmação do ponto.</label>
   </div>:<div className="employee-punch-saved"><LockKeyhole size={18}/><span>Credenciais protegidas no seu perfil.</span><button type="button" className="voucher-secondary" onClick={()=>setReplace(true)} disabled={working}>Alterar</button><button type="button" className="voucher-secondary" onClick={forget} disabled={working}>Esquecer</button></div>}
   <div className="employee-punch-camera">
    {photo?<img src={photo} alt="Foto recém-capturada para o ponto"/>:streaming?<video ref={video} autoPlay playsInline muted aria-label="Câmera frontal"/>:<div><Camera size={34} aria-hidden="true"/><p>Posicione seu rosto no centro da câmera frontal.</p><button className="voucher-secondary" type="button" onClick={camera} disabled={working}>Abrir câmera</button></div>}
   </div>
   {streaming&&<button type="button" className="btn-primary" onClick={capture}>Capturar foto</button>}
   {photo&&<button type="button" className="voucher-secondary employee-punch-inline" onClick={camera} disabled={working}><RotateCcw size={14}/> Refazer foto</button>}
   {active&&<button type="button" className="voucher-secondary employee-punch-inline" onClick={locate} disabled={working}><MapPin size={16}/>{location?'Atualizar localização':'Obter localização (se exigida)'}</button>}
   <label className="employee-punch-check"><input type="checkbox" checked={confirmed} disabled={demo||working} onChange={e=>setConfirmed(e.target.checked)}/> Estou registrando minha própria jornada agora. Enviar foto e informações necessárias somente à Sólides.</label>
   <div className="employee-punch-actions"><button type="button" className="voucher-secondary" onClick={close} disabled={working}>Voltar</button><button className="btn-primary" type="button" onClick={submit} disabled={demo||working||!photo||!confirmed||blocked||state.blocked||(askCredentials&&(!code||!pin))}>{working?'Aguardando Sólides…':demo?'Registro indisponível na prévia':'Confirmar ponto'}</button></div>
  </div>}
  {message&&<p role="status">{message}</p>}
  <a href={officialUrl} target="_blank" rel="noopener noreferrer" className="voucher-secondary employee-portal-link"><ExternalLink size={15}/> {active?'Consultar comprovante ou ponto oficial':'Registrar ponto na Sólides'}</a>
 </section>;
}
