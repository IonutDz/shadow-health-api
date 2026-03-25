import { FastifyRequest, FastifyReply } from 'fastify'
import prisma from '../config/db'
import { normalizeDate, formatTime } from '../utils/response'

function mapEntry(e: any) {
  return {
    id: e.id,
    bpm: e.bpm,
    time: formatTime(e.timestamp),
    context: e.context ?? 'general',
  }
}

export async function list(request: FastifyRequest, reply: FastifyReply) {
  const user = request.authUser!
  const query = request.query as { date?: string }

  if (!query.date) return reply.code(400).send({ error: 'date query parameter is required' })

  let normalizedDate: Date
  try { normalizedDate = normalizeDate(query.date) } catch {
    return reply.code(400).send({ error: 'Invalid date format' })
  }

  const logs = await prisma.heartRateLog.findMany({
    where: { dailyLog: { userId: user.id, date: normalizedDate } },
    orderBy: { timestamp: 'asc' },
  })

  return reply.send(logs.map(mapEntry))
}

export async function create(request: FastifyRequest, reply: FastifyReply) {
  const user = request.authUser!
  const body = request.body as any

  if (!body?.date || !body?.bpm) return reply.code(400).send({ error: 'date and bpm are required' })
  if (typeof body.bpm !== 'number' || body.bpm < 1) return reply.code(400).send({ error: 'bpm must be a positive number' })

  let normalizedDate: Date
  try { normalizedDate = normalizeDate(body.date) } catch {
    return reply.code(400).send({ error: 'Invalid date format' })
  }

  const entry = await prisma.$transaction(async (tx) => {
    let dailyLog = await tx.dailyLog.findUnique({
      where: { userId_date: { userId: user.id, date: normalizedDate } },
    })
    if (!dailyLog) {
      dailyLog = await tx.dailyLog.create({ data: { userId: user.id, date: normalizedDate } })
    }
    return tx.heartRateLog.create({
      data: {
        dailyLogId: dailyLog.id,
        bpm: body.bpm,
        timestamp: new Date(),
        context: body.context ?? null,
      },
    })
  })

  return reply.code(201).send(mapEntry(entry))
}

export async function batchCreate(request: FastifyRequest, reply: FastifyReply) {
  const user = request.authUser!
  const body = request.body as any

  if (!body?.date || !Array.isArray(body.entries) || body.entries.length === 0) {
    return reply.code(400).send({ error: 'date and entries[] are required' })
  }

  let normalizedDate: Date
  try { normalizedDate = normalizeDate(body.date) } catch {
    return reply.code(400).send({ error: 'Invalid date format' })
  }

  const entries = await prisma.$transaction(async (tx) => {
    let dailyLog = await tx.dailyLog.findUnique({
      where: { userId_date: { userId: user.id, date: normalizedDate } },
    })
    if (!dailyLog) {
      dailyLog = await tx.dailyLog.create({ data: { userId: user.id, date: normalizedDate } })
    }

    return Promise.all(
      body.entries.map((entry: { bpm: number; timestamp?: string; context?: string }) => {
        if (!entry.bpm || typeof entry.bpm !== 'number' || entry.bpm < 1) {
          throw new Error('Each entry must have a valid bpm')
        }
        return tx.heartRateLog.create({
          data: {
            dailyLogId: dailyLog!.id,
            bpm: entry.bpm,
            timestamp: entry.timestamp ? new Date(entry.timestamp) : new Date(),
            context: entry.context ?? null,
          },
        })
      })
    )
  })

  return reply.code(201).send({
    count: entries.length,
    entries: entries.map(mapEntry),
  })
}
