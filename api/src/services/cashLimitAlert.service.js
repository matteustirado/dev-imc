import prisma from '../config/db.js';
import { formatNotificationRecord } from './notification.service.js';
import { reconcileCashLimitTx } from './cashLimitAlertTx.service.js';

// A notification failure must not turn a committed sale into an apparent failed checkout.
export async function syncCashLimitAlert({io,unitId,shiftId}) {
  try {
    if (!unitId || !shiftId) return;
    const notice = await prisma.$transaction(tx=>reconcileCashLimitTx(tx,{unitId,shiftId}),{isolationLevel:'ReadCommitted'});
    if (notice && io?.toUser) for(const recipient of notice.recipients) {
      io.toUser(recipient.userId,'notification_new',{notification:formatNotificationRecord({...recipient,notification:notice})});
    }
  } catch(error) { console.error('Falha ao verificar limite de caixa:',error); }
}

export async function syncUnitCashLimitAlerts({io,unitId}) {
  try {
    const shifts = await prisma.shift.findMany({where:{unitId,status:'OPEN'},select:{id:true}});
    for (const shift of shifts) await syncCashLimitAlert({io,unitId,shiftId:shift.id});
  } catch(error) { console.error('Falha ao verificar limites de caixa da unidade:',error); }
}
