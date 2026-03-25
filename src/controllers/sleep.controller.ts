import { FastifyRequest, FastifyReply } from 'fastify'
import prisma from '../config/db'
import { normalizeDate } from '../utils/response'

function mapSleep(s: any) {
  return {
    id: s.id,
    date: s.dailyLog.date.toISOString().slice(0, 10),
    sleepStart: s.sleepStart ? new Date(s.sleepStart).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit', hour12: false }) : null,
    sleepEnd: s.sleepEnd ? new Date(s.sleepEnd).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit', hour12: false }) : null,
    totalMinutes: s.totalMinutes ?? 0,
    deepMinutes: s.deepMinutes ?? 0,
    lightMinutes: s.lightMinutes ?? 0,
    remMinutes: s.remMinutes ?? 0,
    awakeMinutes: s.awakeMinutes ?? 0,
    quality: s.quality ?? 0,
    avgHeartRate: s.avgHeartRate,
    minHeartRate: s.minHeartRate,
    notes: s.notes ?? '',
  }
}

export async function list(request: FastifyRequest, reply: FastifyReply) {
  const user = request.authUser!
  const query = request.query as { limit?: string; from?: string; to?: string }
  const limit = Number(query.limit) || 14

  const dateFilter: any = {}
  if (query.from) dateFilter.gte = new Date(query.from)
  if (query.to) dateFilter.lte = new Date(query.to)

  const sleepLogs = await prisma.sleepLog.findMany({
    where: {
      dailyLog: {
        userId: user.id,
        ...(query.from || query.to ? { date: dateFilter } : {}),
      },
    },
    orderBy: { dailyLog: { date: 'desc' } },
    take: limit,
    include: { dailyLog: { select: { date: true } } },
  })

  return reply.send(sleepLogs.map(mapSleep))
}

export async function create(request: FastifyRequest, reply: FastifyReply) {
  const user = request.authUser!
  const body = request.body as any

  if (!body?.date) return reply.code(400).send({ error: 'date is required' })

  let normalizedDate: Date
  try { normalizedDate = normalizeDate(body.date) } catch {
    return reply.code(400).send({ error: 'Invalid date format' })
  }

  const sleepLog = await prisma.$transaction(async (tx) => {
    let dailyLog = await tx.dailyLog.findUnique({
      where: { userId_date: { userId: user.id, date: normalizedDate } },
    })
    if (!dailyLog) {
      dailyLog = await tx.dailyLog.create({ data: { userId: user.id, date: normalizedDate } })
    }

    const sleepData = {
      sleepStart: body.sleepStart ? new Date(body.sleepStart) : null,
      sleepEnd: body.sleepEnd ? new Date(body.sleepEnd) : null,
      totalMinutes: body.totalMinutes ?? null,
      deepMinutes: body.deepMinutes ?? null,
      lightMinutes: body.lightMinutes ?? null,
      remMinutes: body.remMinutes ?? null,
      awakeMinutes: body.awakeMinutes ?? null,
      quality: body.quality ?? null,
      avgHeartRate: body.avgHeartRate ?? null,
      minHeartRate: body.minHeartRate ?? null,
      notes: body.notes ?? null,
    }

    return tx.sleepLog.upsert({
      where: { dailyLogId: dailyLog.id },
      update: sleepData,
      create: { dailyLogId: dailyLog.id, ...sleepData },
      include: { dailyLog: { select: { date: true } } },
    })
  })

  return reply.send(mapSleep(sleepLog))
}

export async function remove(request: FastifyRequest, reply: FastifyReply) {
  const user = request.authUser!
  const { id } = request.params as { id: string }

  const sleepLog = await prisma.sleepLog.findUnique({
    where: { id },
    include: { dailyLog: { select: { userId: true } } },
  })
  if (!sleepLog) return reply.code(404).send({ error: 'Sleep log not found' })
  if (sleepLog.dailyLog.userId !== user.id) return reply.code(403).send({ error: 'Forbidden' })

  await prisma.sleepLog.delete({ where: { id } })
  return reply.send({ success: true })
}
