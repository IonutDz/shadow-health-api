import { FastifyRequest, FastifyReply } from 'fastify'
import prisma from '../config/db'

const machineInclude = {
  machines: {
    include: {
      muscleTags: { include: { muscleGroup: true } },
    },
  },
}

function mapGym(gym: any) {
  return {
    ...gym,
    machines: gym.machines.map((m: any) => ({
      id: m.id,
      name: m.name,
      description: m.description ?? '',
      imageUrl: m.imageUrl ?? '',
      muscles: m.muscleTags.map((mt: any) => ({ name: mt.muscleGroup.name, isPrimary: mt.isPrimary })),
    })),
  }
}

export async function list(request: FastifyRequest, reply: FastifyReply) {
  const user = request.authUser!
  const gyms = await prisma.gym.findMany({
    where: { userId: user.id },
    orderBy: { name: 'asc' },
    include: machineInclude,
  })
  return reply.send(gyms.map(mapGym))
}

export async function create(request: FastifyRequest, reply: FastifyReply) {
  const user = request.authUser!
  const body = request.body as any

  if (!body?.name?.trim()) return reply.code(400).send({ error: 'name is required' })

  const gym = await prisma.gym.create({
    data: {
      userId: user.id,
      name: body.name.trim(),
      description: body.description?.trim() || null,
      imageUrl: body.imageUrl?.trim() || null,
      address: body.address?.trim() || null,
      city: body.city?.trim() || null,
      latitude: body.latitude || null,
      longitude: body.longitude || null,
    },
    include: machineInclude,
  })

  return reply.code(201).send(mapGym(gym))
}

export async function getById(request: FastifyRequest, reply: FastifyReply) {
  const user = request.authUser!
  const { id } = request.params as { id: string }

  const gym = await prisma.gym.findUnique({ where: { id }, include: machineInclude })
  if (!gym) return reply.code(404).send({ error: 'Gym not found' })
  if (gym.userId !== user.id) return reply.code(403).send({ error: 'Forbidden' })

  return reply.send(mapGym(gym))
}

export async function update(request: FastifyRequest, reply: FastifyReply) {
  const user = request.authUser!
  const { id } = request.params as { id: string }
  const body = request.body as any

  const gym = await prisma.gym.findUnique({ where: { id } })
  if (!gym) return reply.code(404).send({ error: 'Gym not found' })
  if (gym.userId !== user.id) return reply.code(403).send({ error: 'Forbidden' })

  const data: any = {}
  if (body.name !== undefined) data.name = body.name.trim()
  if (body.description !== undefined) data.description = body.description?.trim() || null
  if (body.imageUrl !== undefined) data.imageUrl = body.imageUrl?.trim() || null

  const updated = await prisma.gym.update({ where: { id }, data, include: machineInclude })
  return reply.send(mapGym(updated))
}

export async function remove(request: FastifyRequest, reply: FastifyReply) {
  const user = request.authUser!
  const { id } = request.params as { id: string }

  const gym = await prisma.gym.findUnique({ where: { id } })
  if (!gym) return reply.code(404).send({ error: 'Gym not found' })
  if (gym.userId !== user.id) return reply.code(403).send({ error: 'Forbidden' })

  await prisma.gym.delete({ where: { id } })
  return reply.send({ success: true })
}
