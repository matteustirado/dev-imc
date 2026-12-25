import bcrypt from 'bcrypt';
import prisma from '../config/db.js';
import {isHumanDeveloper} from '../services/developerPanel.service.js';
import {validBackup} from '../services/developerCleanupProof.service.js';

export async function requireManualCleanupConfirmation(req,res,next){
 const {password,backupReference,backupConfirmed,previewToken}=req.body||{};
 if(typeof password!=='string'||password.length<1||password.length>256||!validBackup(backupReference)||backupConfirmed!==true||typeof previewToken!=='string'||previewToken.length!==43)
  return res.status(400).json({error:'Confirme a prévia, a senha e a referência de backup verificado.'});
 try{
  const user=await prisma.user.findUnique({where:{id:req.user.id},select:{id:true,unitId:true,role:true,isActive:true,password:true,staffProfile:{select:{position:true}}}});
  if(!user||user.unitId!==req.user.unitId||!isHumanDeveloper({...user,position:user.staffProfile?.position})||!user.password||!(await bcrypt.compare(password,user.password)))
    return res.status(403).json({error:'Reautenticação não aprovada.'});
  return next();
 }catch{return res.status(503).json({error:'Não foi possível confirmar a autorização.'})}
}
