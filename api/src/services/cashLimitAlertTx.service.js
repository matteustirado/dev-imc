import { isQaShift } from './qaShift.service.js';
import { isSystemTerminalPosition } from '../utils/rbac.js';
import { resolveCashDrawerBalance, cashLimitState } from './financeSettings.service.js';

const brl = value => Number(value).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});

// Each open shift is serialized with checkout and cash-movement transactions.
export async function reconcileCashLimitTx(tx, {unitId, shiftId}) {
  const rows = await tx.$queryRaw`SELECT \`id\` FROM \`Shift\` WHERE \`id\` = ${shiftId} AND \`unitId\` = ${unitId} AND \`status\` = 'OPEN' LIMIT 1 FOR UPDATE`;
  if (!rows.length) return null;
  const settings = await tx.unitSettings.findUnique({where:{unitId},select:{cashDrawerLimitActive:true,cashDrawerLimitValue:true}});
  const enabled = settings?.cashDrawerLimitActive === true && Number(settings.cashDrawerLimitValue) > 0;
  if (!enabled) {
    await tx.shift.updateMany({where:{id:shiftId,unitId,cashLimitAlertActive:true},data:{cashLimitAlertActive:false}});
    return null;
  }
  const shift = await tx.shift.findFirst({
    where:{id:shiftId,unitId,status:'OPEN'},
    select:{id:true,openedById:true,initialBalance:true,cashLimitAlertActive:true,
      checkoutRecords:{select:{change:true,checkoutPaymentRecords:{where:{method:'CASH'},select:{method:true,amount:true}},checkoutAccountRecords:{select:{checkIn:{select:{isTest:true}}}}}},
      cashMovementRecords:{select:{kind:true,amount:true}}}
  });
  if (!shift) return null;
  const qaShift = await isQaShift(tx,unitId,shiftId);
  const balance = resolveCashDrawerBalance(shift,{qaShift});
  const state = cashLimitState(settings,balance,shift.cashLimitAlertActive);
  if (!state.notify) {
    if (state.active !== shift.cashLimitAlertActive) await tx.shift.update({where:{id:shiftId},data:{cashLimitAlertActive:state.active}});
    return null;
  }
  const recipients = await tx.user.findMany({
    where:{unitId,isActive:true,OR:[{id:shift.openedById},{role:{in:['SUPERVISOR','ADMIN','DEVELOPER']}}]},
    select:{id:true,role:true,staffProfile:{select:{position:true}}}
  });
  const recipientIds = recipients.filter(user=>!isSystemTerminalPosition(user.role,user.staffProfile?.position)).map(user=>user.id);
  if (!recipientIds.length) return null;
  const notice = await tx.notification.create({
    data:{unitId,category:'CASH_MOVEMENT',severity:'ACTION_REQUIRED',title:'Limite de caixa atingido',
      body:'O caixa atingiu '+brl(balance)+' em dinheiro (limite '+brl(settings.cashDrawerLimitValue)+'). Faça uma sangria conforme as regras de autorização.',
      metadata:{kind:'CASH_DRAWER_LIMIT',shiftId,balance,limit:Number(settings.cashDrawerLimitValue)},
      requiresConfirmation:false,recipients:{create:recipientIds.map(userId=>({userId}))}},
    include:{createdBy:{select:{name:true}},confirmedBy:{select:{name:true}},recipients:true}
  });
  await tx.shift.update({where:{id:shiftId},data:{cashLimitAlertActive:true}});
  return notice;
}
