import { FastifyInstance } from 'fastify'
import { authenticate } from '../middleware/auth'

// Controllers
import * as authCtrl from '../controllers/auth.controller'
import * as googleAuthCtrl from '../controllers/google-auth.controller'
import * as dailyLogsCtrl from '../controllers/daily-logs.controller'
import * as workoutsCtrl from '../controllers/workouts.controller'
import * as gymsCtrl from '../controllers/gyms.controller'
import * as machinesCtrl from '../controllers/machines.controller'
import * as planningsCtrl from '../controllers/plannings.controller'
import * as routinesCtrl from '../controllers/routines.controller'
import * as mealsCtrl from '../controllers/meals.controller'
import * as hydrationCtrl from '../controllers/hydration.controller'
import * as supplementsCtrl from '../controllers/supplements.controller'
import * as bodyChecksCtrl from '../controllers/body-checks.controller'
import * as cardioCtrl from '../controllers/cardio.controller'
import * as sleepCtrl from '../controllers/sleep.controller'
import * as heartRateCtrl from '../controllers/heart-rate.controller'
import * as devicesCtrl from '../controllers/devices.controller'

export async function registerRoutes(app: FastifyInstance) {
  // ── Auth (public) ──────────────────────────────────────────────
  app.post('/api/auth/register', authCtrl.register)
  app.post('/api/auth/login', authCtrl.login)
  app.post('/api/auth/google', googleAuthCtrl.googleLogin)

  // ── Auth (protected) ───────────────────────────────────────────
  app.get('/api/auth/me', { preHandler: authenticate }, authCtrl.me)
  app.post('/api/auth/logout', { preHandler: authenticate }, authCtrl.logout)
  app.get('/api/auth/modules', { preHandler: authenticate }, authCtrl.getModules)
  app.put('/api/auth/modules/:moduleKey', { preHandler: authenticate }, authCtrl.updateModule)

  // ── Daily Logs ─────────────────────────────────────────────────
  app.get('/api/daily-logs', { preHandler: authenticate }, dailyLogsCtrl.list)
  app.post('/api/daily-logs', { preHandler: authenticate }, dailyLogsCtrl.getOrCreate)
  app.get('/api/daily-logs/:id', { preHandler: authenticate }, dailyLogsCtrl.getById)

  // ── Workouts ───────────────────────────────────────────────────
  app.get('/api/workouts', { preHandler: authenticate }, workoutsCtrl.list)
  app.post('/api/workouts', { preHandler: authenticate }, workoutsCtrl.create)
  app.get('/api/workouts/:id', { preHandler: authenticate }, workoutsCtrl.getById)
  app.put('/api/workouts/:id', { preHandler: authenticate }, workoutsCtrl.update)
  app.delete('/api/workouts/:id', { preHandler: authenticate }, workoutsCtrl.remove)
  app.post('/api/workouts/:id/exercises', { preHandler: authenticate }, workoutsCtrl.addExercise)
  app.delete('/api/workouts/:id/exercises/:exerciseId', { preHandler: authenticate }, workoutsCtrl.deleteExercise)
  app.post('/api/workouts/:id/exercises/:exerciseId/sets', { preHandler: authenticate }, workoutsCtrl.addSet)
  app.put('/api/workouts/:id/sets/:setId', { preHandler: authenticate }, workoutsCtrl.updateSet)

  // ── Gyms ───────────────────────────────────────────────────────
  app.get('/api/gyms', { preHandler: authenticate }, gymsCtrl.list)
  app.post('/api/gyms', { preHandler: authenticate }, gymsCtrl.create)
  app.get('/api/gyms/:id', { preHandler: authenticate }, gymsCtrl.getById)
  app.put('/api/gyms/:id', { preHandler: authenticate }, gymsCtrl.update)
  app.delete('/api/gyms/:id', { preHandler: authenticate }, gymsCtrl.remove)

  // ── Machines ───────────────────────────────────────────────────
  app.post('/api/machines', { preHandler: authenticate }, machinesCtrl.create)
  app.put('/api/machines/:id', { preHandler: authenticate }, machinesCtrl.update)
  app.delete('/api/machines/:id', { preHandler: authenticate }, machinesCtrl.remove)
  app.get('/api/machines/:id/history', { preHandler: authenticate }, machinesCtrl.getHistory)

  // ── Plannings ──────────────────────────────────────────────────
  app.get('/api/plannings', { preHandler: authenticate }, planningsCtrl.list)
  app.post('/api/plannings', { preHandler: authenticate }, planningsCtrl.create)
  app.get('/api/plannings/:id', { preHandler: authenticate }, planningsCtrl.getById)
  app.put('/api/plannings/:id', { preHandler: authenticate }, planningsCtrl.update)
  app.delete('/api/plannings/:id', { preHandler: authenticate }, planningsCtrl.remove)

  // ── Routines ───────────────────────────────────────────────────
  app.post('/api/routines', { preHandler: authenticate }, routinesCtrl.create)
  app.put('/api/routines/:id', { preHandler: authenticate }, routinesCtrl.update)
  app.delete('/api/routines/:id', { preHandler: authenticate }, routinesCtrl.remove)
  app.post('/api/routines/:id/exercises', { preHandler: authenticate }, routinesCtrl.addExercise)
  app.put('/api/routines/:id/exercises', { preHandler: authenticate }, routinesCtrl.reorderExercises)
  app.put('/api/routines/:id/exercises/:exerciseId', { preHandler: authenticate }, routinesCtrl.updateExercise)
  app.delete('/api/routines/:id/exercises/:exerciseId', { preHandler: authenticate }, routinesCtrl.deleteExercise)

  // ── Meals ──────────────────────────────────────────────────────
  app.get('/api/meals', { preHandler: authenticate }, mealsCtrl.list)
  app.post('/api/meals', { preHandler: authenticate }, mealsCtrl.create)
  app.put('/api/meals/:id', { preHandler: authenticate }, mealsCtrl.update)
  app.delete('/api/meals/:id', { preHandler: authenticate }, mealsCtrl.remove)

  // ── Hydration ──────────────────────────────────────────────────
  app.get('/api/hydration', { preHandler: authenticate }, hydrationCtrl.list)
  app.post('/api/hydration', { preHandler: authenticate }, hydrationCtrl.create)
  app.delete('/api/hydration/:id', { preHandler: authenticate }, hydrationCtrl.remove)

  // ── Supplements ────────────────────────────────────────────────
  app.get('/api/supplements', { preHandler: authenticate }, supplementsCtrl.list)
  app.post('/api/supplements', { preHandler: authenticate }, supplementsCtrl.create)
  app.put('/api/supplements/:id', { preHandler: authenticate }, supplementsCtrl.update)
  app.delete('/api/supplements/:id', { preHandler: authenticate }, supplementsCtrl.remove)
  app.post('/api/supplements/:id/log', { preHandler: authenticate }, supplementsCtrl.logSupplement)
  app.get('/api/supplements/:id/logs', { preHandler: authenticate }, supplementsCtrl.getSupplementLogs)

  // ── Supplement Logs ────────────────────────────────────────────
  app.get('/api/supplement-logs', { preHandler: authenticate }, supplementsCtrl.listLogs)

  // ── Body Checks ────────────────────────────────────────────────
  app.get('/api/body-checks', { preHandler: authenticate }, bodyChecksCtrl.list)
  app.post('/api/body-checks', { preHandler: authenticate }, bodyChecksCtrl.create)
  app.get('/api/body-checks/:id', { preHandler: authenticate }, bodyChecksCtrl.getById)
  app.put('/api/body-checks/:id', { preHandler: authenticate }, bodyChecksCtrl.update)
  app.delete('/api/body-checks/:id', { preHandler: authenticate }, bodyChecksCtrl.remove)

  // ── Cardio ─────────────────────────────────────────────────────
  app.get('/api/cardio', { preHandler: authenticate }, cardioCtrl.list)
  app.post('/api/cardio', { preHandler: authenticate }, cardioCtrl.create)
  app.put('/api/cardio/:id', { preHandler: authenticate }, cardioCtrl.update)
  app.delete('/api/cardio/:id', { preHandler: authenticate }, cardioCtrl.remove)

  // ── Sleep ──────────────────────────────────────────────────────
  app.get('/api/sleep', { preHandler: authenticate }, sleepCtrl.list)
  app.post('/api/sleep', { preHandler: authenticate }, sleepCtrl.create)
  app.delete('/api/sleep/:id', { preHandler: authenticate }, sleepCtrl.remove)

  // ── Heart Rate ─────────────────────────────────────────────────
  app.get('/api/heart-rate', { preHandler: authenticate }, heartRateCtrl.list)
  app.post('/api/heart-rate', { preHandler: authenticate }, heartRateCtrl.create)
  app.post('/api/heart-rate/batch', { preHandler: authenticate }, heartRateCtrl.batchCreate)

  // ── Devices ────────────────────────────────────────────────────
  app.get('/api/devices', { preHandler: authenticate }, devicesCtrl.list)
  app.post('/api/devices', { preHandler: authenticate }, devicesCtrl.create)
  app.put('/api/devices/:id', { preHandler: authenticate }, devicesCtrl.update)
  app.delete('/api/devices/:id', { preHandler: authenticate }, devicesCtrl.remove)
}
