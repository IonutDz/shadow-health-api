import { FastifyRequest, FastifyReply } from 'fastify'
import prisma from '../config/db'
import { normalizeDate, formatTime } from '../utils/response'

function parseTimeToDate(raw: string, day: Date): Date {
  const m = raw.match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?$/)
  if (m) {
    const d = new Date(day)
    d.setUTCHours(Number(m[1]), Number(m[2]), m[3] ? Number(m[3]) : 0, 0)
    return d
  }
  const parsed = new Date(raw)
  return isNaN(parsed.getTime()) ? new Date() : parsed
}

function mapMeal(m: any) {
  return { ...m, time: formatTime(m.time) }
}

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
    include: { meals: { orderBy: { time: 'asc' } } },
  })

  return reply.send((dailyLog?.meals ?? []).map(mapMeal))
}

export async function create(request: FastifyRequest, reply: FastifyReply) {
  const user = request.authUser!
  const body = request.body as any

  if (!body?.date || !body?.name) return reply.code(400).send({ error: 'date and name are required' })

  let normalizedDate: Date
  try { normalizedDate = normalizeDate(body.date) } catch {
    return reply.code(400).send({ error: 'Invalid date format' })
  }

  const dailyLog = await prisma.dailyLog.upsert({
    where: { userId_date: { userId: user.id, date: normalizedDate } },
    create: { userId: user.id, date: normalizedDate },
    update: {},
  })

  const meal = await prisma.meal.create({
    data: {
      dailyLogId: dailyLog.id,
      name: body.name,
      type: body.type ?? 'almuerzo',
      time: body.time ? parseTimeToDate(body.time, normalizedDate) : new Date(),
      calories: body.calories ?? null,
      protein: body.protein ?? null,
      carbs: body.carbs ?? null,
      fat: body.fat ?? null,
      imageUrl: body.imageUrl ?? null,
      notes: body.notes ?? null,
    },
  })

  return reply.code(201).send(mapMeal(meal))
}

export async function update(request: FastifyRequest, reply: FastifyReply) {
  const user = request.authUser!
  const { id } = request.params as { id: string }
  const body = request.body as any

  const meal = await prisma.meal.findUnique({
    where: { id },
    include: { dailyLog: { select: { userId: true } } },
  })
  if (!meal) return reply.code(404).send({ error: 'Meal not found' })
  if (meal.dailyLog.userId !== user.id) return reply.code(403).send({ error: 'Forbidden' })

  const updated = await prisma.meal.update({
    where: { id },
    data: {
      ...(body.name !== undefined && { name: body.name }),
      ...(body.time !== undefined && { time: new Date(body.time) }),
      ...(body.calories !== undefined && { calories: body.calories }),
      ...(body.protein !== undefined && { protein: body.protein }),
      ...(body.carbs !== undefined && { carbs: body.carbs }),
      ...(body.fat !== undefined && { fat: body.fat }),
      ...(body.imageUrl !== undefined && { imageUrl: body.imageUrl }),
      ...(body.notes !== undefined && { notes: body.notes }),
    },
  })

  return reply.send(mapMeal(updated))
}

export async function remove(request: FastifyRequest, reply: FastifyReply) {
  const user = request.authUser!
  const { id } = request.params as { id: string }

  const meal = await prisma.meal.findUnique({
    where: { id },
    include: { dailyLog: { select: { userId: true } } },
  })
  if (!meal) return reply.code(404).send({ error: 'Meal not found' })
  if (meal.dailyLog.userId !== user.id) return reply.code(403).send({ error: 'Forbidden' })

  await prisma.meal.delete({ where: { id } })
  return reply.send({ deleted: true })
}
