import { FastifyRequest, FastifyReply } from 'fastify'
import prisma from '../config/db'
import { normalizeDate, formatTime } from '../utils/response'

export async function list(request: FastifyRequest, reply: FastifyReply) {
  const user = request.authUser!
  const query = request.query as { date?: string }

  if (!query.date) return reply.code(400).send({ error: 'date query parameter is required' })

  let normalizedDate: Date
  try { normalizedDate = normalizeDate(query.date) } catch {
    return reply.code(400).send({ error: 'Invalid date format' })
  }

  const dailyLog = await prisma.dailyLog.findUnique({
    where: { userId_date: { userId: user.id, date: normalizedDate } },
    include: { hydrationLogs: { orderBy: { time: 'asc' } } },
  })

  return reply.send((dailyLog?.hydrationLogs ?? []).map(h => ({ ...h, time: formatTime(h.time) })))
}

export async function create(request: FastifyRequest, reply: FastifyReply) {
  const user = request.authUser!
  const body = request.body as any

  if (!body?.date || body?.amount === undefined) {
    return reply.code(400).send({ error: 'date and amount are required' })
  }

  let normalizedDate: Date
  try { normalizedDate = normalizeDate(body.date) } catch {
    return reply.code(400).send({ error: 'Invalid date format' })
  }

  const dailyLog = await prisma.dailyLog.upsert({
    where: { userId_date: { userId: user.id, date: normalizedDate } },
    create: { userId: user.id, date: normalizedDate },
    update: {},
  })

  const hydrationLog = await prisma.hydrationLog.create({
    data: {
      dailyLogId: dailyLog.id,
      amount: body.amount,
      time: body.time ? new Date(body.time) : new Date(),
    },
  })

  return reply.code(201).send({ ...hydrationLog, time: formatTime(hydrationLog.time) })
}

export async function remove(request: FastifyRequest, reply: FastifyReply) {
  const user = request.authUser!
  const { id } = request.params as { id: string }

  const hydrationLog = await prisma.hydrationLog.findUnique({
    where: { id },
    include: { dailyLog: { select: { userId: true } } },
  })
  if (!hydrationLog) return reply.code(404).send({ error: 'Hydration log not found' })
  if (hydrationLog.dailyLog.userId !== user.id) return reply.code(403).send({ error: 'Forbidden' })

  await prisma.hydrationLog.delete({ where: { id } })
  return reply.send({ deleted: true })
}
