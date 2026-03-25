import { FastifyRequest, FastifyReply } from 'fastify'
import prisma from '../config/db'
import { normalizeDate } from '../utils/response'

const FULL_INCLUDE = {
  meals: true,
  hydrationLogs: true,
  supplementLogs: { include: { supplement: true } },
  workoutSessions: { include: { exercises: { include: { sets: true } } } },
  bodyCheck: { include: { measurements: true, photos: true } },
  cardioSessions: true,
  heartRateLogs: true,
  sleepLog: true,
} as const

export async function list(request: FastifyRequest, reply: FastifyReply) {
  const user = request.authUser!
  const query = request.query as { from?: string; to?: string; limit?: string }
  const limit = Number(query.limit) || 30

  const where: any = { userId: user.id }
  if (query.from || query.to) {
    const dateFilter: any = {}
    if (query.from) dateFilter.gte = new Date(query.from)
    if (query.to) dateFilter.lte = new Date(query.to)
    where.date = dateFilter
  }

  const dailyLogs = await prisma.dailyLog.findMany({
    where,
    orderBy: { date: 'desc' },
    take: limit,
    include: {
      _count: {
        select: {
          meals: true, hydrationLogs: true, supplementLogs: true,
          workoutSessions: true, cardioSessions: true, heartRateLogs: true,
        },
      },
    },
  })

  return reply.send(dailyLogs)
}

export async function getOrCreate(request: FastifyRequest, reply: FastifyReply) {
  const user = request.authUser!
  const body = request.body as { date?: string }

  if (!body?.date) return reply.code(400).send({ error: 'date is required' })

  let normalizedDate: Date
  try {
    normalizedDate = normalizeDate(body.date)
  } catch {
    return reply.code(400).send({ error: 'Invalid date format' })
  }

  const existing = await prisma.dailyLog.findFirst({
    where: { userId: user.id, date: normalizedDate },
    include: FULL_INCLUDE,
  })

  if (existing) return reply.send(existing)

  const dailyLog = await prisma.dailyLog.create({
    data: { userId: user.id, date: normalizedDate },
    include: FULL_INCLUDE,
  })

  return reply.code(201).send(dailyLog)
}

export async function getById(request: FastifyRequest, reply: FastifyReply) {
  const user = request.authUser!
  const { id } = request.params as { id: string }

  const dailyLog = await prisma.dailyLog.findUnique({
    where: { id },
    include: FULL_INCLUDE,
  })

  if (!dailyLog) return reply.code(404).send({ error: 'Daily log not found' })
  if (dailyLog.userId !== user.id) return reply.code(403).send({ error: 'Forbidden' })

  return reply.send(dailyLog)
}
