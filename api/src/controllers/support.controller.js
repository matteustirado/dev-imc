import prisma from '../config/db.js';
import { dispatchNotification } from '../services/notification.service.js';
import { syncImageField, deleteMediaKey } from '../services/storage.service.js';

const VALID_SUBJECTS = ['erro', 'ferramenta', 'acesso', 'presencial', 'outros'];

function formatTicket(ticket) {
  return {
    id: ticket.id,
    unitId: ticket.unitId,
    unitName: ticket.unit?.name || '',
    authorId: ticket.authorId,
    authorName: ticket.author?.name || 'Usuário',
    authorRole: ticket.author?.role || 'RECEPTION',
    subject: ticket.subject,
    title: ticket.title,
    description: ticket.description,
    imageBase64: ticket.imageBase64 || null,
    status: String(ticket.status || 'PENDING').toLowerCase(),
    date: ticket.createdAt.toISOString(),
    resolvedAt: ticket.resolvedAt ? ticket.resolvedAt.toISOString() : null,
    messages: (ticket.supportMessageRecords || []).map((msg) => ({
      id: msg.id,
      authorId: msg.authorId,
      authorName: msg.author?.name || 'Usuário',
      authorRole: msg.author?.role || 'RECEPTION',
      sender: msg.author?.role === 'DEVELOPER' ? 'dev' : 'user',
      text: msg.body,
      date: msg.createdAt.toISOString()
    }))
  };
}

export const getTickets = async (req, res) => {
  try {
    const isDev = req.user.role === 'DEVELOPER';
    const unitId = req.user.unitId;
    const scope = String(req.query.scope || '').toLowerCase();

    const where = isDev && scope === 'all' ? {} : { unitId };

    const tickets = await prisma.supportTicket.findMany({
      where,
      include: {
        unit: { select: { id: true, name: true } },
        author: { select: { id: true, name: true, role: true } },
        supportMessageRecords: {
          include: {
            author: { select: { id: true, name: true, role: true } }
          },
          orderBy: { createdAt: 'asc' }
        }
      },
      orderBy: [{ createdAt: 'desc' }]
    });

    return res.json(tickets.map(formatTicket));
  } catch (error) {
    console.error('Erro ao listar chamados:', error);
    return res.status(500).json({ error: 'Erro interno ao listar chamados de suporte.' });
  }
};

export const createTicket = async (req, res) => {
  let imageSync = null;

  try {
    const unitId = req.user.unitId;
    const authorId = req.user.id;
    const { subject = 'erro', title, description, imageBase64 = null } = req.body || {};

    const cleanTitle = String(title || '').trim();
    const cleanDescription = String(description || '').trim();
    const safeSubject = VALID_SUBJECTS.includes(subject) ? subject : 'outros';

    if (!cleanTitle || !cleanDescription) {
      return res.status(400).json({ error: 'Título e descrição são obrigatórios.' });
    }

    imageSync = await syncImageField({
      incoming: imageBase64,
      existing: null,
      unitId,
      folder: 'support'
    });

    const created = await prisma.supportTicket.create({
      data: {
        unitId,
        authorId,
        subject: safeSubject,
        title: cleanTitle,
        description: cleanDescription,
        imageBase64: imageSync.value,
        status: 'PENDING'
      },
      include: {
        unit: { select: { id: true, name: true } },
        author: { select: { id: true, name: true, role: true } },
        supportMessageRecords: {
          include: {
            author: { select: { id: true, name: true, role: true } }
          },
          orderBy: { createdAt: 'asc' }
        }
      }
    });

    await prisma.auditEvent.create({
      data: {
        unitId,
        actorId: authorId,
        action: 'SUPPORT_TICKET_CREATED',
        entityType: 'SupportTicket',
        entityId: created.id,
        details: { subject: safeSubject, title: cleanTitle }
      }
    });

    const io = req.app.get('io');
    if (io) {
      io.emit('support_updated', { unitId, ticketId: created.id });
    }

    await dispatchNotification({
      io,
      unitId,
      category: 'SUPPORT',
      severity: 'WARNING',
      title: `Novo Chamado: ${cleanTitle}`,
      body: `${req.user.name} (${created.unit?.name || 'Unidade'}) abriu um chamado: "${cleanDescription.slice(0, 140)}"`,
      metadata: { ticketId: created.id, subject: safeSubject },
      createdById: authorId,
      targetRoles: ['DEVELOPER'],
      globalScope: true,
      excludeUserId: authorId
    });

    return res.status(201).json({
      success: true,
      ticket: formatTicket(created)
    });
  } catch (error) {
    if (imageSync?.uploadedKey) {
      await deleteMediaKey(imageSync.uploadedKey);
    }
    if (error.status) {
      return res.status(error.status).json({ error: error.message });
    }
    console.error('Erro ao criar chamado:', error);
    return res.status(500).json({ error: 'Erro interno ao abrir chamado.' });
  }
};

export const replyTicket = async (req, res) => {
  try {
    const isDev = req.user.role === 'DEVELOPER';
    const unitId = req.user.unitId;
    const authorId = req.user.id;
    const { id } = req.params;
    const cleanBody = String(req.body?.text || '').trim();

    if (!cleanBody) {
      return res.status(400).json({ error: 'Digite uma mensagem para enviar.' });
    }

    const ticket = await prisma.supportTicket.findFirst({
      where: isDev ? { id } : { id, unitId }
    });

    if (!ticket) {
      return res.status(404).json({ error: 'Chamado não encontrado.' });
    }

    if (ticket.status === 'RESOLVED' && !isDev) {
      return res.status(409).json({ error: 'Este chamado já foi encerrado como resolvido.' });
    }

    const message = await prisma.supportMessage.create({
      data: {
        ticketId: ticket.id,
        authorId,
        body: cleanBody
      },
      include: {
        author: { select: { id: true, name: true, role: true } }
      }
    });

    const io = req.app.get('io');
    if (io) {
      io.emit('support_updated', { unitId: ticket.unitId, ticketId: ticket.id });
    }

    if (isDev && ticket.authorId !== authorId) {
      await dispatchNotification({
        io,
        unitId: ticket.unitId,
        category: 'SUPPORT',
        severity: 'INFO',
        title: `Resposta do DEV: ${ticket.title}`,
        body: `${req.user.name} respondeu ao seu chamado: "${cleanBody.slice(0, 140)}"`,
        metadata: { ticketId: ticket.id },
        createdById: authorId,
        targetUserIds: [ticket.authorId]
      });
    } else if (!isDev) {
      await dispatchNotification({
        io,
        unitId: ticket.unitId,
        category: 'SUPPORT',
        severity: 'INFO',
        title: `Nova Mensagem no Chamado: ${ticket.title}`,
        body: `${req.user.name} respondeu: "${cleanBody.slice(0, 140)}"`,
        metadata: { ticketId: ticket.id },
        createdById: authorId,
        targetRoles: ['DEVELOPER'],
        globalScope: true,
        excludeUserId: authorId
      });
    }

    return res.status(201).json({
      success: true,
      message: {
        id: message.id,
        authorId: message.authorId,
        authorName: message.author?.name || 'Usuário',
        authorRole: message.author?.role || 'RECEPTION',
        sender: message.author?.role === 'DEVELOPER' ? 'dev' : 'user',
        text: message.body,
        date: message.createdAt.toISOString()
      }
    });
  } catch (error) {
    console.error('Erro ao responder chamado:', error);
    return res.status(500).json({ error: 'Erro interno ao enviar mensagem.' });
  }
};

export const updateTicketStatus = async (req, res) => {
  try {
    const isDev = req.user.role === 'DEVELOPER';
    const unitId = req.user.unitId;
    const actorId = req.user.id;
    const { id } = req.params;
    const nextStatus = String(req.body?.status || '').toUpperCase();

    if (!['PENDING', 'RESOLVED', 'DISMISSED'].includes(nextStatus)) {
      return res.status(400).json({ error: 'Status de chamado inválido.' });
    }

    if (!isDev && nextStatus !== 'DISMISSED') {
      return res.status(403).json({ error: 'Apenas desenvolvedores podem resolver ou reabrir chamados.' });
    }

    const ticket = await prisma.supportTicket.findFirst({
      where: isDev ? { id } : { id, unitId }
    });

    if (!ticket) {
      return res.status(404).json({ error: 'Chamado não encontrado.' });
    }

    const updated = await prisma.supportTicket.update({
      where: { id: ticket.id },
      data: {
        status: nextStatus,
        resolvedAt: nextStatus === 'RESOLVED' ? new Date() : null
      },
      include: {
        unit: { select: { id: true, name: true } },
        author: { select: { id: true, name: true, role: true } },
        supportMessageRecords: {
          include: {
            author: { select: { id: true, name: true, role: true } }
          },
          orderBy: { createdAt: 'asc' }
        }
      }
    });

    await prisma.auditEvent.create({
      data: {
        unitId: ticket.unitId,
        actorId,
        action: `SUPPORT_TICKET_${nextStatus}`,
        entityType: 'SupportTicket',
        entityId: ticket.id
      }
    });

    const io = req.app.get('io');
    if (io) {
      io.emit('support_updated', { unitId: ticket.unitId, ticketId: ticket.id });
    }

    if (isDev && ticket.authorId !== actorId && nextStatus === 'RESOLVED') {
      await dispatchNotification({
        io,
        unitId: ticket.unitId,
        category: 'SUPPORT',
        severity: 'INFO',
        title: `Chamado Resolvido: ${ticket.title}`,
        body: `${req.user.name} marcou seu chamado como resolvido.`,
        metadata: { ticketId: ticket.id, status: nextStatus },
        createdById: actorId,
        targetUserIds: [ticket.authorId]
      });
    }

    return res.json({
      success: true,
      ticket: formatTicket(updated)
    });
  } catch (error) {
    console.error('Erro ao atualizar status do chamado:', error);
    return res.status(500).json({ error: 'Erro interno ao atualizar chamado.' });
  }
};

export const getDevOverview = async (req, res) => {
  try {
    const unitId = req.user.unitId;
    const dbStart = performance.now();
    await prisma.$queryRaw`SELECT 1`;
    const dbLatencyMs = Math.max(1, Math.round(performance.now() - dbStart));

    const [
      openShift,
      openCheckInsCount,
      lockersInUse,
      lockersAvailable,
      wristbandsInUse,
      pendingTicketsCount,
      pendingBarItems,
      auditLogs
    ] = await Promise.all([
      prisma.shift.findFirst({
        where: { unitId, status: 'OPEN' },
        select: { id: true, openedAt: true, posTerminal: true }
      }),
      prisma.checkIn.count({
        where: { status: 'OPEN', shift: { unitId } }
      }),
      prisma.locker.count({
        where: { unitId, status: 'IN_USE' }
      }),
      prisma.locker.count({
        where: { unitId, status: 'AVAILABLE' }
      }),
      prisma.wristband.count({
        where: { unitId, status: 'IN_USE' }
      }),
      prisma.supportTicket.count({
        where: { status: 'PENDING' }
      }),
      prisma.orderItem.count({
        where: {
          voidedAt: null,
          fulfillmentStatus: 'PENDING',
          order: { shift: { unitId }, status: { not: 'CANCELLED' } }
        }
      }),
      prisma.auditEvent.findMany({
        where: { unitId },
        include: {
          actor: { select: { name: true, role: true } }
        },
        orderBy: { createdAt: 'desc' },
        take: 40
      })
    ]);

    const rawIo = req.app.get('io')?.raw;
    const connectedTerminals = [];
    if (rawIo?.sockets?.sockets) {
      for (const [socketId, sock] of rawIo.sockets.sockets.entries()) {
        if (sock.user) {
          connectedTerminals.push({
            socketId,
            userId: sock.user.id,
            name: sock.user.name,
            role: sock.user.role,
            unitId: sock.user.unitId,
            sameUnit: sock.user.unitId === unitId
          });
        }
      }
    }

    const mem = process.memoryUsage();

    return res.json({
      runtime: {
        nodeVersion: process.version,
        environment: process.env.NODE_ENV || 'development',
        uptimeSeconds: Math.floor(process.uptime()),
        dbLatencyMs,
        memory: {
          rssMb: Math.round(mem.rss / 1024 / 1024),
          heapUsedMb: Math.round(mem.heapUsed / 1024 / 1024),
          heapTotalMb: Math.round(mem.heapTotal / 1024 / 1024)
        },
        timestamp: new Date().toISOString()
      },
      counters: {
        openShiftCode: openShift ? openShift.id.slice(0, 8).toUpperCase() : null,
        openCheckInsCount,
        lockersInUse,
        lockersAvailable,
        wristbandsInUse,
        pendingTicketsCount,
        pendingBarItems
      },
      connectedTerminals,
      auditLogs: auditLogs.map((ev) => ({
        id: ev.id,
        action: ev.action,
        entityType: ev.entityType,
        entityId: ev.entityId || '',
        actorName: ev.actor?.name || 'Sistema',
        actorRole: ev.actor?.role || '',
        details: ev.details || null,
        createdAt: ev.createdAt.toISOString()
      }))
    });
  } catch (error) {
    console.error('Erro ao carregar overview DEV:', error);
    return res.status(500).json({ error: 'Erro interno ao carregar diagnóstico do sistema.' });
  }
};

export const runDevTest = async (req, res) => {
  try {
    const unitId = req.user.unitId;
    const actorId = req.user.id;
    const action = String(req.body?.action || '').trim();
    const io = req.app.get('io');

    if (action === 'socket_ping') {
      const sentAt = Date.now();
      const roomSize = io?.raw?.sockets?.adapter?.rooms?.get(`unit:${unitId}`)?.size || 0;
      if (io) {
        io.toUnit(unitId, 'dev_test_ping', {
          sentAt,
          by: req.user.name,
          roomSize
        });
      }
      return res.json({
        success: true,
        action,
        summary: `Ping enviado na sala isolada unit:${unitId.slice(0, 8)} (${roomSize} terminal(is) conectado(s)).`,
        details: { roomSize, sentAt }
      });
    }

    if (action === 'db_benchmark') {
      const t0 = performance.now();
      await prisma.$queryRaw`SELECT 1`;
      const pingMs = Math.max(1, Math.round(performance.now() - t0));

      const t1 = performance.now();
      const [usersCount, productsCount, checkInsCount] = await Promise.all([
        prisma.user.count({ where: { unitId } }),
        prisma.product.count({ where: { unitId, isActive: true } }),
        prisma.checkIn.count({ where: { shift: { unitId } } })
      ]);
      const queryMs = Math.max(1, Math.round(performance.now() - t1));

      return res.json({
        success: true,
        action,
        summary: `SELECT 1 em ${pingMs} ms · 3 consultas agregadas em ${queryMs} ms.`,
        details: { pingMs, queryMs, usersCount, productsCount, checkInsCount }
      });
    }

    if (action === 'force_resync') {
      if (io) {
        io.toUnit(unitId, 'new_checkin', { source: 'dev_resync' });
        io.toUnit(unitId, 'lockers_updated', { source: 'dev_resync' });
        io.toUnit(unitId, 'catalog_updated', { source: 'dev_resync' });
        io.toUnit(unitId, 'stock_updated', { source: 'dev_resync' });
        io.toUnit(unitId, 'bar_queue_updated', { stations: ['SOFT', 'PREP'] });
      }
      return res.json({
        success: true,
        action,
        summary: 'Sinal de ressincronização enviado para todos os terminais ativos da unidade.'
      });
    }

    if (action === 'check_integrity') {
      const [orphanLockers, orphanWristbands, staleBarItems] = await Promise.all([
        prisma.locker.findMany({
          where: {
            unitId,
            status: 'IN_USE',
            checkIns: { none: { status: 'OPEN' } }
          },
          select: { id: true, number: true }
        }),
        prisma.wristband.findMany({
          where: {
            unitId,
            status: 'IN_USE',
            checkIns: { none: { status: 'OPEN' } }
          },
          select: { id: true, number: true }
        }),
        prisma.orderItem.count({
          where: {
            voidedAt: null,
            fulfillmentStatus: 'PENDING',
            order: {
              shift: { unitId },
              checkIn: { status: { not: 'OPEN' } }
            }
          }
        })
      ]);

      const totalIssues = orphanLockers.length + orphanWristbands.length + staleBarItems;

      return res.json({
        success: true,
        action,
        summary:
          totalIssues === 0
            ? 'Integridade validada: nenhuma inconsistência encontrada.'
            : `${totalIssues} inconsistência(s): ${orphanLockers.length} armário(s) órfão(s), ${orphanWristbands.length} pulseira(s) órfã(s), ${staleBarItems} item(ns) pendente(s) em comandas fechadas.`,
        details: {
          orphanLockers: orphanLockers.map((l) => l.number),
          orphanWristbands: orphanWristbands.map((w) => w.number),
          staleBarItems
        }
      });
    }

    if (action === 'fix_orphan_resources') {
      const outcome = await prisma.$transaction(async (tx) => {
        const releasedLockers = await tx.locker.updateMany({
          where: {
            unitId,
            status: 'IN_USE',
            checkIns: { none: { status: 'OPEN' } }
          },
          data: { status: 'AVAILABLE' }
        });

        const releasedWristbands = await tx.wristband.updateMany({
          where: {
            unitId,
            status: 'IN_USE',
            checkIns: { none: { status: 'OPEN' } }
          },
          data: { status: 'AVAILABLE' }
        });

        await tx.auditEvent.create({
          data: {
            unitId,
            actorId,
            action: 'DEV_FIX_ORPHAN_RESOURCES',
            entityType: 'Unit',
            entityId: unitId,
            details: {
              releasedLockers: releasedLockers.count,
              releasedWristbands: releasedWristbands.count
            }
          }
        });

        return {
          releasedLockers: releasedLockers.count,
          releasedWristbands: releasedWristbands.count
        };
      });

      if (io) {
        io.toUnit(unitId, 'lockers_updated', { source: 'dev_fix' });
      }

      return res.json({
        success: true,
        action,
        summary: `Saneamento concluído: ${outcome.releasedLockers} armário(s) e ${outcome.releasedWristbands} pulseira(s) liberados.`,
        details: outcome
      });
    }

    if (action === 'test_audit') {
      const ev = await prisma.auditEvent.create({
        data: {
          unitId,
          actorId,
          action: 'DEV_DIAGNOSTIC_TEST',
          entityType: 'System',
          entityId: unitId,
          details: { triggeredBy: req.user.name }
        }
      });

      return res.json({
        success: true,
        action,
        summary: `Evento de auditoria gravado com sucesso (#${ev.id.slice(0, 8).toUpperCase()}).`
      });
    }

    return res.status(400).json({ error: 'Ação de teste desconhecida.' });
  } catch (error) {
    console.error('Erro ao executar ferramenta DEV:', error);
    return res.status(500).json({ error: 'Erro interno ao executar teste de diagnóstico.' });
  }
};