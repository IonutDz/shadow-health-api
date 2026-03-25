import { FastifyRequest, FastifyReply } from 'fastify'
import prisma from '../config/db'
import { mapPlanningWithState, serializePlanningModules, serializePlanningNutritionConfig } from '../utils/planning'

const PLANNING_INCLUDE = {
  gym: { select: { name: true } },
  routines: {
    orderBy: [{ weekNumber: 'asc' }, { dayOfWeek: 'asc' }, { sortOrder: 'asc' }] as any,
    include: {
      exercises: {
        orderBy: { sortOrder: 'asc' } as any,
        include: { machine: { select: { name: true } } },
      },
    },
  },
  clientState: true,
} as const

async function upsertClientState(planningId: string, modules?: unknown, nutritionConfig?: unknown) {
  const existing = await prisma.planningClientState.findUnique({ where: { planningId } })

  await prisma.planningClientState.upsert({
    where: { planningId },
    create: {
      planningId,
      enabledModulesJson: modules !== undefined ? serializePlanningModules(modules) : '{}',
      nutritionConfigJson: nutritionConfig !== undefined ? serializePlanningNutritionConfig(nutritionConfig) : '{}',
    },
    update: {
      ...(modules !== undefined ? { enabledModulesJson: serializePlanningModules(modules) } : {}),
      ...(nutritionConfig !== undefined ? { nutritionConfigJson: serializePlanningNutritionConfig(nutritionConfig) } : {}),
    },
  })
}

export async function list(request: FastifyRequest, reply: FastifyReply) {
  const user = request.authUser!

  const plannings = await prisma.planning.findMany({
    where: { userId: user.id },
    orderBy: [{ isActive: 'desc' }, { createdAt: 'desc' }],
    include: PLANNING_INCLUDE,
  })

  return reply.send(plannings.map(mapPlanningWithState))
}

export async function create(request: FastifyRequest, reply: FastifyReply) {
  const user = request.authUser!
  const body = request.body as any

  if (!body?.name?.trim()) return reply.code(400).send({ error: 'name is required' })

  const planning = await prisma.planning.create({
    data: {
      userId: user.id,
      name: body.name.trim(),
      gymId: body.gymId || null,
      weekCount: body.weekCount ?? 1,
    },
    include: PLANNING_INCLUDE,
  })

  await upsertClientState(planning.id, body.enabledModules, body.nutritionConfig)

  const fresh = await prisma.planning.findUnique({ where: { id: planning.id }, include: PLANNING_INCLUDE })
  return reply.code(201).send(mapPlanningWithState(fresh!))
}

export async function getById(request: FastifyRequest, reply: FastifyReply) {
  const user = request.authUser!
  const { id } = request.params as { id: string }

  const planning = await prisma.planning.findUnique({ where: { id }, include: PLANNING_INCLUDE })
  if (!planning) return reply.code(404).send({ error: 'Planning not found' })
  if (planning.userId !== user.id) return reply.code(403).send({ error: 'Forbidden' })

  return reply.send(mapPlanningWithState(planning))
}

export async function update(request: FastifyRequest, reply: FastifyReply) {
  const user = request.authUser!
  const { id } = request.params as { id: string }
  const body = request.body as any

  const planning = await prisma.planning.findUnique({ where: { id } })
  if (!planning) return reply.code(404).send({ error: 'Planning not found' })
  if (planning.userId !== user.id) return reply.code(403).send({ error: 'Forbidden' })

  if (body.isActive === true) {
    await prisma.planning.updateMany({
      where: { userId: user.id, id: { not: id } },
      data: { isActive: false },
    })
  }

  const data: any = {}
  if (body.name !== undefined) data.name = body.name.trim()
  if (body.gymId !== undefined) data.gymId = body.gymId || null
  if (body.weekCount !== undefined) data.weekCount = body.weekCount
  if (body.isActive !== undefined) data.isActive = body.isActive

  await prisma.planning.update({ where: { id }, data })

  if (body.enabledModules !== undefined || body.nutritionConfig !== undefined) {
    await upsertClientState(id, body.enabledModules, body.nutritionConfig)
  }

  const fresh = await prisma.planning.findUnique({ where: { id }, include: PLANNING_INCLUDE })
  return reply.send(mapPlanningWithState(fresh!))
}

export async function remove(request: FastifyRequest, reply: FastifyReply) {
  const user = request.authUser!
  const { id } = request.params as { id: string }

  const planning = await prisma.planning.findUnique({ where: { id } })
  if (!planning) return reply.code(404).send({ error: 'Planning not found' })
  if (planning.userId !== user.id) return reply.code(403).send({ error: 'Forbidden' })

  await prisma.planning.delete({ where: { id } })
  return reply.send({ success: true })
}
