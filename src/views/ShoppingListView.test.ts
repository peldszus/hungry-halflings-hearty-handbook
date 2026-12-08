import { describe, it, expect, beforeEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { createPinia, setActivePinia, type Pinia } from 'pinia'
import { createRouter, createWebHashHistory } from 'vue-router'
import ShoppingListView from './ShoppingListView.vue'
import { useRecipesStore } from '@/stores/recipes'
import { useMealPlanStore } from '@/stores/mealPlan'
import { useShoppingListStore, type SavedShoppingList } from '@/stores/shoppingList'
import { useSnackbar } from '@/composables/useSnackbar'

function savedList(overrides: Partial<SavedShoppingList> = {}): SavedShoppingList {
  return {
    id: 'list-1',
    startDate: '2026-06-14',
    endDate: '2026-06-20',
    createdAt: '2026-06-13T10:00:00.000Z',
    items: [
      { ingredient: 'flour', quantity: 500, unit: 'g', checked: false },
      { ingredient: 'salt', checked: false },
    ],
    ...overrides,
  }
}

function mountView(pinia: Pinia) {
  const router = createRouter({
    history: createWebHashHistory(),
    routes: [
      { path: '/shopping-list', name: 'shopping-list', component: ShoppingListView },
      {
        path: '/shopping-list/:id',
        name: 'shopping-list-detail',
        component: { template: '<div />' },
      },
    ],
  })
  return mount(ShoppingListView, { global: { plugins: [pinia, router] } })
}

describe('ShoppingListView', () => {
  let pinia: Pinia

  beforeEach(() => {
    localStorage.clear()
    pinia = createPinia()
    setActivePinia(pinia)
    useSnackbar().dismiss()
  })

  it('renders the date range selector', () => {
    const wrapper = mountView(pinia)
    expect(wrapper.text()).toContain('Select Date Range')
  })

  it('does not show the ingredients card until both dates are set', async () => {
    const store = useShoppingListStore()
    const wrapper = mountView(pinia)

    expect(wrapper.text()).not.toContain('Ingredients')

    store.startDate = '2026-06-15'
    await wrapper.vm.$nextTick()
    // Only the start date is set, so the card stays hidden.
    expect(wrapper.text()).not.toContain('Ingredients')

    store.endDate = '2026-06-21'
    await wrapper.vm.$nextTick()
    expect(wrapper.text()).toContain('Ingredients')
  })

  it('shows the empty state when no ingredients fall in the range', async () => {
    const store = useShoppingListStore()
    store.setRange('2026-06-15', '2026-06-21')
    const wrapper = mountView(pinia)
    await wrapper.vm.$nextTick()

    expect(wrapper.text()).toContain('No ingredients found for this period.')
  })

  it('lists aggregated ingredients with quantity and unit', async () => {
    const recipes = useRecipesStore()
    const mealPlan = useMealPlanStore()

    const curry = recipes.addRecipe({
      name: 'Curry',
      servings: 2,
      ingredients: [
        { ingredient: 'Onion', quantity: 1, unit: 'pcs', isMain: true, addToShoppingList: true },
        { ingredient: 'Salt', isMain: false, addToShoppingList: true },
      ],
    })
    const soup = recipes.addRecipe({
      name: 'Soup',
      servings: 2,
      ingredients: [
        { ingredient: 'Onion', quantity: 2, unit: 'pcs', isMain: true, addToShoppingList: true },
      ],
    })

    mealPlan.assign('2026-06-16', curry.id)
    mealPlan.assign('2026-06-18', soup.id)

    const store = useShoppingListStore()
    store.setRange('2026-06-15', '2026-06-21')
    const wrapper = mountView(pinia)
    await wrapper.vm.$nextTick()

    const text = wrapper.text()
    // Onion appears once with summed quantity across both recipes (1 + 2).
    expect(text).toContain('3 pcs Onion')
    // Salt has no quantity or unit, so only the name is shown.
    expect(text).toContain('Salt')
    expect(text).not.toContain('No ingredients found')

    const titles = wrapper.findAll('.v-list-item-title').map((n) => n.text())
    expect(titles).toEqual(['3 pcs Onion', 'Salt'])
  })

  it('excludes ingredients not flagged for the shopping list', async () => {
    const recipes = useRecipesStore()
    const mealPlan = useMealPlanStore()

    const recipe = recipes.addRecipe({
      name: 'Pasta',
      servings: 2,
      ingredients: [
        { ingredient: 'Pasta', quantity: 200, unit: 'g', isMain: true, addToShoppingList: true },
        { ingredient: 'Water', isMain: false, addToShoppingList: false },
      ],
    })
    mealPlan.assign('2026-06-16', recipe.id)

    const store = useShoppingListStore()
    store.setRange('2026-06-15', '2026-06-21')
    const wrapper = mountView(pinia)
    await wrapper.vm.$nextTick()

    expect(wrapper.text()).toContain('200 g Pasta')
    expect(wrapper.text()).not.toContain('Water')
  })

  it('shows the empty saved-list state', () => {
    const wrapper = mountView(pinia)
    expect(wrapper.text()).toContain('No shopping lists yet')
  })

  it('disables creation until a valid date range is set', async () => {
    const store = useShoppingListStore()
    const wrapper = mountView(pinia)

    store.setRange('2026-06-20', '2026-06-14')
    await wrapper.vm.$nextTick()
    expect(wrapper.get('[data-testid="create-shopping-list"]').attributes('disabled')).toBeDefined()

    store.setRange('2026-06-14', '2026-06-20')
    await wrapper.vm.$nextTick()
    expect(
      wrapper.get('[data-testid="create-shopping-list"]').attributes('disabled')
    ).toBeUndefined()
  })

  it('creates a list, clears the preview and opens the new list', async () => {
    const recipes = useRecipesStore()
    const mealPlan = useMealPlanStore()
    const recipe = recipes.addRecipe({
      name: 'Curry',
      servings: 2,
      ingredients: [{ ingredient: 'Rice', isMain: true, addToShoppingList: true }],
    })
    mealPlan.assign('2026-06-16', recipe.id)

    const store = useShoppingListStore()
    store.setRange('2026-06-15', '2026-06-21')
    const wrapper = mountView(pinia)
    await wrapper.vm.$nextTick()

    await wrapper.get('[data-testid="create-shopping-list"]').trigger('click')
    await flushPromises()

    expect(store.savedLists).toHaveLength(1)
    expect(store.startDate).toBe('')
    expect(store.endDate).toBe('')
    expect(wrapper.text()).not.toContain('Ingredients')
    expect(wrapper.vm.$router.currentRoute.value.name).toBe('shopping-list-detail')
    expect(wrapper.vm.$router.currentRoute.value.params.id).toBe(store.savedLists[0].id)
  })

  it('renders saved lists sorted by start date', () => {
    const store = useShoppingListStore()
    store.replaceAll([
      savedList({ id: 'later', startDate: '2026-07-01', endDate: '2026-07-07' }),
      savedList({ id: 'earlier', startDate: '2026-06-01', endDate: '2026-06-07' }),
    ])
    const wrapper = mountView(pinia)

    const titles = wrapper.findAll('.v-list-item-title').map((n) => n.text())
    expect(titles).toEqual(['Jun 1, 2026 – Jun 7, 2026', 'Jul 1, 2026 – Jul 7, 2026'])
  })

  it('shows how many items have been bought', () => {
    const store = useShoppingListStore()
    store.replaceAll([
      savedList({
        items: [
          { ingredient: 'flour', checked: true },
          { ingredient: 'salt', checked: false },
        ],
      }),
    ])
    const wrapper = mountView(pinia)

    expect(wrapper.text()).toContain('1 of 2 bought')
  })

  it('opens a saved list when its row is clicked', async () => {
    const store = useShoppingListStore()
    store.replaceAll([savedList()])
    const wrapper = mountView(pinia)

    await wrapper.get('[data-testid="shopping-list-list-1"]').trigger('click')
    await flushPromises()

    expect(wrapper.vm.$router.currentRoute.value.name).toBe('shopping-list-detail')
    expect(wrapper.vm.$router.currentRoute.value.params.id).toBe('list-1')
  })

  it('deletes a list and restores it through the undo snackbar', async () => {
    const store = useShoppingListStore()
    store.replaceAll([savedList()])
    const wrapper = mountView(pinia)

    await wrapper.get('[data-testid="delete-shopping-list-list-1"]').trigger('click')
    expect(store.savedLists).toEqual([])

    const { current } = useSnackbar()
    current.value?.action?.handler()
    expect(store.savedLists).toHaveLength(1)
    expect(store.savedLists[0].id).toBe('list-1')
  })
})
