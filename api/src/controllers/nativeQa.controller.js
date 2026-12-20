import prisma from '../config/db.js';
import { bindNativeHandler, ensureNativeQa, findNativeQa } from '../services/nativeQa.service.js';
import { deleteQaClosing, isQaShift } from '../services/qaShift.service.js';
import { openShift } from './shift.controller.js';
import { createCheckin } from './checkin.controller.js';
import { processCheckout } from './checkout.controller.js';
import { reopenCheckIn } from './return.controller.js';
import { createCashMovement, finalizeShiftClose } from './close.controller.js';
import { deleteTestCheckIn } from './devCleanup.controller.js';

const fail = (status, message) => Object.assign(new Error(message), { status });
const exactShift = /^T[0-9]{5}$/;

function money(value) {
  const normalized = String(value ?? '').trim().replace(',', '.');
  if (!/^\d{1,4}(\.\d{1,2})?$/.test(normalized)) throw fail(400, 'Informe um valor de teste entre R$ 0,00 e R$ 9.999,99.');
  return Number(normalized);
}

async function run(handler, ctx, body, params) {
  let status = 200;
  let data;
  const reply = { status(code) { status = code; return this; }, json(value) { data = value; return this; } };
  await handler(bindNativeHandler(ctx, body, params), reply);
  if (status >= 400) throw fail(status, data?.error || 'A operação de teste foi recusada.');
  if (!data) throw fail(500, 'A operação de teste não retornou confirmação.');
  return data;
}

async function snapshot(ctx) {
  if (!ctx) return { shift: null, checkIns: [], checkouts: [], movements: [], reconciliations: [] };
  const shift = await prisma.shift.findFirst({
    where: { unitId: ctx.unitId, openedById: ctx.user.id },
    orderBy: { openedAt: 'desc' },
    select: { id: true, status: true, initialBalance: true, openedAt: true, closedAt: true }
  });
  if (!shift) return snapshot(null);
  if (!await isQaShift(prisma, ctx.unitId, shift.id)) throw fail(409, 'Turno não identificado como teste.');
  const [checkIns, checkouts, movements, reconciliations] = await Promise.all([
    prisma.checkIn.findMany({ where: { shiftId: shift.id, isTest: true }, orderBy: { createdAt: 'asc' },
      select: { id: true, comandaCode: true, status: true, entryPrice: true, returnUntil: true } }),
    prisma.checkout.findMany({ where: { shiftId: shift.id }, orderBy: { createdAt: 'asc' },
      select: { id: true, total: true, change: true, checkoutPaymentRecords: { select: { method: true, amount: true } } } }),
    prisma.cashMovement.findMany({ where: { shiftId: shift.id }, orderBy: { occurredAt: 'asc' },
      select: { id: true, kind: true, amount: true, reason: true } }),
    prisma.shiftReconciliation.findMany({ where: { shiftId: shift.id },
      select: { method: true, expected: true, counted: true } })
  ]);
  return { shift, checkIns, checkouts, movements, reconciliations };
}

function handleError(res, error) {
  if (error.status) return res.status(error.status).json({ error: error.message });
  console.error('[Console DEV homologação]', error);
  return res.status(500).json({ error: 'Não foi possível processar a operação de teste.' });
}

function developer(req, res) {
  if (req.user?.role === 'DEVELOPER') return true;
  res.status(403).json({ error: 'Acesso restrito ao Console DEV.' });
  return false;
}

export async function getNativeQa(req, res) {
  if (!developer(req, res)) return;
  try {
    return res.json(await snapshot(await findNativeQa(prisma, req.user)));
  } catch (error) {
    return handleError(res, error);
  }
}

export async function nativeQaAction(req, res) {
  if (!developer(req, res)) return;
  const body = req.body || {};
  try {
    if (req.params.action === 'open') {
      const initialBalance = money(body.initialBalance);
      const ctx = await ensureNativeQa(prisma, req.user);
      const current = await snapshot(ctx);
      if (current.shift) throw fail(409, 'Limpe o último turno de teste antes de abrir outro.');
      await run(openShift, ctx, { initialBalance });
      return res.status(201).json(await snapshot(ctx));
    }

    const ctx = await findNativeQa(prisma, req.user);
    if (!ctx) throw fail(404, 'Abra um turno de teste primeiro.');
    const current = await snapshot(ctx);
    const shift = current.shift;
    if (!shift || !exactShift.test(String(body.shiftId || '')) || body.shiftId !== shift.id) {
      throw fail(409, 'Confira o código do turno de teste.');
    }
    const selected = current.checkIns.find(({ id }) => id === body.checkInId);

    if (req.params.action === 'cleanup-checkin') {
      if (!selected) throw fail(404, 'Comanda de teste não encontrada.');
      if (body.confirmCode !== selected.comandaCode) throw fail(400, 'Confirme o código da comanda de teste.');
      await run(deleteTestCheckIn, ctx, {}, { id: selected.id });
      return res.json(await snapshot(ctx));
    }
    if (req.params.action === 'remove-close') {
      await deleteQaClosing(prisma, {
        unitId: ctx.unitId, actorId: req.user.id, id: shift.id,
        confirmCode: String(body.confirmCode || '').trim().toUpperCase(),
        reason: String(body.reason || '').trim()
      });
      return res.json(await snapshot(ctx));
    }

    if (shift.status !== 'OPEN') throw fail(409, 'Este turno de teste já foi encerrado.');

    switch (req.params.action) {
      case 'checkin': {
        const [tier, product] = await Promise.all([
          prisma.lockerTier.findFirst({ where: { unitId: ctx.unitId }, select: { id: true } }),
          prisma.product.findFirst({ where: { unitId: ctx.unitId, name: 'Adicional fictício' }, select: { id: true } })
        ]);
        if (!tier || (body.additional && !product)) throw fail(409, 'Recursos fictícios não disponíveis.');
        await run(createCheckin, ctx, {
          guestName: 'Cliente fictício', locale: 'pt', shiftId: shift.id, lockerTierId: tier.id,
          items: body.additional === true ? [{ productId: product.id, quantity: 1 }] : []
        });
        break;
      }
      case 'checkout': {
        if (!selected || selected.status !== 'OPEN') throw fail(409, 'Selecione uma comanda de teste aberta.');
        const methods = ['PIX', 'CREDIT_CARD', 'DEBIT_CARD', 'CASH'];
        const payments = methods.map((method) => ({ method, amount: money(body.payments?.[method] ?? 0) })).filter(({ amount }) => amount > 0);
        await run(processCheckout, ctx, { shiftId: shift.id, accounts: [{ checkInId: selected.id }], payments });
        break;
      }
      case 'return': {
        if (!selected || selected.status !== 'CLOSED') throw fail(409, 'Selecione uma comanda de teste encerrada.');
        const tier = await prisma.lockerTier.findFirst({ where: { unitId: ctx.unitId }, select: { id: true } });
        if (!tier) throw fail(409, 'Armário fictício não disponível.');
        await run(reopenCheckIn, ctx, { shiftId: shift.id, checkInId: selected.id, lockerTierId: tier.id, items: [] });
        break;
      }
      case 'movement': {
        if (!['WITHDRAWAL', 'FISCAL_EXPENSE'].includes(body.kind)) throw fail(400, 'Selecione sangria ou lançamento fictício.');
        await run(createCashMovement, ctx, { kind: body.kind, amount: money(body.amount), reason: 'Movimento simulado de homologação' });
        break;
      }
      case 'close': {
        if (current.checkIns.some(({ status }) => status === 'OPEN')) throw fail(409, 'Conclua as comandas de teste antes de fechar.');
        await run(finalizeShiftClose, ctx, {
          counts: Object.fromEntries(['cash', 'debit', 'credit', 'pix'].map((key) => [key, money(body.counts?.[key] ?? 0)])),
          observations: 'Encerramento de teste pelo Suporte DEV'
        });
        break;
      }
      default:
        throw fail(404, 'Operação QA não disponível.');
    }
    return res.json(await snapshot(ctx));
  } catch (error) {
    return handleError(res, error);
  }
}
