import prisma from '../config/db.js';

export const openShift = async (req, res) => {
  try {
    const { initialBalance, posTerminal = 'Caixa Principal' } = req.body;
    const unitId = req.user.unitId;
    const userId = req.user.id;

    // Impede abrir dois turnos no mesmo terminal simultaneamente
    const existingShift = await prisma.shift.findFirst({
      where: { unitId, posTerminal, status: 'OPEN' }
    });

    if (existingShift) {
      return res.status(400).json({ error: 'Já existe um turno aberto neste caixa.' });
    }

    // ====================================================================
    // MOTOR DE UNICIDADE (Aleatoriedade Controlada)
    // ====================================================================
    let uniqueShiftId;
    let isUnique = false;

    while (!isUnique) {
      // Gera um número aleatório de 5 dígitos (entre 10000 e 99999)
      const randomNum = Math.floor(10000 + Math.random() * 90000);
      
      // Prefixo 'T' para Turno. Exemplo final: T48201
      uniqueShiftId = `T${randomNum}`;

      // Consulta o banco para garantir que a chave primária não existe
      const exists = await prisma.shift.findUnique({
        where: { id: uniqueShiftId }
      });

      if (!exists) {
        isUnique = true;
      }
    }
    // ====================================================================

    const shift = await prisma.shift.create({
      data: {
        id: uniqueShiftId, // Injeta nossa ID curta sobrescrevendo o UUID do Prisma
        unitId,
        posTerminal,
        initialBalance,
        openedById: userId,
        status: 'OPEN'
      }
    });

    // Emite evento para os outros terminais atualizarem seus painéis em tempo real
    const io = req.app.get('io');
    if (io) io.emit('shift_opened', { unitId, shiftId: shift.id });

    return res.status(201).json({ success: true, shift });
  } catch (error) {
    console.error('Erro ao abrir turno:', error);
    return res.status(500).json({ error: 'Erro interno ao abrir o turno.' });
  }
};

export const getCurrentShift = async (req, res) => {
  try {
    const shift = await prisma.shift.findFirst({
      where: { 
        openedById: req.user.id, 
        status: 'OPEN' 
      },
      include: {
        _count: {
          select: { checkInEventRecords: { where: { kind: 'OPENED' } } }
        }
      }
    });

    return res.json({ shift });
  } catch (error) {
    console.error('Erro ao buscar turno:', error);
    return res.status(500).json({ error: 'Erro interno ao buscar turno atual.' });
  }
};