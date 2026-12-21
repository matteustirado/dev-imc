import prisma from '../config/db.js';

const PAYMENT_METHOD_LABELS = {
  CASH: 'Dinheiro',
  CREDIT_CARD: 'Cartão de Crédito',
  DEBIT_CARD: 'Cartão de Débito',
  PIX: 'Pix',
  VIP: 'Cortesia / VIP'
};

function formatCompanyInfo(settings, unitName) {
  return {
    name: settings?.companyName || unitName || 'Vórtice Club',
    cnpj: settings?.cnpj || '',
    address: settings?.address || '',
    phone: settings?.contactPhone || '',
    logo: settings?.companyLogoBase64 || null
  };
}

export const getPrinterConfig = async (req, res) => {
  try {
    const unitId = req.user.unitId;

    const [settings, unit] = await Promise.all([
      prisma.unitSettings.findUnique({ where: { unitId } }),
      prisma.unit.findUnique({ where: { id: unitId }, select: { name: true } })
    ]);

    return res.json({
      company: formatCompanyInfo(settings, unit?.name),
      autoPrintEnabled: Boolean(settings?.autoPrintEnabled),
      cashDrawerPulse: Boolean(settings?.cashDrawerPulse)
    });
  } catch (error) {
    console.error('Erro ao buscar configuração da impressora:', error);
    return res.status(500).json({ error: 'Erro interno ao carregar dados da impressora.' });
  }
};

export const getReceiptByCode = async (req, res) => {
  try {
    const unitId = req.user.unitId;
    const rawCode = String(req.params.code || '').trim();

    if (!rawCode) {
      return res.status(400).json({ error: 'Informe o código da comanda, D-Code ou pulseira.' });
    }

    const cleanCode = rawCode.toUpperCase();
    const lowerCode = rawCode.toLowerCase();

    const [checkout, settings, unit] = await Promise.all([
      prisma.checkout.findFirst({
        where: {
          shift: { unitId },
          OR: [
            { id: rawCode },
            { id: { startsWith: lowerCode } },
            {
              checkoutAccountRecords: {
                some: {
                  checkIn: {
                    OR: [
                      { comandaCode: cleanCode },
                      { player: { dcode: cleanCode } },
                      { wristband: { number: cleanCode } },
                      { wristband: { nfcUid: cleanCode } }
                    ]
                  }
                }
              }
            }
          ]
        },
        orderBy: { createdAt: 'desc' },
        include: {
          actor: { select: { name: true } },
          shift: { select: { id: true, posTerminal: true } },
          checkoutPaymentRecords: { orderBy: { createdAt: 'asc' } },
          couponRedemptionRecords: {
            include: {
              coupon: { select: { code: true, name: true } }
            }
          },
          checkoutAccountRecords: {
            include: {
              checkIn: {
                include: {
                  player: { select: { nickname: true, dcode: true } },
                  wristband: { select: { number: true } },
                  locker: {
                    include: {
                      tier: { select: { name: true, price: true } }
                    }
                  },
                  orders: {
                    where: { status: { not: 'CANCELLED' } },
                    include: {
                      items: {
                        where: { voidedAt: null },
                        include: {
                          product: { select: { name: true } }
                        }
                      }
                    }
                  }
                }
              }
            }
          }
        }
      }),
      prisma.unitSettings.findUnique({ where: { unitId } }),
      prisma.unit.findUnique({ where: { id: unitId }, select: { name: true } })
    ]);

    if (!checkout) {
      const openCheckIn = await prisma.checkIn.findFirst({
        where: {
          shift: { unitId },
          status: 'OPEN',
          OR: [
            { comandaCode: cleanCode },
            { player: { dcode: cleanCode } },
            { wristband: { number: cleanCode } },
            { wristband: { nfcUid: cleanCode } }
          ]
        },
        select: { comandaCode: true }
      });

      if (openCheckIn) {
        return res.status(404).json({
          error: `A comanda ${openCheckIn.comandaCode} ainda está aberta e não possui pagamento finalizado.`
        });
      }

      return res.status(404).json({
        error: 'Nenhum comprovante de pagamento encontrado para este código.'
      });
    }

    const items = [];
    const accounts = [];
    let discountTotal = 0;

    for (const acc of checkout.checkoutAccountRecords) {
      const ci = acc.checkIn;
      const guestName = ci.player?.nickname || 'Cliente';
      const accountSubtotal = parseFloat(acc.subtotal || 0);
      const accountDiscount = parseFloat(acc.discount || 0);
      discountTotal += accountDiscount;

      accounts.push({
        checkInId: ci.id,
        guestName,
        comandaCode: ci.comandaCode,
        dcode: ci.player?.dcode || '',
        wristbandNumber: ci.wristband?.number || '',
        lockerNumber: ci.locker?.number || ''
      });

      const orderItems = [];
      let orderItemsSum = 0;

      for (const order of ci.orders || []) {
        for (const item of order.items || []) {
          const subtotal = parseFloat(item.totalPrice || 0);
          orderItemsSum += subtotal;
          orderItems.push({
            id: item.id,
            label: item.labelSnapshot || item.product?.name || 'Item',
            qty: item.quantity,
            unitPrice: parseFloat(item.unitPrice || 0),
            subtotal: Number(subtotal.toFixed(2))
          });
        }
      }

      const entryVal = parseFloat(ci.entryPrice || 0);
      const lockerVal = parseFloat(ci.locker?.tier?.price || 0);
      let accountedSum = orderItemsSum;

      if (entryVal > 0 && accountedSum + entryVal <= accountSubtotal + 0.01) {
        items.push({
          id: `entry-${ci.id}`,
          label: `Entrada (${ci.comandaCode})`,
          qty: 1,
          unitPrice: Number(entryVal.toFixed(2)),
          subtotal: Number(entryVal.toFixed(2))
        });
        accountedSum += entryVal;
      }

      if (lockerVal > 0 && accountedSum + lockerVal <= accountSubtotal + 0.01) {
        items.push({
          id: `locker-${ci.id}`,
          label: ci.locker?.number ? `Armário #${ci.locker.number}` : 'Armário',
          qty: 1,
          unitPrice: Number(lockerVal.toFixed(2)),
          subtotal: Number(lockerVal.toFixed(2))
        });
        accountedSum += lockerVal;
      }

      items.push(...orderItems);

      const diff = Number((accountSubtotal - accountedSum).toFixed(2));
      if (diff > 0.01) {
        items.push({
          id: `extra-${ci.id}`,
          label: 'Taxas / Adicionais',
          qty: 1,
          unitPrice: diff,
          subtotal: diff
        });
      }
    }

    const payments = checkout.checkoutPaymentRecords.map((p) => ({
      id: p.id,
      method: p.method,
      methodLabel: PAYMENT_METHOD_LABELS[p.method] || p.method,
      amount: Number(parseFloat(p.amount || 0).toFixed(2)),
      reference: p.reference || ''
    }));

    const totalPaid = Number(payments.reduce((acc, p) => acc + p.amount, 0).toFixed(2));
    const voucherCodes = checkout.couponRedemptionRecords
      .map((r) => r.coupon?.code || r.coupon?.name)
      .filter(Boolean);

    return res.json({
      receipt: {
        checkoutId: checkout.id,
        shortCode: checkout.id.slice(0, 8).toUpperCase(),
        shiftShortCode: checkout.shift?.id ? checkout.shift.id.slice(0, 8).toUpperCase() : '',
        posTerminal: checkout.shift?.posTerminal || 'Caixa Principal',
        actorName: checkout.actor?.name || 'Operador',
        invoiceCpf: checkout.invoiceCpf || '',
        createdAt: checkout.createdAt.toISOString(),
        total: Number(parseFloat(checkout.total || 0).toFixed(2)),
        discount: Number(discountTotal.toFixed(2)),
        totalPaid,
        change: Number(parseFloat(checkout.change || 0).toFixed(2)),
        voucherCodes,
        accounts,
        items,
        payments,
        company: formatCompanyInfo(settings, unit?.name)
      }
    });
  } catch (error) {
    console.error('Erro ao buscar comprovante de pagamento:', error);
    return res.status(500).json({ error: 'Erro interno ao buscar comprovante.' });
  }
};