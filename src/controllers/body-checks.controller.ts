import { FastifyRequest, FastifyReply } from 'fastify'
import prisma from '../config/db'
import { normalizeDate } from '../utils/response'

function mapBodyCheck(bc: any) {
  return {
    id: bc.id,
    date: bc.dailyLog.date,
    weight: bc.weight,
    bodyFat: bc.bodyFat,
    notes: bc.notes,
    measurements: bc.measurements.map((m: any) => ({ region: m.region, value: m.value, label: '', icon: '' })),
    photos: bc.photos,
  }
}

export async function list(request: FastifyRequest, reply: FastifyReply) {
  const user = request.authUser!
  const query = request.query as { limit?: string; from?: string; to?: string }
  const limit = Number(query.limit) || 30

  const dateFilter: any = {}
  if (query.from) dateFilter.gte = new Date(query.from)
  if (query.to) dateFilter.lte = new Date(query.to)

  const bodyChecks = await prisma.bodyCheck.findMany({
    where: {
      dailyLog: {
        userId: user.id,
        ...(query.from || query.to ? { date: dateFilter } : {}),
      },
    },
    orderBy: { dailyLog: { date: 'desc' } },
    take: limit,
    include: { dailyLog: { select: { date: true } }, measurements: true, photos: true },
  })

  return reply.send(bodyChecks.map(mapBodyCheck))
}

export async function create(request: FastifyRequest, reply: FastifyReply) {
  const user = request.authUser!
  const body = request.body as any

  if (!body?.date) return reply.code(400).send({ error: 'date is required' })

  let normalizedDate: Date
  try { normalizedDate = normalizeDate(body.date) } catch {
    return reply.code(400).send({ error: 'Invalid date format' })
  }

  const bodyCheck = await prisma.$transaction(async (tx) => {
    let dailyLog = await tx.dailyLog.findUnique({
      where: { userId_date: { userId: user.id, date: normalizedDate } },
    })
    if (!dailyLog) {
      dailyLog = await tx.dailyLog.create({ data: { userId: user.id, date: normalizedDate } })
    }

    const existing = await tx.bodyCheck.findUnique({ where: { dailyLogId: dailyLog.id } })
    if (existing) {
      return reply.code(409).send({ error: 'A body check already exists for this date' }) as any
    }

    return tx.bodyCheck.create({
      data: {
        dailyLogId: dailyLog.id,
        weight: body.weight ?? null,
        bodyFat: body.bodyFat ?? null,
        notes: body.notes ?? null,
        measurements: body.measurements?.length ? {
          create: body.measurements.map((m: any) => ({ region: m.region, value: m.value })),
        } : undefined,
      },
      include: { dailyLog: { select: { date: true } }, measurements: true, photos: true },
    })
  })

  if (!bodyCheck || !('id' in bodyCheck)) return bodyCheck

  return reply.code(201).send(mapBodyCheck(bodyCheck))
}

export async function getById(request: FastifyRequest, reply: FastifyReply) {
  const user = request.authUser!
  const { id } = request.params as { id: string }

  const bodyCheck = await prisma.bodyCheck.findUnique({
    where: { id },
    include: { dailyLog: { select: { date: true, userId: true } }, measurements: true, photos: true },
  })
  if (!bodyCheck) return reply.code(404).send({ error: 'Body check not found' })
  if (bodyCheck.dailyLog.userId !== user.id) return reply.code(403).send({ error: 'Forbidden' })

  return reply.send(mapBodyCheck(bodyCheck))
}

export async function update(request: FastifyRequest, reply: FastifyReply) {
  const user = request.authUser!
  const { id } = request.params as { id: string }
  const body = request.body as any

  const existing = await prisma.bodyCheck.findUnique({
    where: { id },
    include: { dailyLog: { select: { userId: true } } },
  })
  if (!existing) return reply.code(404).send({ error: 'Body check not found' })
  if (existing.dailyLog.userId !== user.id) return reply.code(403).send({ error: 'Forbidden' })

  const bodyCheck = await prisma.$transaction(async (tx) => {
    if (body.measurements) {
      await tx.bodyMeasurement.deleteMany({ where: { bodyCheckId: id } })
    }
    return tx.bodyCheck.update({
      where: { id },
      data: {
        weight: body.weight !== undefined ? body.weight : undefined,
        bodyFat: body.bodyFat !== undefined ? body.bodyFat : undefined,
        notes: body.notes !== undefined ? body.notes : undefined,
        measurements: body.measurements ? {
          create: body.measurements.map((m: any) => ({ region: m.region, value: m.value })),
        } : undefined,
      },
      include: { dailyLog: { select: { date: true } }, measurements: true, photos: true },
    })
  })

  return reply.send(mapBodyCheck(bodyCheck))
}

export async function remove(request: FastifyRequest, reply: FastifyReply) {
  const user = request.authUser!
  const { id } = request.params as { id: string }

  const bodyCheck = await prisma.bodyCheck.findUnique({
    where: { id },
    include: { dailyLog: { select: { userId: true } } },
  })
  if (!bodyCheck) return reply.code(404).send({ error: 'Body check not found' })
  if (bodyCheck.dailyLog.userId !== user.id) return reply.code(403).send({ error: 'Forbidden' })

  await prisma.bodyCheck.delete({ where: { id } })
  return reply.send({ success: true })
}
