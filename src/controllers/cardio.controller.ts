import { FastifyRequest, FastifyReply } from 'fastify'
import prisma from '../config/db'
import { normalizeDate, formatTime } from '../utils/response'

function mapSession(s: any) {
  return {
    id: s.id,
    type: s.type,
    steps: s.steps,
    distance: s.distance,
    calories: s.calories,
    totalMinutes: s.totalTimeMs ? Math.round(s.totalTimeMs / 60000) : null,
    avgHeartRate: s.avgHeartRate,
    maxHeartRate: s.maxHeartRate,
    time: formatTime(s.startedAt),
    notes: s.notes ?? '',
  }
}

export async function list(request: FastifyRequest, reply: FastifyReply) {
  const user = request.authUser!
  const query = request.query as { limit?: string; date?: string; from?: string; to?: string }
  const limit = Number(query.limit) || 20

  const dateFilter: any = {}
  if (query.date) {
    const d = new Date(query.date)
    const start = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()))
    const end = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate() + 1))
    dateFilter.gte = start
    dateFilter.lt = end
  } else {
    if (query.from) dateFilter.gte = new Date(query.from)
    if (query.to) dateFilter.lte = new Date(query.to)
  }

  const sessions = await prisma.cardioSession.findMany({
    where: {
      dailyLog: {
        userId: user.id,
        ...(Object.keys(dateFilter).length ? { date: dateFilter } : {}),
      },
    },
    orderBy: { startedAt: 'desc' },
    take: limit,
    include: { dailyLog: { select: { date: true } } },
  })

  return reply.send(sessions.map(mapSession))
}

export async function create(request: FastifyRequest, reply: FastifyReply) {
  const user = request.authUser!
  const body = request.body as any

  if (!body?.date || !body?.type) return reply.code(400).send({ error: 'date and type are required' })

  let normalizedDate: Date
  try { normalizedDate = normalizeDate(body.date) } catch {
    return reply.code(400).send({ error: 'Invalid date format' })
  }

  const session = await prisma.$transaction(async (tx) => {
    let dailyLog = await tx.dailyLog.findUnique({
      where: { userId_date: { userId: user.id, date: normalizedDate } },
    })
    if (!dailyLog) {
      dailyLog = await tx.dailyLog.create({ data: { userId: user.id, date: normalizedDate } })
    }

    return tx.cardioSession.create({
      data: {
        dailyLogId: dailyLog.id,
        type: body.type,
        steps: body.steps ?? null,
        distance: body.distance ?? null,
        calories: body.calories ?? null,
        startedAt: body.startedAt ? new Date(body.startedAt) : new Date(),
        finishedAt: body.finishedAt ? new Date(body.finishedAt) : null,
        totalTimeMs: body.totalTimeMs ?? null,
        avgHeartRate: body.avgHeartRate ?? null,
        maxHeartRate: body.maxHeartRate ?? null,
        notes: body.notes ?? null,
      },
      include: { dailyLog: { select: { date: true } } },
    })
  })

  return reply.code(201).send(mapSession(session))
}

export async function update(request: FastifyRequest, reply: FastifyReply) {
  const user = request.authUser!
  const { id } = request.params as { id: string }
  const body = request.body as any

  const existing = await prisma.cardioSession.findUnique({
    where: { id },
    include: { dailyLog: { select: { userId: true } } },
  })
  if (!existing) return reply.code(404).send({ error: 'Cardio session not found' })
  if (existing.dailyLog.userId !== user.id) return reply.code(403).send({ error: 'Forbidden' })

  const session = await prisma.cardioSession.update({
    where: { id },
    data: {
      type: body.type !== undefined ? body.type : undefined,
      steps: body.steps !== undefined ? body.steps : undefined,
      distance: body.distance !== undefined ? body.distance : undefined,
      calories: body.calories !== undefined ? body.calories : undefined,
      startedAt: body.startedAt ? new Date(body.startedAt) : undefined,
      finishedAt: body.finishedAt !== undefined ? (body.finishedAt ? new Date(body.finishedAt) : null) : undefined,
      totalTimeMs: body.totalTimeMs !== undefined ? body.totalTimeMs : undefined,
      avgHeartRate: body.avgHeartRate !== undefined ? body.avgHeartRate : undefined,
      maxHeartRate: body.maxHeartRate !== undefined ? body.maxHeartRate : undefined,
      notes: body.notes !== undefined ? body.notes : undefined,
    },
    include: { dailyLog: { select: { date: true } } },
  })

  return reply.send(mapSession(session))
}

export async function remove(request: FastifyRequest, reply: FastifyReply) {
  const user = request.authUser!
  const { id } = request.params as { id: string }

  const session = await prisma.cardioSession.findUnique({
    where: { id },
    include: { dailyLog: { select: { userId: true } } },
  })
  if (!session) return reply.code(404).send({ error: 'Cardio session not found' })
  if (session.dailyLog.userId !== user.id) return reply.code(403).send({ error: 'Forbidden' })

  await prisma.cardioSession.delete({ where: { id } })
  return reply.send({ success: true })
}
