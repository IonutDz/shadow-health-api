// Planning client state utilities (replaces Turso-specific code with Prisma)

const DEFAULT_PLANNING_MODULES = {
  exercise: true,
  exercise_1rm: true,
  nutrition: true,
  hydration: true,
  supplements: true,
  body_review: true,
  health: true,
  cardio: true,
  heart_rate: true,
  sleep: true,
}

const DEFAULT_PLANNING_NUTRITION_CONFIG = {
  dietMeals: [] as unknown[],
  hydrationGoalLiters: 0,
  supplementAssignments: [] as unknown[],
  notes: '',
}

function cloneJson<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T
}

function parseJsonObject(value: string | null | undefined): Record<string, unknown> | null {
  if (!value) return null
  try {
    const parsed = JSON.parse(value) as unknown
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>
    }
  } catch {
    return null
  }
  return null
}

export function parsePlanningModules(value: string | null | undefined) {
  const parsed = parseJsonObject(value)
  return { ...cloneJson(DEFAULT_PLANNING_MODULES), ...(parsed ?? {}) }
}

export function parsePlanningNutritionConfig(value: string | null | undefined) {
  const parsed = parseJsonObject(value)
  const config = { ...cloneJson(DEFAULT_PLANNING_NUTRITION_CONFIG), ...(parsed ?? {}) }
  return {
    dietMeals: Array.isArray(config.dietMeals) ? cloneJson(config.dietMeals) : [],
    hydrationGoalLiters: typeof config.hydrationGoalLiters === 'number' ? config.hydrationGoalLiters : 0,
    supplementAssignments: Array.isArray(config.supplementAssignments) ? cloneJson(config.supplementAssignments) : [],
    notes: typeof config.notes === 'string' ? config.notes : '',
  }
}

export function serializePlanningModules(value: unknown) {
  return JSON.stringify({
    ...cloneJson(DEFAULT_PLANNING_MODULES),
    ...((value && typeof value === 'object' && !Array.isArray(value)) ? value as Record<string, unknown> : {}),
  })
}

export function serializePlanningNutritionConfig(value: unknown) {
  const normalized = {
    ...cloneJson(DEFAULT_PLANNING_NUTRITION_CONFIG),
    ...((value && typeof value === 'object' && !Array.isArray(value)) ? value as Record<string, unknown> : {}),
  }
  return JSON.stringify({
    dietMeals: Array.isArray(normalized.dietMeals) ? normalized.dietMeals : [],
    hydrationGoalLiters: typeof normalized.hydrationGoalLiters === 'number' ? normalized.hydrationGoalLiters : 0,
    supplementAssignments: Array.isArray(normalized.supplementAssignments) ? normalized.supplementAssignments : [],
    notes: typeof normalized.notes === 'string' ? normalized.notes : '',
  })
}

export function mapPlanningWithState<T extends { id: string; clientState?: { enabledModulesJson: string; nutritionConfigJson: string } | null }>(planning: T) {
  const enabledModules = parsePlanningModules(planning.clientState?.enabledModulesJson)
  const nutritionConfig = parsePlanningNutritionConfig(planning.clientState?.nutritionConfigJson)
  const { clientState: _cs, ...rest } = planning as any
  return { ...rest, enabledModules, nutritionConfig }
}
