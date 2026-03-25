import { FastifyRequest, FastifyReply } from 'fastify'
import prisma from '../config/db'

function mapMachine(m: any) {
  return {
    id: m.id,
    name: m.name,
    description: m.description ?? '',
    imageUrl: m.imageUrl ?? '',
    muscles: m.muscleTags.map((mt: any) => ({ name: mt.muscleGroup.name, isPrimary: mt.isPrimary })),
  }
}

async function applyMuscleTags(tx: any, machineId: string, muscleTags: Array<{ muscleGroupName: string; isPrimary: boolean }>) {
  await tx.machineMuscle.deleteMany({ where: { machineId } })
  for (const tag of muscleTags) {
    const muscleGroup = await tx.muscleGroup.upsert({
      where: { name: tag.muscleGroupName },
      update: {},
      create: { name: tag.muscleGroupName },
    })
    await tx.machineMuscle.create({
      data: { machineId, muscleGroupId: muscleGroup.id, isPrimary: tag.isPrimary },
    })
  }
}

export async function create(request: FastifyRequest, reply: FastifyReply) {
  const user = request.authUser!
  const body = request.body as any

  if (!body?.gymId) return reply.code(400).send({ error: 'gymId is required' })
  if (!body?.name?.trim()) return reply.code(400).send({ error: 'name is required' })

  const gym = await prisma.gym.findUnique({ where: { id: body.gymId } })
  if (!gym) return reply.code(404).send({ error: 'Gym not found' })
  if (gym.userId !== user.id) return reply.code(403).send({ error: 'Forbidden' })

  const machine = await prisma.$transaction(async (tx) => {
    const created = await tx.machine.create({
      data: {
        gymId: body.gymId,
        name: body.name.trim(),
        description: body.description?.trim() || null,
        imageUrl: body.imageUrl?.trim() || null,
      },
    })
    if (body.muscleTags?.length) {
      await applyMuscleTags(tx, created.id, body.muscleTags)
    }
    return tx.machine.findUnique({
      where: { id: created.id },
      include: { muscleTags: { include: { muscleGroup: true } } },
    })
  })

  return reply.code(201).send(mapMachine(machine))
}

export async function update(request: FastifyRequest, reply: FastifyReply) {
  const user = request.authUser!
  const { id } = request.params as { id: string }
  const body = request.body as any

  const machine = await prisma.machine.findUnique({ where: { id }, include: { gym: true } })
  if (!machine) return reply.code(404).send({ error: 'Machine not found' })
  if (machine.gym.userId !== user.id) return reply.code(403).send({ error: 'Forbidden' })

  const updated = await prisma.$transaction(async (tx) => {
    const data: any = {}
    if (body.name !== undefined) data.name = body.name.trim()
    if (body.description !== undefined) data.description = body.description?.trim() || null
    if (body.imageUrl !== undefined) data.imageUrl = body.imageUrl?.trim() || null

    await tx.machine.update({ where: { id }, data })

    if (body.muscleTags !== undefined) {
      await applyMuscleTags(tx, id, body.muscleTags ?? [])
    }

    return tx.machine.findUnique({
      where: { id },
      include: { muscleTags: { include: { muscleGroup: true } } },
    })
  })

  return reply.send(mapMachine(updated))
}

export async function remove(request: FastifyRequest, reply: FastifyReply) {
  const user = request.authUser!
  const { id } = request.params as { id: string }

  const machine = await prisma.machine.findUnique({ where: { id }, include: { gym: true } })
  if (!machine) return reply.code(404).send({ error: 'Machine not found' })
  if (machine.gym.userId !== user.id) return reply.code(403).send({ error: 'Forbidden' })

  await prisma.machine.delete({ where: { id } })
  return reply.send({ success: true })
}

export async function getHistory(request: FastifyRequest, reply: FastifyReply) {
  const user = request.authUser!
  const { id } = request.params as { id: string }

  const machine = await prisma.machine.findUnique({ where: { id }, include: { gym: true } })
  if (!machine) return reply.code(404).send({ error: 'Machine not found' })
  if (machine.gym.userId !== user.id) return reply.code(403).send({ error: 'Forbidden' })

  const exercises = await prisma.workoutExercise.findMany({
    where: {
      workoutSession: { userId: user.id },
      routineExercise: { machineId: id },
      sets: { some: { isCompleted: true } },
    },
    include: {
      workoutSession: { select: { id: true, name: true, startedAt: true } },
      routineExercise: { select: { name: true } },
      sets: { where: { isCompleted: true }, orderBy: { completedAt: 'desc' } },
    },
  })

  const completedSets = exercises.flatMap(ex =>
    ex.sets.map(set => ({
      id: set.id,
      date: set.completedAt ?? ex.workoutSession.startedAt,
      exerciseName: ex.name,
      routineExerciseName: ex.routineExercise?.name ?? ex.name,
      sessionId: ex.workoutSession.id,
      sessionName: ex.workoutSession.name,
      weight: set.weight,
      reps: set.reps,
      estimated1rm: set.weight && set.reps ? Number((set.weight * (1 + set.reps / 30)).toFixed(1)) : null,
    }))
  ).sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())

  const validWeight = completedSets.filter(s => typeof s.weight === 'number' && s.weight > 0)
  const validReps = completedSets.filter(s => typeof s.reps === 'number' && s.reps > 0)
  const valid1rm = completedSets.filter(s => typeof s.estimated1rm === 'number' && s.estimated1rm > 0)

  return reply.send({
    machine: { id: machine.id, name: machine.name },
    totals: {
      completedSets: completedSets.length,
      sessions: new Set(completedSets.map(s => s.sessionId)).size,
    },
    bests: {
      bestWeight: [...validWeight].sort((a, b) => (b.weight ?? 0) - (a.weight ?? 0))[0] ?? null,
      best1rm: [...valid1rm].sort((a, b) => (b.estimated1rm ?? 0) - (a.estimated1rm ?? 0))[0] ?? null,
      bestReps: [...validReps].sort((a, b) => (b.reps ?? 0) - (a.reps ?? 0))[0] ?? null,
    },
    recentSets: completedSets.slice(0, 12),
  })
}
