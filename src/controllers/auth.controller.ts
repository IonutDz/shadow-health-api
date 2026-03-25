import { FastifyRequest, FastifyReply } from 'fastify'
import prisma from '../config/db'
import { hashPassword, verifyPassword } from '../utils/password'

const DEFAULT_MODULES = [
  'exercise', 'exercise_1rm', 'nutrition', 'hydration', 'supplements',
  'body_review', 'health', 'cardio', 'heart_rate', 'sleep',
]

async function createDefaultUserData(userId: string) {
  await prisma.userModule.createMany({
    data: DEFAULT_MODULES.map(key => ({ userId, moduleKey: key, enabled: true })),
  })
  const gym = await prisma.gym.create({
    data: { userId, name: 'Mi Gimnasio', description: 'Gimnasio por defecto', imageUrl: '' },
  })
  await prisma.planning.create({
    data: { userId, gymId: gym.id, name: 'Mi Plan', isActive: true },
  })
}

export async function register(request: FastifyRequest, reply: FastifyReply) {
  const body = request.body as { name?: string; email?: string; password?: string }

  if (!body.name || !body.email || !body.password) {
    return reply.code(400).send({ error: 'Todos los campos son obligatorios' })
  }
  if (body.password.length < 6) {
    return reply.code(400).send({ error: 'La contraseña debe tener al menos 6 caracteres' })
  }
  if (!body.email.includes('@')) {
    return reply.code(400).send({ error: 'Email no válido' })
  }

  const existing = await prisma.user.findUnique({ where: { email: body.email.toLowerCase().trim() } })
  if (existing) {
    return reply.code(409).send({ error: 'Ya existe una cuenta con ese email' })
  }

  const passwordHash = await hashPassword(body.password)
  const user = await prisma.user.create({
    data: {
      email: body.email.toLowerCase().trim(),
      name: body.name.trim(),
      passwordHash,
    },
    select: { id: true, email: true, name: true, avatarUrl: true },
  })

  await createDefaultUserData(user.id)

  const token = (request.server as any).jwt.sign(
    { userId: user.id, email: user.email },
    { expiresIn: '7d' }
  )

  return reply.code(201).send({
    token,
    user: { id: user.id, name: user.name, email: user.email, avatarUrl: user.avatarUrl ?? '' },
  })
}

export async function login(request: FastifyRequest, reply: FastifyReply) {
  const body = request.body as { email?: string; password?: string }

  if (!body.email || !body.password) {
    return reply.code(400).send({ error: 'Email y contraseña son obligatorios' })
  }

  const user = await prisma.user.findUnique({ where: { email: body.email.toLowerCase().trim() } })
  if (!user) {
    return reply.code(401).send({ error: 'Credenciales incorrectas' })
  }

  const valid = await verifyPassword(body.password, user.passwordHash)
  if (!valid) {
    return reply.code(401).send({ error: 'Credenciales incorrectas' })
  }

  const token = (request.server as any).jwt.sign(
    { userId: user.id, email: user.email },
    { expiresIn: '7d' }
  )

  return reply.send({
    token,
    user: { id: user.id, name: user.name, email: user.email, avatarUrl: user.avatarUrl ?? '' },
  })
}

export async function me(request: FastifyRequest, reply: FastifyReply) {
  const user = request.authUser!
  return reply.send({
    user: { id: user.id, name: user.name, email: user.email, avatarUrl: user.avatarUrl ?? '' },
  })
}

export async function logout(_request: FastifyRequest, reply: FastifyReply) {
  return reply.send({ ok: true })
}

export async function getModules(request: FastifyRequest, reply: FastifyReply) {
  const user = request.authUser!
  const modules = await prisma.userModule.findMany({ where: { userId: user.id } })
  return reply.send(modules)
}

export async function updateModule(request: FastifyRequest, reply: FastifyReply) {
  const user = request.authUser!
  const { moduleKey } = request.params as { moduleKey: string }
  const body = request.body as { enabled: boolean }

  const module = await prisma.userModule.upsert({
    where: { userId_moduleKey: { userId: user.id, moduleKey } },
    update: { enabled: body.enabled },
    create: { userId: user.id, moduleKey, enabled: body.enabled },
  })

  return reply.send(module)
}
