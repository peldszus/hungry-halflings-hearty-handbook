import { describe, it, expect, beforeEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { createPinia, setActivePinia, type Pinia } from 'pinia'
import { createRouter, createMemoryHistory } from 'vue-router'
import ShoppingListDetailView from './ShoppingListDetailView.vue'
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

async function mountDetail(pinia: Pinia, id = 'list-1') {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/shopping-list', name: 'shopping-list', component: { template: '<div />' } },
      {
        path: '/shopping-list/:id',
        name: 'shopping-list-detail',
        component: ShoppingListDetailView,
      },
    ],
  })
  router.push({ name: 'shopping-list-detail', params: { id } })
  await router.isReady()
  return mount(ShoppingListDetailView, { global: { plugins: [pinia, router] } })
}

describe('ShoppingListDetailView', () => {
  let pinia: Pinia

  beforeEach(() => {
    localStorage.clear()
    pinia = createPinia()
    setActivePinia(pinia)
    useSnackbar().dismiss()
  })

  it('renders the date range, progress and items', async () => {
    useShoppingListStore().replaceAll([savedList()])
    const wrapper = await mountDetail(pinia)

    const text = wrapper.text()
    expect(text).toContain('Jun 14, 2026 – Jun 20, 2026')
    expect(text).toContain('0 of 2 bought')
    expect(text).toContain('500 g flour')
    expect(text).toContain('salt')
  })

  it('ticks an item, greys it out and persists the change', async () => {
    const store = useShoppingListStore()
    store.replaceAll([savedList()])
    const wrapper = await mountDetail(pinia)

    await wrapper.get('[data-testid="shopping-list-item-0"]').trigger('click')

    expect(store.getList('list-1')?.items[0].checked).toBe(true)
    expect(wrapper.text()).toContain('1 of 2 bought')
    expect(
      wrapper.get('[data-testid="shopping-list-item-0"] .v-list-item-title').classes()
    ).toContain('text-disabled')
    expect(JSON.parse(localStorage.getItem('shoppingLists')!)[0].items[0].checked).toBe(true)
  })

  it('unticks a ticked item again', async () => {
    const store = useShoppingListStore()
    store.replaceAll([
      savedList({
        items: [
          { ingredient: 'flour', checked: true },
          { ingredient: 'salt', checked: false },
        ],
      }),
    ])
    const wrapper = await mountDetail(pinia)

    await wrapper.get('[data-testid="shopping-list-item-0"]').trigger('click')

    expect(store.getList('list-1')?.items[0].checked).toBe(false)
    expect(
      wrapper.get('[data-testid="shopping-list-item-0"] .v-list-item-title').classes()
    ).not.toContain('text-disabled')
  })

  it('shows an empty state for a list without items', async () => {
    useShoppingListStore().replaceAll([savedList({ items: [] })])
    const wrapper = await mountDetail(pinia)

    expect(wrapper.text()).toContain('This shopping list is empty')
  })

  it('shows a not-found state for an unknown id', async () => {
    const wrapper = await mountDetail(pinia, 'missing')

    expect(wrapper.text()).toContain('Shopping list not found')
  })

  it('deletes the list, navigates back and restores it through undo', async () => {
    const store = useShoppingListStore()
    store.replaceAll([savedList()])
    const wrapper = await mountDetail(pinia)

    await wrapper.get('[data-testid="shopping-list-actions"]').trigger('click')
    await flushPromises()
    const deleteItem = document.querySelector('[data-testid="delete-shopping-list"]')
    expect(deleteItem).not.toBeNull()
    ;(deleteItem as HTMLElement).dispatchEvent(new MouseEvent('click', { bubbles: true }))
    await flushPromises()

    expect(store.savedLists).toEqual([])
    expect(wrapper.vm.$router.currentRoute.value.name).toBe('shopping-list')

    const { current } = useSnackbar()
    current.value?.action?.handler()
    expect(store.savedLists).toHaveLength(1)
    expect(store.savedLists[0].id).toBe('list-1')
  })
})
