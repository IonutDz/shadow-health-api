import { FastifyRequest, FastifyReply } from 'fastify'
import { OAuth2Client } from 'google-auth-library'
import prisma from '../config/db'
import { hashPassword } from '../utils/password'

const GOOGLE_CLIENT_ID = process.env.GOOGLE_CLIENT_ID || ''
const client = new OAuth2Client(GOOGLE_CLIENT_ID)

const DEFAULT_MODULES = [
  'exercise', 'exercise_1rm', 'nutrition', 'hydration', 'supplements',
  'body_review', 'health', 'cardio', 'heart_rate', 'sleep',
]

export async function googleLogin(request: FastifyRequest, reply: FastifyReply) {
  const body = request.body as { idToken?: string }

  if (!body.idToken) {
    return reply.code(400).send({ error: 'idToken is required' })
  }

  try {
    const ticket = await client.verifyIdToken({
      idToken: body.idToken,
      audience: GOOGLE_CLIENT_ID,
    })

    const payload = ticket.getPayload()
    if (!payload || !payload.email) {
      return reply.code(400).send({ error: 'Invalid Google token' })
    }

    const { email, name, picture } = payload

    let user = await prisma.user.findUnique({ where: { email } })

    if (!user) {
      const randomPassword = Math.random().toString(36).slice(-10) + Math.random().toString(36).slice(-10)
      const passwordHash = await hashPassword(randomPassword)

      user = await prisma.user.create({
        data: {
          email,
          name: name || 'Usuario de Google',
          passwordHash,
          avatarUrl: picture,
        },
      })

      await prisma.userModule.createMany({
        data: DEFAULT_MODULES.map(key => ({ userId: user!.id, moduleKey: key, enabled: true })),
      })

      const gym = await prisma.gym.create({
        data: { userId: user.id, name: 'Mi Gimnasio', description: 'Gimnasio por defecto', imageUrl: '' },
      })

      await prisma.planning.create({
        data: { userId: user.id, gymId: gym.id, name: 'Mi Plan', isActive: true },
      })
    }

    const token = (request.server as any).jwt.sign(
      { userId: user.id, email: user.email },
      { expiresIn: '7d' }
    )

    return reply.send({
      token,
      user: { id: user.id, name: user.name, email: user.email, avatarUrl: user.avatarUrl ?? '' },
    })
  } catch (e: any) {
    console.error('Google Auth Error:', e)
    return reply.code(401).send({ error: 'Google authentication failed: ' + e.message })
  }
}
