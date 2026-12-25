import prisma from '../config/db.js';
import {createDeveloperSnapshotLoader} from '../services/developerPanel.service.js';
import {developerTelemetry} from '../services/developerTelemetry.service.js';

const load=createDeveloperSnapshotLoader();
export async function getDeveloperPanel(req,res){
 try{
  const snapshot=await load({prisma,rawIo:req.app.get('io')?.raw,telemetry:developerTelemetry,unitId:req.user.unitId});
  return res.json(snapshot);
 }catch{
  return res.status(503).json({error:'Diagnóstico temporariamente indisponível.'});
 }
}
