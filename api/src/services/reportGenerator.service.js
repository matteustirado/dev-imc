import {presenceIntervals} from './hourlyAudience.service.js';
import { cashAuditWhere } from './cashAuditPeriod.service.js';
import { summarizeCardFees } from './financeSettings.service.js';
import { runExtendedReport, cashResult } from './managementReports.service.js';
import { resolveReportRange, dayKey, localHour } from './reportRange.service.js';
function boundReportClient(db) {
  return new Proxy({}, {
    get(_, model) {
      const delegate=db[model];
      if(!delegate)return undefined;
      return new Proxy(delegate,{
        get(obj,key) {
          const method=obj[key];
          if(key==='findMany')return async args=>{
            const rows=await method.call(obj,{...args,take:12001});
            if(rows.length>12000)throw Object.assign(new Error('REPORT_RANGE_TOO_LARGE'),{status:422});
            return rows;
          };
          return typeof method==='function'?method.bind(obj):method;
        }
      });
    }
  });
}
function isTestOnlyCheckout(checkout) {
  const accounts = checkout?.checkoutAccountRecords || [];
  return accounts.length > 0 && accounts.every((acc) => Boolean(acc.checkIn?.isTest));
}

function formatMoney(val) {
  return (Number(val) || 0).toLocaleString('pt-BR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });
}

function formatQty(val) {
  const num = Number(val) || 0;
  return Number.isInteger(num)
    ? String(num)
    : num.toLocaleString('pt-BR', { maximumFractionDigits: 3 });
}

function formatDateBr(dateVal,timeZone) {
  if (!dateVal) return '-';
  const d = new Date(dateVal);
  if (Number.isNaN(d.getTime())) return '-';
  return d.toLocaleDateString('pt-BR',{timeZone});
}

function formatDateOnlyUtcBr(dateVal) {
  if (!dateVal) return '-';
  const d = new Date(dateVal);
  if (Number.isNaN(d.getTime())) return '-';
  const dd = String(d.getUTCDate()).padStart(2, '0');
  const mm = String(d.getUTCMonth() + 1).padStart(2, '0');
  const yyyy = d.getUTCFullYear();
  return `${dd}/${mm}/${yyyy}`;
}

function formatDateTimeBr(dateVal,timeZone) {
  if (!dateVal) return '-';
  const d = new Date(dateVal);
  if (Number.isNaN(d.getTime())) return '-';
  return d.toLocaleString('pt-BR', {
    timeZone, day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });
}

function formatDurationMinutes(totalMinutes) {
  if (totalMinutes === null || totalMinutes === undefined || totalMinutes < 0) return '-';
  const rounded = Math.round(totalMinutes); const hours = Math.floor(rounded / 60);
  const mins = rounded % 60;
  if (hours === 0) return `${mins} min`;
  return `${hours}h ${String(mins).padStart(2, '0')}m`;
}


export function createReportGenerator({db,journey,cmv,clock=()=>new Date()}) {
  const prisma=boundReportClient(db);
  return async (req,res) => {
  try {
    const unitId = req.user.unitId;
    const { reportId, period = '7d', start, end, journeyPage=1, journeySnapshot } = req.body || {};

    if(reportId==="rh_journey"&&(!Number.isInteger(journeyPage)||journeyPage<1||journeyPage>100||(journeyPage>1&&(typeof journeySnapshot!=="string"||!/^[a-f0-9]{64}$/.test(journeySnapshot)))))return res.status(400).json({error:"Página de jornada inválida."});
    if (!unitId) return res.status(403).json({error:"Unidade não autorizada."});
    if (typeof reportId !== "string" || !reportId) {
      return res.status(400).json({ error: 'Selecione um relatório para extração.' });
    }


    const [settings, unit] = await Promise.all([
      prisma.unitSettings.findUnique({ where: { unitId }, select:{companyName:true,cnpj:true,address:true,contactPhone:true} }),
      prisma.unit.findUnique({ where: { id: unitId }, select: { name: true, timezone: true } })
    ]);

    if(!unit)return res.status(403).json({error:"Unidade não autorizada."});
    let range; try { range = resolveReportRange({ reportId, period, start, end, timeZone: unit?.timezone, now:clock() }); } catch { return res.status(400).json({ error: "Período inválido. Selecione datas válidas, por até 366 dias." }); }
    const company = {
      name: settings?.companyName || unit?.name || 'Vórtice Club',
      cnpj: settings?.cnpj || '',
      address: settings?.address || '',
      phone: settings?.contactPhone || ''
    };

    let result;

    switch (reportId) {
      case 'fin_dre': {
        const [checkouts, movements] = await Promise.all([
          prisma.checkout.findMany({
            where: {
              shift: { unitId },
              createdAt: { gte: range.start, lte: range.end }
            },
            include: {
              checkoutPaymentRecords: {select:{method:true,amount:true,cardFeeAmount:true}},
              checkoutAccountRecords: {
                include: {
                  checkIn: { select: { isTest: true, player:{select:{isTest:true}} } }
                }
              }
            },
            orderBy: { createdAt: 'asc' }
          }),
          prisma.cashMovement.findMany({
            where: {
              shift: { unitId },
              kind: { in: ['WITHDRAWAL', 'FISCAL_EXPENSE'] },
              occurredAt: { gte: range.start, lte: range.end }
            }
          })
        ]);

        const dayMap = new Map();
        const ensureDay = (key) => {
          if (!dayMap.has(key)) {
            dayMap.set(key, { revenue: 0, pix: 0, cards: 0, cash: 0, expenses: 0, withdrawals: 0, knownFeeCents:0, unknownCardGrossCents:0, unknownFeeCount:0 });
          }
          return dayMap.get(key);
        };

        for (const ck of checkouts) {
          if (isTestOnlyCheckout(ck) || !ck.checkoutAccountRecords.length || ck.checkoutAccountRecords.some(a=>a.checkIn?.isTest||a.checkIn?.player?.isTest)) continue;
          const entry = ensureDay(dayKey(ck.createdAt,range.timeZone));
          entry.revenue += parseFloat(ck.total || 0);
          const fees = summarizeCardFees(ck.checkoutPaymentRecords);
          entry.knownFeeCents += fees.knownFeeCents;
          entry.unknownCardGrossCents += fees.unknownCardGrossCents;
          entry.unknownFeeCount += fees.unknownCount;
          let cashGross = 0;
          for (const pm of ck.checkoutPaymentRecords) {
            const amt = parseFloat(pm.amount || 0);
            if (pm.method === 'PIX') entry.pix += amt;
            else if (pm.method === 'CREDIT_CARD' || pm.method === 'DEBIT_CARD') entry.cards += amt;
            else if (pm.method === 'CASH') cashGross += amt;
          }
          entry.cash += Math.max(0, cashGross - parseFloat(ck.change || 0));
        }

        for (const mov of movements) {
          const entry = ensureDay(dayKey(mov.occurredAt,range.timeZone));
          if(mov.kind === 'WITHDRAWAL') entry.withdrawals += parseFloat(mov.amount || 0); else entry.expenses += parseFloat(mov.amount || 0);
        }

        const sortedKeys = Array.from(dayMap.keys()).sort();
        let sumRev = 0;
        let sumPix = 0;
        let sumCards = 0;
        let sumExp = 0; let sumWithdrawals = 0;
        let sumKnownFeeCents = 0;
        let sumUnknownCardGrossCents = 0;
        let sumUnknownFeeCount = 0;

        const rows = sortedKeys.map((key) => {
          const d = dayMap.get(key);
          const net = cashResult(d.revenue, d.knownFeeCents / 100, d.expenses, d.withdrawals).contributionBeforeCmv;
          sumRev += d.revenue;
          sumPix += d.pix;
          sumCards += d.cards;
          sumExp += d.expenses; sumWithdrawals += d.withdrawals;
          sumKnownFeeCents += d.knownFeeCents;
          sumUnknownCardGrossCents += d.unknownCardGrossCents;
          sumUnknownFeeCount += d.unknownFeeCount;
          const [y, m, day] = key.split('-');
          return {
            date: `${day}/${m}/${y}`,
            revenue: formatMoney(d.revenue),
            pix: formatMoney(d.pix),
            cards: formatMoney(d.cards),
            cardFees: formatMoney(d.knownFeeCents / 100),
            cardsNoRate: formatMoney(d.unknownCardGrossCents / 100),
            cash: formatMoney(d.cash),
            expenses: formatMoney(d.expenses), withdrawals: formatMoney(d.withdrawals),
            net: formatMoney(net)
          };
        });

        result = {
          source:"Checkout, pagamentos e movimentos de caixa", notes:["Sangria é transferência, não despesa. Resultado antes do CMV e de despesas não registradas; não é lucro. Taxas ausentes não são estimadas retroativamente."],
          summary: [
            { label: 'Faturamento liquidado', value: `R$ ${formatMoney(sumRev)}` },
            { label: 'PIX + Cartões', value: `R$ ${formatMoney(sumPix + sumCards)}` },
            { label: 'Despesas registradas', value: `R$ ${formatMoney(sumExp)}` },
            { label: 'Sangrias (transferência)', value: "R$ " + formatMoney(sumWithdrawals) }, { label: 'Taxas conhecidas (estimadas)', value: `R$ ${formatMoney(sumKnownFeeCents / 100)}` },
            { label: 'Cartões sem taxa registrada', value: `R$ ${formatMoney(sumUnknownCardGrossCents / 100)} (${sumUnknownFeeCount})` },
            { label: 'Receita após despesas e taxas conhecidas (antes do CMV)', value: `R$ ${formatMoney(sumRev - sumExp - sumKnownFeeCents / 100)}` }
          ],
          columns: [
            { key: 'date', label: 'Data Base', width: 'w-28' },
            { key: 'revenue', label: 'Receita Bruta (R$)', width: 'flex-1', align: 'right' },
            { key: 'pix', label: 'PIX (R$)', width: 'flex-1', align: 'right' },
            { key: 'cards', label: 'Cartões (R$)', width: 'flex-1', align: 'right' },
            { key: 'cardFees', label: 'Taxas estimadas (R$)', width: 'flex-1', align: 'right' },
            { key: 'cardsNoRate', label: 'Cartões sem taxa (R$)', width: 'flex-1', align: 'right' },
            { key: 'cash', label: 'Dinheiro Líq. (R$)', width: 'flex-1', align: 'right' },
            { key: 'expenses', label: 'Despesas (R$)', width: 'flex-1', align: 'right' },
            { key: 'withdrawals', label: 'Sangrias (R$)', width: 'flex-1', align: 'right' }, { key: 'net', label: 'Receita após despesas e taxas (R$)', width: 'flex-1', align: 'right' }
          ],
          rows
        };
        break;
      }

      case 'fin_auditoria': {
        const shifts = await prisma.shift.findMany({
          where: cashAuditWhere(unitId, range.start, range.end),
          include: {
            openedBy: { select: { name: true } },
            closedBy: { select: { name: true } },
            shiftReconciliationRecords: true
          },
          orderBy: [{ closedAt: 'desc' }, { openedAt: 'desc' }]
        });

        let totalExpected = 0;
        let totalCounted = 0;

        const rows = shifts.map((s) => {
          const hasReconciliation=s.shiftReconciliationRecords.length>0; const expected = s.shiftReconciliationRecords.reduce((acc, r) => acc + parseFloat(r.expected || 0), 0);
          const counted = s.shiftReconciliationRecords.reduce((acc, r) => acc + parseFloat(r.counted || 0), 0);
          const diff = counted - expected;
          totalExpected += expected;
          totalCounted += counted;

          return {
            shiftCode: `#${s.id.slice(0, 8).toUpperCase()}`,
            openedAt: formatDateTimeBr(s.openedAt,range.timeZone),
            closedAt: formatDateTimeBr(s.closedAt,range.timeZone),
            operator: s.closedBy?.name || s.openedBy?.name || '-',
            status: s.status === 'CLOSED' ? 'Fechado' : 'Aberto',
            expected: hasReconciliation ? formatMoney(expected) : "Não conciliado",
            counted: hasReconciliation ? formatMoney(counted) : "Não conciliado",
            diff: hasReconciliation ? (diff>0?'+':' ')+formatMoney(diff) : 'Não conciliado'
          };
        });

        const netDiff = totalCounted - totalExpected;
        result = {
          summary: [
            { label: 'Turnos no Período', value: String(shifts.length) },{ label:'Turnos com conciliação',value:String(shifts.filter(s=>s.shiftReconciliationRecords.length).length) },
            { label: 'Total Esperado', value: `R$ ${formatMoney(totalExpected)}` },
            { label: 'Total Declarado', value: `R$ ${formatMoney(totalCounted)}` },
            { label: 'Divergência Acumulada', value: `${netDiff > 0 ? '+' : ''}R$ ${formatMoney(netDiff)}` }
          ],
          columns: [
            { key: 'shiftCode', label: 'Turno', width: 'w-28' },
            { key: 'openedAt', label: 'Abertura', width: 'w-36' },
            { key: 'closedAt', label: 'Fechamento', width: 'w-36' },
            { key: 'operator', label: 'Responsável', width: 'flex-1' },
            { key: 'status', label: 'Status', width: 'w-24' },
            { key: 'expected', label: 'Esperado (R$)', width: 'w-32', align: 'right' },
            { key: 'counted', label: 'Declarado (R$)', width: 'w-32', align: 'right' },
            { key: 'diff', label: 'Diferença (R$)', width: 'w-32', align: 'right' }
          ],
          rows
        };
        break;
      }

      case 'fin_sangrias': {
        const movements = await prisma.cashMovement.findMany({
          where: {
            shift: { unitId },
            kind: { in: ['WITHDRAWAL', 'FISCAL_EXPENSE'] },
            occurredAt: { gte: range.start, lte: range.end }
          },
          include: {
            actor: { select: { name: true } },
            shift: { select: { id: true } }
          },
          orderBy: { occurredAt: 'desc' }
        });

        let totalSangrias = 0;
        let totalNfs = 0;

        const rows = movements.map((m) => {
          const amt = parseFloat(m.amount || 0);
          if (m.kind === 'WITHDRAWAL') totalSangrias += amt;
          else totalNfs += amt;

          return {
            dateTime: formatDateTimeBr(m.occurredAt,range.timeZone),
            shiftCode: `#${m.shift.id.slice(0, 8).toUpperCase()}`,
            kind: m.kind === 'WITHDRAWAL' ? 'Sangria' : 'NF Avulsa',
            reason: m.reason || (m.fiscalNumber ? `NF ${m.fiscalNumber}` : '-'),
            actor: m.actor?.name || '-',
            amount: formatMoney(amt)
          };
        });

        result = {
          summary: [
            { label: 'Total de Retiradas', value: `R$ ${formatMoney(totalSangrias + totalNfs)}` },
            { label: 'Sangrias', value: `R$ ${formatMoney(totalSangrias)}` },
            { label: 'NFs Avulsas', value: `R$ ${formatMoney(totalNfs)}` },
            { label: 'Lançamentos', value: String(movements.length) }
          ],
          columns: [
            { key: 'dateTime', label: 'Data / Hora', width: 'w-36' },
            { key: 'shiftCode', label: 'Turno', width: 'w-28' },
            { key: 'kind', label: 'Tipo', width: 'w-28' },
            { key: 'reason', label: 'Motivo / Descrição', width: 'flex-2' },
            { key: 'actor', label: 'Operador', width: 'flex-1' },
            { key: 'amount', label: 'Valor (R$)', width: 'w-32', align: 'right' }
          ],
          rows
        };
        break;
      }

      case 'fin_cupons': {
        const [redemptions, promoOrderItems] = await Promise.all([
          prisma.couponRedemption.findMany({
            where: {
              checkIn: { isTest: false, player:{isTest:false}, shift: { unitId } },
              createdAt: { gte: range.start, lte: range.end }
            },
            include: {
              coupon: { select: { id: true, code: true, name: true, benefitType: true } }
            }
          }),
          prisma.orderItem.findMany({
            where: {
              voidedAt: null,
              unitPrice: 0,
              note: { not: null },
              order: {
                status: { not: 'CANCELLED' },
                shift: { unitId },
                checkIn: { isTest: false },
                createdAt: { gte: range.start, lte: range.end }
              }
            },
            include: {
              product: { select: { name: true, price: true } }
            }
          })
        ]);

        const grouped = new Map();
        const addBucket = (key, label, name, type, usesDelta, amountDelta) => {
          if (!grouped.has(key)) {
            grouped.set(key, { code: label, name, type, uses: 0, totalImpact: 0 });
          }
          const b = grouped.get(key);
          b.uses += usesDelta;
          b.totalImpact += amountDelta;
        };

        for (const r of redemptions) {
          const code = r.coupon?.code || 'AUTO';
          addBucket(
            `coupon-${r.couponId}`,
            code,
            r.coupon?.name || code,
            r.coupon?.benefitType || 'voucher',
            1,
            parseFloat(r.discount || 0)
          );
        }

        for (const oi of promoOrderItems) {
          const note = String(oi.note || '');
          if (!note.startsWith('Promoção automática:') && !note.startsWith('Cortesia Voucher')) continue;
          const regularVal = parseFloat(oi.product?.price || 0) * oi.quantity;
          addBucket(
            `promo-${note}`,
            note.startsWith('Promoção automática:') ? 'AUTOMÁTICO' : 'CORTESIA',
            note,
            'Item Bonificado',
            oi.quantity,
            regularVal
          );
        }

        const list = Array.from(grouped.values()).sort((a, b) => b.totalImpact - a.totalImpact);
        const totalInvested = list.reduce((acc, i) => acc + i.totalImpact, 0);
        const totalUses = list.reduce((acc, i) => acc + i.uses, 0);

        result = {
          summary: [
            { label: 'Total Investido', value: `R$ ${formatMoney(totalInvested)}` },
            { label: 'Total de Aplicações', value: String(totalUses) },
            { label: 'Campanhas Ativas no Período', value: String(list.length) }
          ],
          columns: [
            { key: 'code', label: 'Código / Origem', width: 'w-32' },
            { key: 'name', label: 'Campanha / Regra', width: 'flex-2' },
            { key: 'type', label: 'Mecânica', width: 'w-36' },
            { key: 'uses', label: 'Usos / Qtd', width: 'w-24', align: 'right' },
            { key: 'totalImpact', label: 'Impacto (R$)', width: 'w-36', align: 'right' }
          ],
          rows: list.map((item) => ({
            code: item.code,
            name: item.name,
            type: item.type,
            uses: String(item.uses),
            totalImpact: formatMoney(item.totalImpact)
          }))
        };
        break;
      }

      case 'est_position': {
        const items = await prisma.inventoryItem.findMany({
          where: { unitId, isActive: true, isDraft: false },
          orderBy: [{ category: 'asc' }, { name: 'asc' }]
        });

        let totalValuation = 0;
        let lowStockCount = 0;

        const rows = items.map((item) => {
          const qty = parseFloat(item.currentStock || 0);
          const avgCost = parseFloat(item.averageCost || 0);
          const minQty = parseFloat(item.minStock || 0);
          const totalVal = Math.max(0, qty * avgCost);
          totalValuation += totalVal;
          if (qty <= minQty) lowStockCount += 1;

          return {
            product: item.name,
            category: item.category || 'Geral',
            qty: `${formatQty(qty)} ${item.baseUnit}`,
            cost: formatMoney(avgCost),
            totalValue: formatMoney(totalVal)
          };
        });

        result = {
          summary: [
            { label: 'Valuation Total', value: `R$ ${formatMoney(totalValuation)}` },
            { label: 'Itens Ativos', value: String(items.length) },
            { label: 'Abaixo do Mínimo', value: String(lowStockCount) }
          ],
          columns: [
            { key: 'product', label: 'Insumo / Produto', width: 'flex-2' },
            { key: 'category', label: 'Categoria', width: 'flex-1' },
            { key: 'qty', label: 'Qtd. Física', width: 'w-32', align: 'right' },
            { key: 'cost', label: 'Custo Médio (R$)', width: 'w-36', align: 'right' },
            { key: 'totalValue', label: 'Imobilizado (R$)', width: 'w-36', align: 'right' }
          ],
          rows
        };
        break;
      }

      case 'est_count': {
        const items = await prisma.inventoryItem.findMany({
          where: { unitId, isActive: true, isDraft: false },
          orderBy: [{ category: 'asc' }, { name: 'asc' }]
        });

        result = {
          isBlindCount: true,
          summary: [
            { label: 'Itens para Contagem', value: String(items.length) },
            { label: 'Categorias', value: String(new Set(items.map((i) => i.category || 'Geral')).size) }
          ],
          columns: [
            { key: 'category', label: 'Setor / Categoria', width: 'flex-1' },
            { key: 'product', label: 'Item de Estoque', width: 'flex-2' },
            { key: 'barcode', label: 'Cód. Barras', width: 'w-32' },
            { key: 'unit', label: 'Unidade', width: 'w-24' },
            { key: 'pack', label: 'Embalagem', width: 'w-32' },
            { key: 'counted', label: 'Contagem Física', width: 'w-32', align: 'right' }
          ],
          rows: items.map((item) => ({
            category: item.category || 'Geral',
            product: item.name,
            barcode: item.barcode || '-',
            unit: item.baseUnit,
            pack: item.packName ? `${item.packName} (${formatQty(item.unitsPerPack)})` : '-',
            counted: '__________'
          }))
        };
        break;
      }

      case 'est_losses': {
        const movements = await prisma.stockMovement.findMany({
          where: {
            inventoryItem: { unitId },
            kind: { in: ['LOSS', 'ADJUSTMENT', 'REVERSAL'] },
            occurredAt: { gte: range.start, lte: range.end }
          },
          include: {
            inventoryItem: { select: { name: true, baseUnit: true } },
            actor: { select: { name: true } },
            orderItem: {
              select: {
                order: {
                  select: { checkIn: { select: { isTest: true, player:{select:{isTest:true}} } } }
                }
              }
            }
          },
          orderBy: { occurredAt: 'desc' }
        });

        const validMovements = movements.filter((m) => !m.orderItem?.order?.checkIn?.isTest);

        const kindLabels = {
          LOSS: 'Perda / Quebra',
          ADJUSTMENT: 'Ajuste Manual',
          REVERSAL: 'Estorno'
        };

        let totalLossCost = 0; let unknownLosses=0;

        const rows = validMovements.map((m) => {
          const qty = parseFloat(m.quantity || 0);
          const unitCost = m.unitCost == null ? null : parseFloat(m.unitCost);
          const impact = unitCost == null ? null : Math.abs(qty) * unitCost;
          if(m.kind==='LOSS'){if(impact==null)unknownLosses++;else totalLossCost+=impact;}

          return {
            dateTime: formatDateTimeBr(m.occurredAt,range.timeZone),
            item: m.inventoryItem?.name || '-',
            kind: kindLabels[m.kind] || m.kind,
            qty: `${formatQty(qty)} ${m.inventoryItem?.baseUnit || ''}`,
            reason: m.reason || m.notes || '-',
            actor: m.actor?.name || '-',
            impact: impact == null ? "Não informado" : formatMoney(impact)
          };
        });

        result = {
          summary: [
            { label: 'Ocorrências', value: String(validMovements.length) },
            { label: 'Perdas sem custo histórico', value:String(unknownLosses) }, { label: 'Custo conhecido de perdas', value: `R$ ${formatMoney(totalLossCost)}` }
          ],
          columns: [
            { key: 'dateTime', label: 'Data / Hora', width: 'w-36' },
            { key: 'item', label: 'Insumo', width: 'flex-2' },
            { key: 'kind', label: 'Tipo', width: 'w-32' },
            { key: 'qty', label: 'Quantidade', width: 'w-28', align: 'right' },
            { key: 'reason', label: 'Motivo', width: 'flex-1' },
            { key: 'actor', label: 'Responsável', width: 'w-32' },
            { key: 'impact', label: 'Custo (R$)', width: 'w-28', align: 'right' }
          ],
          rows
        };
        break;
      }

      case 'est_invoices': {
        const receipts = await prisma.stockReceipt.findMany({
          where: {
            unitId,
            receivedAt: { gte: range.start, lte: range.end }
          },
          include: {
            supplier: { select: { name: true } },
            purchaseOrder: { select: { id: true, status: true } },
            stockReceiptItemRecords: true
          },
          orderBy: { receivedAt: 'desc' }
        });

        let totalInjected = 0;

        const rows = receipts.map((rec) => {
          const receiptTotal = rec.stockReceiptItemRecords.reduce(
            (sum, i) => sum + parseFloat(i.quantity || 0) * parseFloat(i.unitCost || 0),
            0
          );
          if (rec.status !== 'REVERSED') {
            totalInjected += receiptTotal;
          }

          return {
            receivedAt: formatDateBr(rec.receivedAt,range.timeZone),
            fiscalNumber: rec.status === 'REVERSED' ? `${rec.fiscalNumber} (Estornada)` : rec.fiscalNumber,
            supplier: rec.supplier?.name || '-',
            purchaseOrder: rec.purchaseOrder ? `#${rec.purchaseOrder.id.slice(0, 6).toUpperCase()}` : 'Avulsa',
            itemsCount: String(rec.stockReceiptItemRecords.length),
            totalValue: formatMoney(receiptTotal)
          };
        });

        result = {
          summary: [
            { label: 'Notas Recebidas', value: String(receipts.length) },
            { label: 'Total Injetado (Líq.)', value: `R$ ${formatMoney(totalInjected)}` }
          ],
          columns: [
            { key: 'receivedAt', label: 'Recebimento', width: 'w-28' },
            { key: 'fiscalNumber', label: 'Nº Nota Fiscal', width: 'w-36' },
            { key: 'supplier', label: 'Fornecedor', width: 'flex-2' },
            { key: 'purchaseOrder', label: 'Pedido', width: 'w-28' },
            { key: 'itemsCount', label: 'Itens', width: 'w-20', align: 'right' },
            { key: 'totalValue', label: 'Total NF (R$)', width: 'w-36', align: 'right' }
          ],
          rows
        };
        break;
      }

      case 'est_rotation': {
        const [items, consumptionMovs] = await Promise.all([
          prisma.inventoryItem.findMany({
            where: { unitId, isActive: true, isDraft:false }
          }),
          prisma.stockMovement.findMany({
            where: {
              inventoryItem: { unitId },
              kind: 'CONSUMPTION',
              occurredAt: { gte: range.start, lte: range.end }
            },
            select: {
              inventoryItemId: true,
              quantity: true,
              orderItem: {
                select: {
                  order: {
                    select: { checkIn: { select: { isTest: true, player:{select:{isTest:true}} } } }
                  }
                }
              }
            }
          })
        ]);

        const consumedByItem = new Map();
        for (const m of consumptionMovs) {
          if (m.orderItem?.order?.checkIn?.isTest) continue;
          consumedByItem.set(
            m.inventoryItemId,
            (consumedByItem.get(m.inventoryItemId) || 0) + parseFloat(m.quantity || 0)
          );
        }

        let criticalCount = 0;
        let warningCount = 0;

        const enriched = items.map((item) => {
          const current = parseFloat(item.currentStock || 0);
          const min = parseFloat(item.minStock || 0);
          const consumed = consumedByItem.get(item.id) || 0;

          let status = 'Normal';
          let severity = 2;
          if (current <= 0) {
            status = 'Ruptura';
            severity = 0;
            criticalCount += 1;
          } else if (current <= min) {
            status = 'Abaixo Mín.';
            severity = 1;
            warningCount += 1;
          }

          return {
            severity,
            consumedRaw: consumed, baseUnit:item.baseUnit,
            item: item.name,
            category: item.category || 'Geral',
            consumed: `${formatQty(consumed)} ${item.baseUnit}`,
            currentStock: `${formatQty(current)} ${item.baseUnit}`,
            minStock: `${formatQty(min)} ${item.baseUnit}`,
            status
          };
        });

        enriched.sort((a, b) => (a.severity !== b.severity ? a.severity - b.severity : a.baseUnit.localeCompare(b.baseUnit) || b.consumedRaw - a.consumedRaw));

        result = {
          summary: [
            { label: 'Em Ruptura (Zerados)', value: String(criticalCount) },
            { label: 'Abaixo do Mínimo', value: String(warningCount) },
            { label: 'Total Monitorado', value: String(items.length) }
          ],
          columns: [
            { key: 'item', label: 'Insumo', width: 'flex-2' },
            { key: 'category', label: 'Categoria', width: 'flex-1' },
            { key: 'consumed', label: 'Giro no Período', width: 'w-32', align: 'right' },
            { key: 'currentStock', label: 'Saldo Atual', width: 'w-32', align: 'right' },
            { key: 'minStock', label: 'Mínimo', width: 'w-28', align: 'right' },
            { key: 'status', label: 'Situação', width: 'w-28', align: 'right' }
          ],
          rows: enriched.map(({ severity: _severity, consumedRaw: _consumedRaw, baseUnit:_baseUnit, ...row }) => row)
        };
        break;
      }

      case 'ven_abc': {
        result = await runExtendedReport({db:prisma,reportId:'ven_abc',unitId,range,actor:req.user, now:clock()});
        break;
      }
      case 'ven_cancel': {
        const voidedItems = await prisma.orderItem.findMany({
          where: {
            voidedAt: { not: null, gte: range.start, lte: range.end },
            order: {
              shift: { unitId },
              checkIn: { isTest: false }
            }
          },
          include: {
            product: { select: { name: true } },
            voidedBy: { select: { name: true } },
            order: {
              include: {
                checkIn: { select: { comandaCode: true } }
              }
            }
          },
          orderBy: { voidedAt: 'desc' }
        });

        let totalVoided = 0;

        const rows = voidedItems.map((item) => {
          const val = parseFloat(item.totalPrice || 0);
          totalVoided += val;
          return {
            dateTime: formatDateTimeBr(item.voidedAt,range.timeZone),
            comanda: item.order?.checkIn?.comandaCode || '-',
            product: item.labelSnapshot || item.product?.name || '-',
            qty: String(item.quantity),
            value: formatMoney(val),
            reason: item.voidReason || 'Cancelado',
            voidedBy: item.voidedBy?.name || '-'
          };
        });

        result = {
          summary: [
            { label: 'Itens Cancelados', value: String(voidedItems.length) },
            { label: 'Total Estornado', value: `R$ ${formatMoney(totalVoided)}` }
          ],
          columns: [
            { key: 'dateTime', label: 'Data / Hora', width: 'w-36' },
            { key: 'comanda', label: 'Comanda', width: 'w-24' },
            { key: 'product', label: 'Produto', width: 'flex-2' },
            { key: 'qty', label: 'Qtd.', width: 'w-16', align: 'right' },
            { key: 'value', label: 'Valor (R$)', width: 'w-28', align: 'right' },
            { key: 'reason', label: 'Motivo', width: 'flex-1' },
            { key: 'voidedBy', label: 'Autorizado por', width: 'w-32' }
          ],
          rows
        };
        break;
      }

      case 'port_flow': {
        const events = await prisma.checkInEvent.findMany({
          where: {
            kind: { in: ['OPENED', 'REOPENED', 'CHECKED_OUT'] },
            createdAt: { gte: range.start, lte: range.end },
            checkIn: { isTest: false, player:{isTest:false}, shift: { unitId } }
          },
          select: { kind: true, createdAt: true }
        });

        const buckets = Array.from({ length: 24 }, (_, h) => ({
          hour: `${String(h).padStart(2, '0')}h00 – ${String(h).padStart(2, '0')}h59`,
          entries: 0,
          returns: 0,
          exits: 0
        }));

        let totalEntries = 0;
        let totalReturns = 0;
        let totalExits = 0;

        for (const ev of events) {
          const h = localHour(ev.createdAt,range.timeZone);
          if (ev.kind === 'OPENED') {
            buckets[h].entries += 1;
            totalEntries += 1;
          } else if (ev.kind === 'REOPENED') {
            buckets[h].returns += 1;
            totalReturns += 1;
          } else if (ev.kind === 'CHECKED_OUT') {
            buckets[h].exits += 1;
            totalExits += 1;
          }
        }

        const activeBuckets = buckets.filter((b) => b.entries + b.returns + b.exits > 0);
        let peakHour = '-';
        let peakVal = 0;
        for (const b of activeBuckets) {
          if (b.entries + b.returns > peakVal) {
            peakVal = b.entries + b.returns;
            peakHour = b.hour.slice(0, 5);
          }
        }

        result = {
          summary: [
            { label: 'Novas Entradas', value: String(totalEntries) },
            { label: 'Retornos', value: String(totalReturns) },
            { label: 'Checkouts', value: String(totalExits) },
            { label: 'Horário de Pico', value: peakVal > 0 ? `${peakHour} (${peakVal})` : '-' }
          ],
          columns: [
            { key: 'hour', label: 'Faixa Horária', width: 'flex-1' },
            { key: 'entries', label: 'Novas Entradas', width: 'w-32', align: 'right' },
            { key: 'returns', label: 'Retornos', width: 'w-28', align: 'right' },
            { key: 'exits', label: 'Checkouts', width: 'w-28', align: 'right' },
            { key: 'totalMoves', label: 'Movimento Total', width: 'w-32', align: 'right' }
          ],
          rows: activeBuckets.map((b) => ({
            hour: b.hour,
            entries: String(b.entries),
            returns: String(b.returns),
            exits: String(b.exits),
            totalMoves: String(b.entries + b.returns + b.exits)
          }))
        };
        break;
      }

      case 'port_return': {
        const [reopenEvents, totalCheckouts, completedVisits] = await Promise.all([
          prisma.checkInEvent.findMany({
            where: {
              kind: 'REOPENED',
              createdAt: { gte: range.start, lte: range.end },
              checkIn: { isTest: false, player:{isTest:false}, shift: { unitId } }
            },
            include: {
              locker: { select: { number: true } },
              checkIn: {
                include: {

                  checkInEventRecords: {
                    where: { kind: 'CHECKED_OUT' },
                    orderBy: { createdAt: 'desc' }
                  }
                }
              }
            },
            orderBy: { createdAt: 'desc' }
          }),
          prisma.checkInEvent.count({
            where: {
              kind: 'CHECKED_OUT',
              createdAt: { gte: range.start, lte: range.end },
              checkIn: { isTest: false, player:{isTest:false}, shift: { unitId } }
            }
          }),
          prisma.checkIn.findMany({where:{shift:{unitId},isTest:false,player:{isTest:false},status:'CLOSED',checkoutAt:{gte:range.start,lte:range.end}},select:{createdAt:true,checkoutAt:true,status:true,checkInEventRecords:{where:{kind:{in:['OPENED','REOPENED','CHECKED_OUT','CANCELLED']}},select:{kind:true,createdAt:true}}}})
        ]);

        let sumMinutesOut = 0;
        let countedMinutesOut = 0;

        const rows = reopenEvents.map((ev) => {
          const prevCheckout = (ev.checkIn?.checkInEventRecords || []).find(
            (co) => new Date(co.createdAt) < new Date(ev.createdAt)
          );
          let minutesOut = null;
          if (prevCheckout) {
            minutesOut = (new Date(ev.createdAt).getTime() - new Date(prevCheckout.createdAt).getTime()) / 60000;
            sumMinutesOut += minutesOut;
            countedMinutesOut += 1;
          }

          return {
            dateTime: formatDateTimeBr(ev.createdAt,range.timeZone),
            comanda: ev.checkIn?.comandaCode || '-',

            locker: ev.locker?.number ? `#${ev.locker.number}` : '-',
            timeOut: formatDurationMinutes(minutesOut),

          };
        });

        const returnRate = totalCheckouts > 0 ? (reopenEvents.length / totalCheckouts) * 100 : null;
        const measured=completedVisits.map(v=>presenceIntervals(v,+clock())).filter(intervals=>intervals.length).map(intervals=>intervals.reduce((s,[a,b])=>s+(b-a)/60000,0));
        const avgStay=measured.length?measured.reduce((s,v)=>s+v,0)/measured.length:null;
        const avgMinutesOut = countedMinutesOut > 0 ? sumMinutesOut / countedMinutesOut : null;

        result = { source:"Eventos de entrada e saída e comandas encerradas",notes:["Permanência soma intervalos de presença, excluindo tempo fora registrado. Retornos/saídas é razão de eventos, não porcentagem de pessoas únicas."],
          summary: [
            { label: 'Total de Retornos', value: String(reopenEvents.length) },
            { label: 'Checkouts no Período', value: String(totalCheckouts) },
            { label: 'Retornos por 100 saídas no período', value: returnRate==null?'Não aplicável':String(returnRate.toFixed(1)).replace('.',',')+'%' },{label:'Permanência média (visitas encerradas)',value:formatDurationMinutes(avgStay)}, {label:'Visitas com duração',value:String(measured.length)},
            { label: 'Tempo Médio Fora', value: formatDurationMinutes(avgMinutesOut) }
          ],
          columns: [
            { key: 'dateTime', label: 'Data / Reentrada', width: 'w-36' },
            { key: 'comanda', label: 'Comanda', width: 'w-24' },

            { key: 'locker', label: 'Armário', width: 'w-24' },
            { key: 'timeOut', label: 'Tempo Fora', width: 'w-28', align: 'right' },

          ],
          rows
        };
        break;
      }

      case 'rh_freela': {
        const bookings = await prisma.freelanceBooking.findMany({
          where: {
            unitId,
            isActive: true,
            workDate: { gte: range.startDateOnly, lte: range.endDateOnly }
          },
          orderBy: [{ workDate: 'desc' }, { name: 'asc' }]
        });

        const totalPayable = bookings.reduce((sum, b) => sum + parseFloat(b.dailyRate || 0), 0);

        result = {
          summary: [
            { label: 'Diárias previstas (não comprova pagamento)', value: `R$ ${formatMoney(totalPayable)}` },
            { label: 'Diárias registradas', value: String(bookings.length) },
            { label: 'Freelancers Únicos', value: String(new Set(bookings.map((b) => b.name.toLowerCase())).size) }
          ],
          columns: [
            { key: 'workDate', label: 'Data', width: 'w-28' },
            { key: 'name', label: 'Freelancer', width: 'flex-2' },
            { key: 'sector', label: 'Setor', width: 'w-32' },
            { key: 'schedule', label: 'Horário', width: 'flex-1' },

            { key: 'dailyRate', label: 'Diária (R$)', width: 'w-28', align: 'right' }
          ],
          rows: bookings.map((b) => ({
            workDate: formatDateOnlyUtcBr(b.workDate),
            name: b.name,
            sector: b.sector,
            schedule: b.schedule,

            dailyRate: formatMoney(b.dailyRate)
          }))
        };
        break;
      }

      case 'rh_escala': {
        const users = await prisma.user.findMany({
          where: { unitId, NOT:{role:"DEVELOPER",staffProfile:{position:"Sistema"}} },
          select: {
            name:true,role:true,isActive:true,staffProfile:{select:{sector:true,position:true,schedule:true}},
            openedShifts: {
              where: { openedAt: { gte: range.start, lte: range.end } },
              select: { id: true }
            },
            closedShifts: {
              where: { closedAt: { gte: range.start, lte: range.end } },
              select: { id: true }
            },
            checkInEventRecords: {
              where: { createdAt: { gte: range.start, lte: range.end } },
              select: { id: true }
            },
            deliveredItems: {
              where: { deliveredAt: { gte: range.start, lte: range.end } },
              select: { id: true }
            },
            processedOrders: {
              where: { createdAt: { gte: range.start, lte: range.end } },
              select: { id: true }
            }
          },
          orderBy: [{ isActive: 'desc' }, { name: 'asc' }]
        });

        let activeStaffCount = 0;
        let staffWithActivity = 0;

        const rows = users.map((u) => {
          if (u.isActive) activeStaffCount += 1;
          const uniqueShiftIds = new Set([
            ...u.openedShifts.map((s) => s.id),
            ...u.closedShifts.map((s) => s.id)
          ]);
          const actionsCount =
            u.checkInEventRecords.length + u.deliveredItems.length + u.processedOrders.length;
          if (uniqueShiftIds.size > 0 || actionsCount > 0) staffWithActivity += 1;

          const sectorLabel = u.staffProfile?.sector
            ? `${u.staffProfile.sector}${u.staffProfile.position ? ` · ${u.staffProfile.position}` : ''}`
            : u.role;

          return {
            name: u.name,
            sector: sectorLabel,
            schedule: u.staffProfile?.schedule || '-',
            shiftsCount: String(uniqueShiftIds.size),
            actionsCount: String(actionsCount),
            status: u.isActive ? 'Ativo' : 'Inativo'
          };
        });

        result = {
          summary: [
            { label: 'Equipe Ativa', value: String(activeStaffCount) },
            { label: 'Com Atividade no Período', value: String(staffWithActivity) },
            { label: 'Total Cadastrado', value: String(users.length) }
          ],
          columns: [
            { key: 'name', label: 'Colaborador', width: 'flex-2' },
            { key: 'sector', label: 'Setor / Cargo', width: 'flex-2' },
            { key: 'schedule', label: 'Turno Padrão', width: 'w-28' },
            { key: 'shiftsCount', label: 'Turnos', width: 'w-20', align: 'right' },
            { key: 'actionsCount', label: 'Ações Sist.', width: 'w-24', align: 'right' },
            { key: 'status', label: 'Status', width: 'w-24', align: 'right' }
          ],
          rows
        };
        break;
      }

      default:
        result = await runExtendedReport({ db: prisma, reportId, unitId, range, actor:req.user, journey, cmv, journeyPage, journeySnapshot, now:clock() });
        if (!result) return res.status(400).json({ error: 'Tipo de relatório desconhecido.' });
    }

    return res.json({
      reportId,
      source: "Registros Vórtice", status: "available", notes: [],
      timeZone: range.timeZone,
      periodLabel: range.periodLabel,
      generatedAt: clock().toISOString(),
      company,
      ...result
    });
  } catch (error) {
    if(error?.status===409) return res.status(409).json({error:"Os vínculos oficiais mudaram; gere novamente."});
    if(error?.status===403) return res.status(403).json({error:"Acesso negado à fonte do relatório."});
    if(error?.status===400) return res.status(400).json({error:"Período ou filtros inválidos para a fonte."});
    if(error?.status===422) return res.status(422).json({error:'Muitos registros; reduza o período para obter um relatório completo.'});
    console.error('Erro ao gerar relatório:', error?.code || error?.name);
    return res.status(500).json({ error: 'Erro interno ao extrair dados do relatório.' });
  }
};
}
