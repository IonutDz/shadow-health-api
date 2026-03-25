import { FastifyRequest, FastifyReply } from 'fastify'
import prisma from '../config/db'

export interface AuthUser {
  id: string
  email: string
  name: string
  avatarUrl: string | null
}

declare module 'fastify' {
  interface FastifyRequest {
    authUser?: AuthUser
  }
}

export async function authenticate(request: FastifyRequest, reply: FastifyReply) {
  try {
    await request.jwtVerify()
    const payload = request.user as { userId: string; email: string }

    const user = await prisma.user.findUnique({
      where: { id: payload.userId },
      select: { id: true, email: true, name: true, avatarUrl: true },
    })

    if (!user) {
      return reply.code(401).send({ error: 'Usuario no encontrado', statusCode: 401 })
    }

    request.authUser = user
  } catch (err) {
    return reply.code(401).send({ error: 'No autorizado', statusCode: 401 })
  }
}
