import bcrypt from 'bcrypt';
import prisma from '../config/db.js';
import {createDeveloperRepair} from '../services/developerRepair.service.js';
import {isHumanDeveloper} from '../services/developerPanel.service.js';
const repairs=createDeveloperRepair({db:prisma});
export async function previewOrphanRepair(req,res){
 try{return res.json(await repairs.preview({unitId:req.user.unitId,userId:req.user.id}))}catch{return res.status(503).json({error:'Não foi possível gerar a prévia.'})}
}
export async function confirmOrphanRepair(req,res){
 try{
 const {previewId,password,reason,backupReference,confirmed}=req.body||{};
 if(typeof password!=='string'||password.length<1||password.length>256||typeof previewId!=='string'||previewId.length!==43)return res.status(400).json({error:'Credenciais ou prévia inválidas.'});
 const user=await prisma.user.findUnique({where:{id:req.user.id},select:{id:true,unitId:true,role:true,isActive:true,password:true,staffProfile:{select:{position:true}}}});
 if(!user||user.unitId!==req.user.unitId||!isHumanDeveloper({...user,position:user.staffProfile?.position})||!user.password||!(await bcrypt.compare(password,user.password)))return res.status(403).json({error:'Reautenticação não aprovada.'});
 const result=await repairs.repair({unitId:user.unitId,userId:user.id,previewId,reason,backupReference,confirmed});const io=req.app.get('io');
 try{io?.toUnit(user.unitId,'lockers_updated',{source:'dev_fix_confirmed'})}catch{/* transaction already committed */}
 return res.json({success:true,...result,summary:'Recursos órfãos liberados após nova verificação: '+result.releasedLockers+' armários, '+result.releasedWristbands+' pulseiras.'});
 }catch(error){if(['PREVIEW_INVALID','CONFIRM_REQUIRED','STALE_PREVIEW'].includes(error?.code))return res.status(409).json({error:error.message});return res.status(503).json({error:'Correção não confirmada. Atualize o diagnóstico antes de tentar novamente.'})}
}
