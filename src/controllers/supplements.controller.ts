import { FastifyRequest, FastifyReply } from 'fastify'
import prisma from '../config/db'
import { normalizeDate } from '../utils/response'

export async function list(request: FastifyRequest, reply: FastifyReply) {
  const user = request.authUser!
  const supplements = await prisma.supplement.findMany({
    where: { userId: user.id },
    orderBy: { name: 'asc' },
    include: { _count: { select: { logs: { where: { taken: true } } } } },
  })
  return reply.send(supplements)
}

export async function create(request: FastifyRequest, reply: FastifyReply) {
  const user = request.authUser!
  const body = request.body as any

  if (!body?.name) return reply.code(400).send({ error: 'name is required' })

  const supplement = await prisma.supplement.create({
    data: {
      userId: user.id,
      name: body.name,
      dosage: body.dosage ?? null,
      schedule: body.schedule ?? null,
      frequency: body.frequency ?? 'mensual',
    },
  })

  return reply.code(201).send(supplement)
}

export async function update(request: FastifyRequest, reply: FastifyReply) {
  const user = request.authUser!
  const { id } = request.params as { id: string }
  const body = request.body as any

  const supplement = await prisma.supplement.findUnique({ where: { id } })
  if (!supplement) return reply.code(404).send({ error: 'Supplement not found' })
  if (supplement.userId !== user.id) return reply.code(403).send({ error: 'Forbidden' })

  const updated = await prisma.supplement.update({
    where: { id },
    data: {
      ...(body.name !== undefined && { name: body.name }),
      ...(body.dosage !== undefined && { dosage: body.dosage }),
      ...(body.schedule !== undefined && { schedule: body.schedule }),
      ...(body.frequency !== undefined && { frequency: body.frequency }),
      ...(body.isActive !== undefined && { isActive: body.isActive }),
    },
  })

  return reply.send(updated)
}

export async function remove(request: FastifyRequest, reply: FastifyReply) {
  const user = request.authUser!
  const { id } = request.params as { id: string }

  const supplement = await prisma.supplement.findUnique({ where: { id } })
  if (!supplement) return reply.code(404).send({ error: 'Supplement not found' })
  if (supplement.userId !== user.id) return reply.code(403).send({ error: 'Forbidden' })

  await prisma.supplement.delete({ where: { id } })
  return reply.send({ deleted: true })
}

export async function logSupplement(request: FastifyRequest, reply: FastifyReply) {
  const user = request.authUser!
  const { id: supplementId } = request.params as { id: string }
  const body = request.body as any

  if (!body?.date || body?.taken === undefined) {
    return reply.code(400).send({ error: 'date and taken are required' })
  }

  const supplement = await prisma.supplement.findUnique({ where: { id: supplementId } })
  if (!supplement) return reply.code(404).send({ error: 'Supplement not found' })
  if (supplement.userId !== user.id) return reply.code(403).send({ error: 'Forbidden' })

  let normalizedDate: Date
  try { normalizedDate = normalizeDate(body.date) } catch {
    return reply.code(400).send({ error: 'Invalid date format' })
  }

  const dailyLog = await prisma.dailyLog.upsert({
    where: { userId_date: { userId: user.id, date: normalizedDate } },
    create: { userId: user.id, date: normalizedDate },
    update: {},
  })

  const supplementLog = await prisma.supplementLog.upsert({
    where: { dailyLogId_supplementId: { dailyLogId: dailyLog.id, supplementId } },
    create: { dailyLogId: dailyLog.id, supplementId, taken: body.taken, takenAt: body.taken ? new Date() : null },
    update: { taken: body.taken, takenAt: body.taken ? new Date() : null },
  })

  return reply.send(supplementLog)
}

export async function getSupplementLogs(request: FastifyRequest, reply: FastifyReply) {
  const user = request.authUser!
  const { id: supplementId } = request.params as { id: string }
  const query = request.query as { from?: string; to?: string }

  if (!query.from || !query.to) {
    return reply.code(400).send({ error: 'from and to query parameters are required' })
  }

  const supplement = await prisma.supplement.findUnique({ where: { id: supplementId } })
  if (!supplement) return reply.code(404).send({ error: 'Supplement not found' })
  if (supplement.userId !== user.id) return reply.code(403).send({ error: 'Forbidden' })

  const logs = await prisma.supplementLog.findMany({
    where: {
      supplementId,
      dailyLog: { userId: user.id, date: { gte: new Date(query.from), lte: new Date(query.to) } },
    },
    include: { dailyLog: { select: { date: true } } },
    orderBy: { dailyLog: { date: 'asc' } },
  })

  return reply.send(logs)
}

export async function listLogs(request: FastifyRequest, reply: FastifyReply) {
  const user = request.authUser!
  const query = request.query as { date?: string }
  const date = query.date ?? new Date().toISOString().slice(0, 10)

  const dayStart = new Date(date + 'T00:00:00.000Z')
  const dayEnd = new Date(date + 'T23:59:59.999Z')

  const dailyLog = await prisma.dailyLog.findFirst({
    where: { userId: user.id, date: { gte: dayStart, lte: dayEnd } },
  })

  if (!dailyLog) return reply.send([])

  const logs = await prisma.supplementLog.findMany({
    where: { dailyLogId: dailyLog.id },
    orderBy: { createdAt: 'asc' },
  })

  return reply.send(logs.map(l => ({
    supplementId: l.supplementId,
    taken: l.taken,
    takenAt: l.takenAt?.toISOString() ?? null,
  })))
}
