import { describe, it, expect } from 'vitest'
import {
  APP_ID,
  BACKUP_VERSION,
  buildBackup,
  backupFilename,
  parseBackup,
  summarize,
} from './dataTransfer'
import type { Recipe } from '@/stores/recipes'
import type { MealPlanEntry } from '@/stores/mealPlan'
import type { SavedShoppingList } from '@/stores/shoppingList'

function recipe(overrides: Partial<Recipe> = {}): Recipe {
  return {
    id: 'r1',
    name: 'Pasta',
    ingredients: [{ ingredient: 'pasta', isMain: true, addToShoppingList: true }],
    servings: 2,
    lastEditedAt: '2026-06-01T00:00:00.000Z',
    archived: false,
    favourite: false,
    ...overrides,
  }
}

const entries: MealPlanEntry[] = [
  { date: '2026-06-14', recipeId: 'r1' },
  { date: '2026-06-20', recipeId: 'r1' },
]

function savedList(overrides: Partial<SavedShoppingList> = {}): SavedShoppingList {
  return {
    id: 'list-1',
    startDate: '2026-06-14',
    endDate: '2026-06-20',
    createdAt: '2026-06-13T10:00:00.000Z',
    items: [
      { ingredient: 'flour', quantity: 500, unit: 'g', checked: true },
      { ingredient: 'salt', checked: false },
    ],
    ...overrides,
  }
}

describe('buildBackup', () => {
  it('wraps the data with app id, version and export time', () => {
    const backup = buildBackup([recipe()], entries, '2026-06-29T14:30:00.000Z')
    expect(backup.app).toBe(APP_ID)
    expect(backup.version).toBe(BACKUP_VERSION)
    expect(backup.exportedAt).toBe('2026-06-29T14:30:00.000Z')
    expect(backup.recipes).toHaveLength(1)
    expect(backup.mealPlan).toHaveLength(2)
  })

  it('defaults exportedAt to the current time', () => {
    const before = Date.now()
    const backup = buildBackup([], [])
    const stamp = new Date(backup.exportedAt).getTime()
    expect(stamp).toBeGreaterThanOrEqual(before)
  })

  it('includes saved shopping lists', () => {
    const backup = buildBackup([], [], '2026-06-29T14:30:00.000Z', [savedList()])
    expect(backup.shoppingLists).toEqual([savedList()])
  })

  it('defaults shoppingLists to an empty array for legacy call sites', () => {
    expect(buildBackup([], []).shoppingLists).toEqual([])
  })
})

describe('backupFilename', () => {
  it('includes the app id and a filesystem-safe timestamp', () => {
    expect(backupFilename('2026-06-29T14:30:00.000Z')).toBe(
      'hungry-halflings-hearty-handbook-2026-06-29T14-30-00.000Z.json'
    )
  })
})

describe('parseBackup', () => {
  it('round-trips a built backup', () => {
    const json = JSON.stringify(buildBackup([recipe()], entries, '2026-06-29T14:30:00.000Z'))
    const result = parseBackup(json)
    expect('data' in result).toBe(true)
    if ('data' in result) {
      expect(result.data.recipes).toHaveLength(1)
      expect(result.data.mealPlan).toHaveLength(2)
      expect(result.data.exportedAt).toBe('2026-06-29T14:30:00.000Z')
    }
  })

  it('round-trips saved shopping lists with their checked state', () => {
    const list = savedList()
    const json = JSON.stringify(
      buildBackup([recipe()], entries, '2026-06-29T14:30:00.000Z', [list])
    )
    const result = parseBackup(json)
    expect('data' in result).toBe(true)
    if ('data' in result) expect(result.data.shoppingLists).toEqual([list])
  })

  it('imports a legacy backup without shopping lists', () => {
    const legacy = buildBackup([recipe()], entries) as unknown as Record<string, unknown>
    delete legacy.shoppingLists
    const result = parseBackup(JSON.stringify(legacy))
    expect('data' in result).toBe(true)
    if ('data' in result) expect(result.data.shoppingLists).toEqual([])
  })

  it('rejects shopping list data that is not an array', () => {
    const json = JSON.stringify({ ...buildBackup([], []), shoppingLists: 'nope' })
    expect(parseBackup(json)).toEqual({
      error: expect.stringContaining('shopping list'),
    })
  })

  it('rejects a saved shopping list that is not an object', () => {
    const json = JSON.stringify(
      buildBackup([], [], undefined, ['nope' as unknown as SavedShoppingList])
    )
    expect(parseBackup(json)).toHaveProperty('error')
  })

  it('rejects a saved shopping list missing its id or dates', () => {
    const broken = savedList() as unknown as Record<string, unknown>
    delete broken.id
    expect(
      parseBackup(
        JSON.stringify(buildBackup([], [], undefined, [broken as unknown as SavedShoppingList]))
      )
    ).toHaveProperty('error')
  })

  it('rejects a saved shopping list with an invalid item', () => {
    const broken = savedList({
      items: [{ checked: true } as unknown as SavedShoppingList['items'][0]],
    })
    expect(parseBackup(JSON.stringify(buildBackup([], [], undefined, [broken])))).toHaveProperty(
      'error'
    )
  })

  it('defaults missing checked and createdAt fields on imported lists', () => {
    const legacy = {
      id: 'list-1',
      startDate: '2026-06-14',
      endDate: '2026-06-20',
      items: [{ ingredient: 'salt' }],
    }
    const result = parseBackup(
      JSON.stringify(buildBackup([], [], undefined, [legacy as unknown as SavedShoppingList]))
    )
    expect('data' in result).toBe(true)
    if ('data' in result) {
      const imported = result.data.shoppingLists[0]
      expect(imported.createdAt).toBe(new Date(0).toISOString())
      expect(imported.items[0]).toEqual({ ingredient: 'salt', checked: false })
    }
  })

  it('rejects malformed JSON', () => {
    const result = parseBackup('{ not json')
    expect(result).toEqual({ error: expect.stringContaining('JSON') })
  })

  it('rejects a non-object payload', () => {
    expect(parseBackup('42')).toHaveProperty('error')
  })

  it('rejects a foreign app id', () => {
    const json = JSON.stringify({ ...buildBackup([], []), app: 'something-else' })
    const result = parseBackup(json)
    expect(result).toEqual({ error: expect.stringContaining('Hungry Halflings') })
  })

  it('rejects an unsupported version', () => {
    const json = JSON.stringify({ ...buildBackup([], []), version: 99 })
    const result = parseBackup(json)
    expect(result).toEqual({ error: expect.stringContaining('version') })
  })

  it('rejects a missing export date', () => {
    const backup = buildBackup([], []) as unknown as Record<string, unknown>
    delete backup.exportedAt
    expect(parseBackup(JSON.stringify(backup))).toHaveProperty('error')
  })

  it('rejects a recipe that is not an object', () => {
    const json = JSON.stringify(buildBackup(['nope' as unknown as Recipe], []))
    expect(parseBackup(json)).toHaveProperty('error')
  })

  it('rejects a recipe missing its id', () => {
    const broken = recipe() as unknown as Record<string, unknown>
    delete broken.id
    const json = JSON.stringify(buildBackup([broken as unknown as Recipe], []))
    expect(parseBackup(json)).toHaveProperty('error')
  })

  it('rejects an ingredient whose name is not a string', () => {
    const json = JSON.stringify(
      buildBackup(
        [recipe({ ingredients: [{ isMain: true } as unknown as Recipe['ingredients'][0]] })],
        []
      )
    )
    expect(parseBackup(json)).toHaveProperty('error')
  })

  it('rejects a meal plan entry that is not an object', () => {
    const json = JSON.stringify(buildBackup([], ['nope' as unknown as MealPlanEntry]))
    expect(parseBackup(json)).toHaveProperty('error')
  })

  it('rejects a meal plan entry missing its date', () => {
    const json = JSON.stringify(buildBackup([], [{ recipeId: 'r1' } as unknown as MealPlanEntry]))
    expect(parseBackup(json)).toHaveProperty('error')
  })

  it('drops a meal plan entry with a date but no recipe or notes', () => {
    const json = JSON.stringify(
      buildBackup([], [{ date: '2026-06-14' } as unknown as MealPlanEntry])
    )
    const result = parseBackup(json)
    expect('data' in result).toBe(true)
    if ('data' in result) expect(result.data.mealPlan).toEqual([])
  })

  it('round-trips day and meal notes, including a day note with no recipe assigned', () => {
    const withNotes: MealPlanEntry[] = [
      { date: '2026-06-14', recipeId: 'r1', mealNote: 'No onions this time' },
      { date: '2026-06-15', dayNote: "Mother's birthday" },
    ]
    const json = JSON.stringify(buildBackup([], withNotes))
    const result = parseBackup(json)
    expect('data' in result).toBe(true)
    if ('data' in result) expect(result.data.mealPlan).toEqual(withNotes)
  })

  it('imports a legacy meal plan entry with no note fields, leaving notes undefined', () => {
    const legacy = { date: '2026-06-14', recipeId: 'r1' }
    const json = JSON.stringify(buildBackup([], [legacy as unknown as MealPlanEntry]))
    const result = parseBackup(json)
    expect('data' in result).toBe(true)
    if ('data' in result) {
      const imported = result.data.mealPlan[0]
      expect(imported.dayNote).toBeUndefined()
      expect(imported.mealNote).toBeUndefined()
    }
  })

  it('accepts optional recipe fields', () => {
    const json = JSON.stringify(
      buildBackup([recipe({ labels: ['dinner'], url: 'http://example.com' })], [])
    )
    expect(parseBackup(json)).toHaveProperty('data')
  })

  it('round-trips the notes field', () => {
    const json = JSON.stringify(
      buildBackup(
        [
          recipe({
            notes: '**Preparation:**\n1. Boil water\n2. Add pasta',
          }),
        ],
        []
      )
    )
    const result = parseBackup(json)
    expect('data' in result).toBe(true)
    if ('data' in result) {
      expect(result.data.recipes[0].notes).toBe('**Preparation:**\n1. Boil water\n2. Add pasta')
    }
  })

  it('leaves notes undefined for legacy recipes without notes field', () => {
    const legacy = {
      id: 'legacy-1',
      name: 'Old Stew',
      servings: 3,
      ingredients: [{ ingredient: 'beef' }],
    }
    const result = parseBackup(JSON.stringify(buildBackup([legacy as unknown as Recipe], [])))
    expect('data' in result).toBe(true)
    if ('data' in result) {
      expect(result.data.recipes[0].notes).toBeUndefined()
    }
  })

  it('defaults a missing servings to 1', () => {
    const broken = recipe() as unknown as Record<string, unknown>
    delete broken.servings
    const result = parseBackup(JSON.stringify(buildBackup([broken as unknown as Recipe], [])))
    expect('data' in result).toBe(true)
    if ('data' in result) expect(result.data.recipes[0].servings).toBe(1)
  })

  it('coerces a wrong-typed boolean field to its default', () => {
    const result = parseBackup(
      JSON.stringify(buildBackup([recipe({ archived: 'yes' as unknown as boolean })], []))
    )
    expect('data' in result).toBe(true)
    if ('data' in result) expect(result.data.recipes[0].archived).toBe(false)
  })

  it('imports a legacy recipe missing added-later fields, filling defaults', () => {
    const legacy = {
      id: 'legacy-1',
      name: 'Old Stew',
      servings: 3,
      ingredients: [{ ingredient: 'beef' }, { ingredient: 'carrot', addToShoppingList: false }],
      // no lastEditedAt, archived, favourite, url or labels
    }
    const result = parseBackup(JSON.stringify(buildBackup([legacy as unknown as Recipe], [])))
    expect('data' in result).toBe(true)
    if ('data' in result) {
      const imported = result.data.recipes[0]
      expect(imported.archived).toBe(false)
      expect(imported.favourite).toBe(false)
      expect(typeof imported.lastEditedAt).toBe('string')
      expect(imported.url).toBeUndefined()
      expect(imported.ingredients[0]).toEqual({
        ingredient: 'beef',
        isMain: false,
        addToShoppingList: true,
      })
      expect(imported.ingredients[1].addToShoppingList).toBe(false)
    }
  })
})

describe('summarize', () => {
  it('counts recipes and planned meals and finds the last meal date', () => {
    const stats = summarize([recipe(), recipe({ id: 'r2' })], entries)
    expect(stats.recipeCount).toBe(2)
    expect(stats.plannedMealCount).toBe(2)
    expect(stats.shoppingListCount).toBe(0)
    expect(stats.lastMealDate).toBe('2026-06-20')
  })

  it('counts saved shopping lists', () => {
    const stats = summarize([], entries, [savedList(), savedList({ id: 'list-2' })])
    expect(stats.shoppingListCount).toBe(2)
  })

  it('reports an undefined last meal date for an empty plan', () => {
    const stats = summarize([], [])
    expect(stats.recipeCount).toBe(0)
    expect(stats.plannedMealCount).toBe(0)
    expect(stats.shoppingListCount).toBe(0)
    expect(stats.lastMealDate).toBeUndefined()
  })
})
