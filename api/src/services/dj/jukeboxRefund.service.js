export async function refundJukeboxOrderItemInTx(
  tx,
  { unitId, queueItem, reason, actorId = null }
) {
  if (!queueItem || queueItem.source !== 'JUKEBOX' || !queueItem.orderItemId) {
    return { refunded: false, checkInId: queueItem?.checkInId || null };
  }

  const orderItem = await tx.orderItem.findUnique({
    where: { id: queueItem.orderItemId },
    include: {
      order: {
        select: {
          id: true,
          checkInId: true,
          status: true,
          totalAmount: true
        }
      }
    }
  });

  if (!orderItem || orderItem.voidedAt) {
    return { refunded: false, checkInId: queueItem.checkInId || null };
  }

  if (orderItem.order.status === 'PAID' || orderItem.order.status === 'COMPLETED') {
    return { refunded: false, checkInId: orderItem.order.checkInId };
  }

  const cleanReason = String(reason || 'Pedido de música não reproduzido').slice(0, 240);

  await tx.orderItem.update({
    where: { id: orderItem.id },
    data: {
      voidedAt: new Date(),
      voidReason: cleanReason,
      voidedById: actorId || null
    }
  });

  const remainingItems = await tx.orderItem.findMany({
    where: {
      orderId: orderItem.order.id,
      voidedAt: null
    },
    select: {
      totalPrice: true
    }
  });

  if (remainingItems.length === 0) {
    await tx.order.update({
      where: { id: orderItem.order.id },
      data: {
        totalAmount: 0,
        status: 'CANCELLED',
        cancelReason: cleanReason
      }
    });
  } else {
    const nextTotal = remainingItems.reduce(
      (sum, item) => sum + Number(parseFloat(item.totalPrice || 0)),
      0
    );
    await tx.order.update({
      where: { id: orderItem.order.id },
      data: {
        totalAmount: Number(nextTotal.toFixed(2))
      }
    });
  }

  await tx.auditEvent.create({
    data: {
      unitId,
      actorId: actorId || null,
      action: 'DJ_JUKEBOX_ITEM_REFUNDED',
      entityType: 'OrderItem',
      entityId: orderItem.id,
      details: {
        queueItemId: queueItem.id,
        orderId: orderItem.order.id,
        checkInId: orderItem.order.checkInId,
        reason: cleanReason,
        refundedAmount: Number(parseFloat(orderItem.totalPrice || 0).toFixed(2))
      }
    }
  });

  return {
    refunded: true,
    checkInId: orderItem.order.checkInId,
    orderId: orderItem.order.id,
    orderItemId: orderItem.id
  };
}
