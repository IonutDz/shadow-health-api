import { FastifyRequest, FastifyReply } from 'fastify'
import prisma from '../config/db'

export async function create(request: FastifyRequest, reply: FastifyReply) {
  const user = request.authUser!
  const body = request.body as any

  if (!body?.planningId) return reply.code(400).send({ error: 'planningId is required' })
  if (!body?.name?.trim()) return reply.code(400).send({ error: 'name is required' })

  const planning = await prisma.planning.findUnique({ where: { id: body.planningId } })
  if (!planning) return reply.code(404).send({ error: 'Planning not found' })
  if (planning.userId !== user.id) return reply.code(403).send({ error: 'Forbidden' })

  const routine = await prisma.routine.create({
    data: {
      planningId: body.planningId,
      name: body.name.trim(),
      dayOfWeek: body.dayOfWeek ?? 0,
      weekNumber: body.weekNumber ?? 1,
      sortOrder: body.sortOrder ?? 0,
    },
    include: {
      exercises: { orderBy: { sortOrder: 'asc' }, include: { machine: { select: { name: true } } } },
    },
  })

  return reply.code(201).send(routine)
}

export async function update(request: FastifyRequest, reply: FastifyReply) {
  const user = request.authUser!
  const { id } = request.params as { id: string }
  const body = request.body as any

  const routine = await prisma.routine.findUnique({
    where: { id },
    include: { planning: { select: { userId: true } } },
  })
  if (!routine) return reply.code(404).send({ error: 'Routine not found' })
  if (routine.planning.userId !== user.id) return reply.code(403).send({ error: 'Forbidden' })

  const data: any = {}
  if (body.name !== undefined) data.name = body.name.trim()
  if (body.dayOfWeek !== undefined) data.dayOfWeek = body.dayOfWeek
  if (body.weekNumber !== undefined) data.weekNumber = body.weekNumber
  if (body.sortOrder !== undefined) data.sortOrder = body.sortOrder

  const updated = await prisma.routine.update({
    where: { id },
    data,
    include: {
      exercises: { orderBy: { sortOrder: 'asc' }, include: { machine: { select: { name: true } } } },
    },
  })

  return reply.send(updated)
}

export async function remove(request: FastifyRequest, reply: FastifyReply) {
  const user = request.authUser!
  const { id } = request.params as { id: string }

  const routine = await prisma.routine.findUnique({
    where: { id },
    include: { planning: { select: { userId: true } } },
  })
  if (!routine) return reply.code(404).send({ error: 'Routine not found' })
  if (routine.planning.userId !== user.id) return reply.code(403).send({ error: 'Forbidden' })

  await prisma.routine.delete({ where: { id } })
  return reply.send({ success: true })
}

export async function addExercise(request: FastifyRequest, reply: FastifyReply) {
  const user = request.authUser!
  const { id: routineId } = request.params as { id: string }
  const body = request.body as any

  const routine = await prisma.routine.findUnique({
    where: { id: routineId },
    include: { planning: { select: { userId: true } } },
  })
  if (!routine) return reply.code(404).send({ error: 'Routine not found' })
  if (routine.planning.userId !== user.id) return reply.code(403).send({ error: 'Forbidden' })
  if (!body?.name?.trim()) return reply.code(400).send({ error: 'name is required' })

  const lastExercise = await prisma.routineExercise.findFirst({
    where: { routineId },
    orderBy: { sortOrder: 'desc' },
    select: { sortOrder: true },
  })
  const nextSortOrder = (lastExercise?.sortOrder ?? -1) + 1

  const exercise = await prisma.routineExercise.create({
    data: {
      routineId,
      name: body.name.trim(),
      machineId: body.machineId || null,
      defaultSets: body.defaultSets ?? 3,
      defaultReps: body.defaultReps ?? null,
      defaultWeight: body.defaultWeight ?? null,
      defaultRestTime: body.defaultRestTime ?? 60,
      sortOrder: nextSortOrder,
      notes: body.notes?.trim() || null,
    },
    include: { machine: { select: { name: true } } },
  })

  return reply.code(201).send(exercise)
}

export async function reorderExercises(request: FastifyRequest, reply: FastifyReply) {
  const user = request.authUser!
  const { id: routineId } = request.params as { id: string }
  const body = request.body as any

  const routine = await prisma.routine.findUnique({
    where: { id: routineId },
    include: { planning: { select: { userId: true } } },
  })
  if (!routine) return reply.code(404).send({ error: 'Routine not found' })
  if (routine.planning.userId !== user.id) return reply.code(403).send({ error: 'Forbidden' })
  if (!Array.isArray(body?.exercises)) return reply.code(400).send({ error: 'exercises array is required' })

  await prisma.$transaction(
    body.exercises.map((ex: { id: string; sortOrder: number }) =>
      prisma.routineExercise.update({ where: { id: ex.id }, data: { sortOrder: ex.sortOrder } })
    )
  )

  const exercises = await prisma.routineExercise.findMany({
    where: { routineId },
    orderBy: { sortOrder: 'asc' },
    include: { machine: { select: { name: true } } },
  })

  return reply.send(exercises)
}

export async function updateExercise(request: FastifyRequest, reply: FastifyReply) {
  const user = request.authUser!
  const { id: routineId, exerciseId } = request.params as { id: string; exerciseId: string }
  const body = request.body as any

  const exercise = await prisma.routineExercise.findUnique({
    where: { id: exerciseId },
    include: { routine: { include: { planning: { select: { userId: true } } } } },
  })
  if (!exercise) return reply.code(404).send({ error: 'Exercise not found' })
  if (exercise.routine.planning.userId !== user.id) return reply.code(403).send({ error: 'Forbidden' })
  if (exercise.routineId !== routineId) return reply.code(400).send({ error: 'Exercise does not belong to this routine' })

  const data: any = {}
  if (body.name !== undefined) data.name = body.name.trim()
  if (body.machineId !== undefined) data.machineId = body.machineId || null
  if (body.defaultSets !== undefined) data.defaultSets = body.defaultSets
  if (body.defaultReps !== undefined) data.defaultReps = body.defaultReps
  if (body.defaultWeight !== undefined) data.defaultWeight = body.defaultWeight
  if (body.defaultRestTime !== undefined) data.defaultRestTime = body.defaultRestTime
  if (body.notes !== undefined) data.notes = body.notes?.trim() || null

  const updated = await prisma.routineExercise.update({
    where: { id: exerciseId },
    data,
    include: { machine: { select: { name: true } } },
  })

  return reply.send(updated)
}

export async function deleteExercise(request: FastifyRequest, reply: FastifyReply) {
  const user = request.authUser!
  const { id: routineId, exerciseId } = request.params as { id: string; exerciseId: string }

  const exercise = await prisma.routineExercise.findUnique({
    where: { id: exerciseId },
    include: { routine: { include: { planning: { select: { userId: true } } } } },
  })
  if (!exercise) return reply.code(404).send({ error: 'Exercise not found' })
  if (exercise.routine.planning.userId !== user.id) return reply.code(403).send({ error: 'Forbidden' })
  if (exercise.routineId !== routineId) return reply.code(400).send({ error: 'Exercise does not belong to this routine' })

  await prisma.routineExercise.delete({ where: { id: exerciseId } })
  return reply.send({ success: true })
}
