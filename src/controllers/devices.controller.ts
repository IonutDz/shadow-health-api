import { FastifyRequest, FastifyReply } from 'fastify'
import prisma from '../config/db'

export async function list(request: FastifyRequest, reply: FastifyReply) {
  const user = request.authUser!
  const devices = await prisma.device.findMany({
    where: { userId: user.id },
    orderBy: { name: 'asc' },
    include: { metrics: true },
  })
  return reply.send(devices)
}

export async function create(request: FastifyRequest, reply: FastifyReply) {
  const user = request.authUser!
  const body = request.body as any

  if (!body?.name || !body?.type) return reply.code(400).send({ error: 'name and type are required' })

  const device = await prisma.device.create({
    data: {
      userId: user.id,
      name: body.name,
      type: body.type,
      isActive: true,
      metrics: Array.isArray(body.metrics) && body.metrics.length ? {
        create: body.metrics.map((metricKey: string) => ({ metricKey })),
      } : undefined,
    },
    include: { metrics: true },
  })

  return reply.code(201).send(device)
}

export async function update(request: FastifyRequest, reply: FastifyReply) {
  const user = request.authUser!
  const { id } = request.params as { id: string }
  const body = request.body as any

  const existing = await prisma.device.findUnique({ where: { id } })
  if (!existing) return reply.code(404).send({ error: 'Device not found' })
  if (existing.userId !== user.id) return reply.code(403).send({ error: 'Forbidden' })

  const device = await prisma.$transaction(async (tx) => {
    if (Array.isArray(body.metrics)) {
      await tx.deviceMetric.deleteMany({ where: { deviceId: id } })
    }
    return tx.device.update({
      where: { id },
      data: {
        name: body.name !== undefined ? body.name : undefined,
        type: body.type !== undefined ? body.type : undefined,
        isActive: body.isActive !== undefined ? body.isActive : undefined,
        metrics: Array.isArray(body.metrics) ? {
          create: body.metrics.map((metricKey: string) => ({ metricKey })),
        } : undefined,
      },
      include: { metrics: true },
    })
  })

  return reply.send(device)
}

export async function remove(request: FastifyRequest, reply: FastifyReply) {
  const user = request.authUser!
  const { id } = request.params as { id: string }

  const device = await prisma.device.findUnique({ where: { id } })
  if (!device) return reply.code(404).send({ error: 'Device not found' })
  if (device.userId !== user.id) return reply.code(403).send({ error: 'Forbidden' })

  await prisma.device.delete({ where: { id } })
  return reply.send({ success: true })
}
