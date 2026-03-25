import { FastifyRequest, FastifyReply } from 'fastify'
import prisma from '../config/db'

export async function list(request: FastifyRequest, reply: FastifyReply) {
  const user = request.authUser!
  const query = request.query as { limit?: string; from?: string; to?: string }
  const limit = Number(query.limit) || 20

  const where: any = { userId: user.id }
  if (query.from || query.to) {
    where.startedAt = {
      ...(query.from ? { gte: new Date(query.from) } : {}),
      ...(query.to ? { lte: new Date(query.to) } : {}),
    }
  }

  const sessions = await prisma.workoutSession.findMany({
    where,
    take: limit,
    orderBy: { startedAt: 'desc' },
    include: {
      _count: { select: { exercises: true } },
      exercises: { select: { _count: { select: { sets: { where: { isCompleted: true } } } } } },
    },
  })

  return reply.send(sessions.map(session => {
    const completedSets = session.exercises.reduce((sum, ex) => sum + ex._count.sets, 0)
    const { exercises: _ex, ...rest } = session
    return { ...rest, completedSets }
  }))
}

export async function create(request: FastifyRequest, reply: FastifyReply) {
  const user = request.authUser!
  const body = request.body as any

  if (!body?.name) return reply.code(400).send({ error: 'Missing workout name' })

  const targetDate = body.date ? new Date(body.date) : new Date()
  const dateOnly = new Date(Date.UTC(targetDate.getFullYear(), targetDate.getMonth(), targetDate.getDate()))

  let dailyLog = await prisma.dailyLog.findUnique({
    where: { userId_date: { userId: user.id, date: dateOnly } },
  })
  if (!dailyLog) {
    dailyLog = await prisma.dailyLog.create({ data: { userId: user.id, date: dateOnly } })
  }

  let routineExercises: any[] = []
  if (body.routineId) {
    const routine = await prisma.routine.findUnique({
      where: { id: body.routineId },
      include: { exercises: { orderBy: { sortOrder: 'asc' } } },
    })
    if (!routine) return reply.code(404).send({ error: 'Routine not found' })
    routineExercises = routine.exercises
  }

  const session = await prisma.workoutSession.create({
    data: {
      userId: user.id,
      dailyLogId: dailyLog.id,
      routineId: body.routineId || null,
      name: body.name,
      exercises: routineExercises.length > 0 ? {
        create: routineExercises.map(ex => ({
          routineExerciseId: ex.id,
          name: ex.name,
          sortOrder: ex.sortOrder,
          restTime: ex.defaultRestTime,
          sets: {
            create: Array.from({ length: ex.defaultSets }, (_, i) => ({
              setNumber: i + 1,
              weight: ex.defaultWeight,
              reps: null,
              isCompleted: false,
            })),
          },
        })),
      } : undefined,
    },
    include: {
      exercises: {
        orderBy: { sortOrder: 'asc' },
        include: {
          sets: { orderBy: { setNumber: 'asc' } },
          routineExercise: {
            include: { machine: { include: { muscleTags: { include: { muscleGroup: true } } } } }
          },
        },
      },
    },
  })

  return reply.code(201).send(session)
}

export async function getById(request: FastifyRequest, reply: FastifyReply) {
  const user = request.authUser!
  const { id } = request.params as { id: string }

  const session = await prisma.workoutSession.findUnique({
    where: { id },
    include: {
      routine: { select: { name: true } },
      exercises: {
        orderBy: { sortOrder: 'asc' },
        include: {
          sets: { orderBy: { setNumber: 'asc' } },
          routineExercise: {
            include: { machine: { include: { muscleTags: { include: { muscleGroup: true } } } } }
          },
        },
      },
    },
  })

  if (!session) return reply.code(404).send({ error: 'Workout not found' })
  if (session.userId !== user.id) return reply.code(403).send({ error: 'Forbidden' })

  return reply.send(session)
}

export async function update(request: FastifyRequest, reply: FastifyReply) {
  const user = request.authUser!
  const { id } = request.params as { id: string }
  const body = request.body as any

  const session = await prisma.workoutSession.findUnique({ where: { id } })
  if (!session) return reply.code(404).send({ error: 'Workout not found' })
  if (session.userId !== user.id) return reply.code(403).send({ error: 'Forbidden' })

  const data: any = {}
  if (body.finishedAt !== undefined) data.finishedAt = new Date(body.finishedAt)
  if (body.totalTimeMs !== undefined) data.totalTimeMs = body.totalTimeMs
  if (body.notes !== undefined) data.notes = body.notes

  const updated = await prisma.workoutSession.update({ where: { id }, data })
  return reply.send(updated)
}

export async function remove(request: FastifyRequest, reply: FastifyReply) {
  const user = request.authUser!
  const { id } = request.params as { id: string }

  const session = await prisma.workoutSession.findUnique({ where: { id } })
  if (!session) return reply.code(404).send({ error: 'Workout not found' })
  if (session.userId !== user.id) return reply.code(403).send({ error: 'Forbidden' })

  await prisma.workoutSession.delete({ where: { id } })
  return reply.send({ success: true })
}

export async function addExercise(request: FastifyRequest, reply: FastifyReply) {
  const user = request.authUser!
  const { id } = request.params as { id: string }
  const body = request.body as any

  const session = await prisma.workoutSession.findUnique({
    where: { id },
    include: { exercises: { select: { sortOrder: true }, orderBy: { sortOrder: 'desc' }, take: 1 } },
  })
  if (!session) return reply.code(404).send({ error: 'Workout not found' })
  if (session.userId !== user.id) return reply.code(403).send({ error: 'Forbidden' })
  if (!body?.name) return reply.code(400).send({ error: 'Missing exercise name' })

  const nextSortOrder = session.exercises.length > 0 ? session.exercises[0].sortOrder + 1 : 0
  const setCount = body.sets ?? 4

  const exercise = await prisma.workoutExercise.create({
    data: {
      workoutSessionId: id,
      name: body.name,
      sortOrder: nextSortOrder,
      restTime: body.restTime ?? 90,
      sets: {
        create: Array.from({ length: setCount }, (_, i) => ({
          setNumber: i + 1,
          isCompleted: false,
        })),
      },
    },
    include: { sets: { orderBy: { setNumber: 'asc' } } },
  })

  return reply.code(201).send(exercise)
}

export async function deleteExercise(request: FastifyRequest, reply: FastifyReply) {
  const user = request.authUser!
  const { id, exerciseId } = request.params as { id: string; exerciseId: string }

  const session = await prisma.workoutSession.findUnique({ where: { id } })
  if (!session) return reply.code(404).send({ error: 'Workout not found' })
  if (session.userId !== user.id) return reply.code(403).send({ error: 'Forbidden' })

  const exercise = await prisma.workoutExercise.findUnique({ where: { id: exerciseId } })
  if (!exercise) return reply.code(404).send({ error: 'Exercise not found' })
  if (exercise.workoutSessionId !== id) return reply.code(403).send({ error: 'Exercise does not belong to this workout' })

  await prisma.workoutExercise.delete({ where: { id: exerciseId } })
  return reply.send({ success: true })
}

export async function addSet(request: FastifyRequest, reply: FastifyReply) {
  const user = request.authUser!
  const { id, exerciseId } = request.params as { id: string; exerciseId: string }

  const session = await prisma.workoutSession.findUnique({ where: { id } })
  if (!session) return reply.code(404).send({ error: 'Workout not found' })
  if (session.userId !== user.id) return reply.code(403).send({ error: 'Forbidden' })

  const exercise = await prisma.workoutExercise.findUnique({
    where: { id: exerciseId },
    include: { sets: { select: { setNumber: true }, orderBy: { setNumber: 'desc' }, take: 1 } },
  })
  if (!exercise) return reply.code(404).send({ error: 'Exercise not found' })
  if (exercise.workoutSessionId !== id) return reply.code(403).send({ error: 'Exercise does not belong to this workout' })

  const nextSetNumber = exercise.sets.length > 0 ? exercise.sets[0].setNumber + 1 : 1
  const newSet = await prisma.workoutSet.create({
    data: { workoutExerciseId: exerciseId, setNumber: nextSetNumber, isCompleted: false },
  })

  return reply.code(201).send(newSet)
}

export async function updateSet(request: FastifyRequest, reply: FastifyReply) {
  const user = request.authUser!
  const { id, setId } = request.params as { id: string; setId: string }
  const body = request.body as any

  const session = await prisma.workoutSession.findUnique({ where: { id } })
  if (!session) return reply.code(404).send({ error: 'Workout not found' })
  if (session.userId !== user.id) return reply.code(403).send({ error: 'Forbidden' })

  const existingSet = await prisma.workoutSet.findUnique({
    where: { id: setId },
    include: { workoutExercise: true },
  })
  if (!existingSet) return reply.code(404).send({ error: 'Set not found' })
  if (existingSet.workoutExercise.workoutSessionId !== id) return reply.code(403).send({ error: 'Set does not belong to this workout' })

  const data: any = {}
  if (body.weight !== undefined) data.weight = body.weight
  if (body.reps !== undefined) data.reps = body.reps
  if (body.isCompleted !== undefined) {
    data.isCompleted = body.isCompleted
    if (body.isCompleted) data.completedAt = new Date()
  }
  if (body.rpe !== undefined) data.rpe = body.rpe
  if (body.notes !== undefined) data.notes = body.notes
  if (body.avgHeartRate !== undefined) data.avgHeartRate = body.avgHeartRate
  if (body.maxHeartRate !== undefined) data.maxHeartRate = body.maxHeartRate
  if (body.restAvgHeartRate !== undefined) data.restAvgHeartRate = body.restAvgHeartRate

  const updated = await prisma.workoutSet.update({ where: { id: setId }, data })
  return reply.send(updated)
}
