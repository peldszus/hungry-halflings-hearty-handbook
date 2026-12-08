import { defineStore } from 'pinia'
import { ref, computed } from 'vue'
import { useMealPlanStore } from './mealPlan'
import { useRecipesStore } from './recipes'
import type { Ingredient } from './recipes'

export interface ShoppingListItem {
  ingredient: string
  quantity?: number
  unit?: string
}

export interface SavedShoppingListItem extends ShoppingListItem {
  checked: boolean
}

export interface SavedShoppingList {
  id: string
  startDate: string
  endDate: string
  createdAt: string
  items: SavedShoppingListItem[]
}

const STORAGE_KEY = 'shoppingLists'

function save(lists: SavedShoppingList[]) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(lists))
}

export const useShoppingListStore = defineStore('shoppingList', () => {
  const startDate = ref('')
  const endDate = ref('')

  const stored = localStorage.getItem(STORAGE_KEY)
  const savedLists = ref<SavedShoppingList[]>(stored ? JSON.parse(stored) : [])

  const items = computed<ShoppingListItem[]>(() => {
    if (!startDate.value || !endDate.value) return []
    const mealPlan = useMealPlanStore()
    const recipes = useRecipesStore()
    const entries = mealPlan.getForRange(startDate.value, endDate.value)

    const allIngredients: Ingredient[] = entries.flatMap((e) => {
      if (!e.recipeId) return []
      const recipe = recipes.getById(e.recipeId)
      return recipe?.ingredients.filter((i) => i.addToShoppingList) ?? []
    })

    const groups = new Map<string, ShoppingListItem>()
    for (const ing of allIngredients) {
      const name = ing.ingredient.trim()
      const unit = ing.unit?.trim() || undefined
      const key = `${name.toLowerCase()}::${(unit ?? '').toLowerCase()}`
      const existing = groups.get(key)
      if (existing) {
        if (ing.quantity != null) {
          existing.quantity = (existing.quantity ?? 0) + ing.quantity
        }
      } else {
        groups.set(key, { ingredient: name, quantity: ing.quantity, unit })
      }
    }

    return [...groups.values()].sort(
      (a, b) =>
        a.ingredient.localeCompare(b.ingredient) || (a.unit ?? '').localeCompare(b.unit ?? '')
    )
  })

  const sortedLists = computed(() =>
    [...savedLists.value].sort(
      (a, b) =>
        a.startDate.localeCompare(b.startDate) ||
        a.endDate.localeCompare(b.endDate) ||
        a.createdAt.localeCompare(b.createdAt)
    )
  )

  const canCreate = computed(() =>
    Boolean(startDate.value && endDate.value && startDate.value <= endDate.value)
  )

  function setRange(start: string, end: string) {
    startDate.value = start
    endDate.value = end
  }

  function createList(): SavedShoppingList | undefined {
    if (!canCreate.value) return
    const list: SavedShoppingList = {
      id: crypto.randomUUID(),
      startDate: startDate.value,
      endDate: endDate.value,
      createdAt: new Date().toISOString(),
      items: items.value.map((item) => ({ ...item, checked: false })),
    }
    savedLists.value = [...savedLists.value, list]
    save(savedLists.value)
    return list
  }

  function getList(id: string): SavedShoppingList | undefined {
    return savedLists.value.find((list) => list.id === id)
  }

  function toggleItem(listId: string, itemIndex: number) {
    const item = getList(listId)?.items[itemIndex]
    if (!item) return
    item.checked = !item.checked
    save(savedLists.value)
  }

  function removeList(id: string) {
    savedLists.value = savedLists.value.filter((list) => list.id !== id)
    save(savedLists.value)
  }

  /**
   * Puts a deleted list back exactly as it was, keeping its original id so an open detail route
   * or a restored browser history entry still resolves. Backs the undo action on the delete
   * snackbar. No-op if a list with that id is already present.
   */
  function restoreList(list: SavedShoppingList) {
    if (savedLists.value.some((existing) => existing.id === list.id)) return
    savedLists.value = [...savedLists.value, list]
    save(savedLists.value)
  }

  function replaceAll(next: SavedShoppingList[]) {
    savedLists.value = next
    save(savedLists.value)
  }

  return {
    startDate,
    endDate,
    items,
    savedLists,
    sortedLists,
    canCreate,
    setRange,
    createList,
    getList,
    toggleItem,
    removeList,
    restoreList,
    replaceAll,
  }
})
