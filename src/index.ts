import Fastify from 'fastify'
import cors from '@fastify/cors'
import fastifyJwt from '@fastify/jwt'
import { validateEnv, env } from './config/env'
import { registerRoutes } from './routes'

validateEnv()

const app = Fastify({
  logger: {
    level: 'info',
  },
})

// ── Plugins ──────────────────────────────────────────────────────────────────

app.register(cors, {
  origin: env.CORS_ORIGIN === '*' ? true : env.CORS_ORIGIN.split(',').map((s: string) => s.trim()),
  credentials: true,
})

app.register(fastifyJwt, {
  secret: env.JWT_SECRET,
})

// ── Routes ───────────────────────────────────────────────────────────────────

app.get('/health', async (_req, reply) => {
  return reply.send({ status: 'ok', timestamp: new Date().toISOString() })
})

registerRoutes(app)

// ── Start ────────────────────────────────────────────────────────────────────

const start = async () => {
  try {
    await app.listen({ port: env.PORT, host: '0.0.0.0' })
    console.log(`\n🚀 ShadowHealth API running at http://0.0.0.0:${env.PORT}\n`)
  } catch (err) {
    app.log.error(err)
    process.exit(1)
  }
}

start()
