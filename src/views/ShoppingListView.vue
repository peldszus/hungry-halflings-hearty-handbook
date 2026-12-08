<script setup lang="ts">
import { useRouter } from 'vue-router'
import { mdiCheckboxBlankCircleOutline, mdiDelete, mdiCartOutline, mdiPlus } from '@mdi/js'
import EmptyState from '@/components/EmptyState.vue'
import { useSnackbar } from '@/composables/useSnackbar'
import {
  useShoppingListStore,
  type SavedShoppingList,
  type ShoppingListItem,
} from '@/stores/shoppingList'
import { formatDateRange } from '@/utils/dateRange'

const router = useRouter()
const store = useShoppingListStore()
const { show, showUndo } = useSnackbar()

function itemLabel(item: ShoppingListItem) {
  const parts: string[] = []
  if (item.quantity != null) parts.push(String(item.quantity))
  if (item.unit) parts.push(item.unit)
  parts.push(item.ingredient)
  return parts.join(' ')
}

function checkedCount(list: SavedShoppingList): number {
  return list.items.filter((item) => item.checked).length
}

function openList(id: string) {
  router.push({ name: 'shopping-list-detail', params: { id } })
}

function createList() {
  const list = store.createList()
  if (!list) return
  show({
    text: `Shopping list created for ${formatDateRange(list.startDate, list.endDate)}`,
    action: { label: 'Open', handler: () => openList(list.id) },
  })
}

function deleteList(list: SavedShoppingList) {
  const removed = { ...list, items: list.items.map((item) => ({ ...item })) }
  store.removeList(removed.id)
  showUndo(`Deleted shopping list for ${formatDateRange(removed.startDate, removed.endDate)}`, () =>
    store.restoreList(removed)
  )
}
</script>

<template>
  <v-container>
    <v-card class="mb-4">
      <v-card-title>Select Date Range</v-card-title>
      <v-card-text>
        <v-row>
          <v-col cols="12" sm="6">
            <v-text-field v-model="store.startDate" label="From" type="date" hide-details />
          </v-col>
          <v-col cols="12" sm="6">
            <v-text-field v-model="store.endDate" label="To" type="date" hide-details />
          </v-col>
        </v-row>
      </v-card-text>
    </v-card>

    <v-card v-if="store.startDate && store.endDate" class="mb-4">
      <v-card-title>Ingredients</v-card-title>
      <v-card-text v-if="store.items.length === 0" class="text-medium-emphasis font-italic">
        No ingredients found for this period.
      </v-card-text>
      <v-list v-else>
        <v-list-item
          v-for="item in store.items"
          :key="`${item.ingredient}::${item.unit ?? ''}`"
          :prepend-icon="mdiCheckboxBlankCircleOutline"
        >
          <v-list-item-title>{{ itemLabel(item) }}</v-list-item-title>
        </v-list-item>
      </v-list>
      <v-card-actions>
        <v-spacer />
        <v-btn
          color="primary"
          :prepend-icon="mdiPlus"
          :disabled="!store.canCreate"
          data-testid="create-shopping-list"
          @click="createList"
        >
          Create shopping list
        </v-btn>
      </v-card-actions>
    </v-card>

    <v-card>
      <v-card-title>Shopping lists</v-card-title>
      <EmptyState
        v-if="store.sortedLists.length === 0"
        :icon="mdiCartOutline"
        headline="No shopping lists yet"
        supporting="Pick a date range above and create your first list."
      />
      <v-list v-else>
        <v-list-item
          v-for="list in store.sortedLists"
          :key="list.id"
          :data-testid="`shopping-list-${list.id}`"
          @click="openList(list.id)"
        >
          <v-list-item-title>{{ formatDateRange(list.startDate, list.endDate) }}</v-list-item-title>
          <v-list-item-subtitle>
            {{ checkedCount(list) }} of {{ list.items.length }} bought
          </v-list-item-subtitle>
          <template #append>
            <v-btn
              :icon="mdiDelete"
              variant="text"
              color="error"
              :aria-label="`Delete shopping list for ${formatDateRange(list.startDate, list.endDate)}`"
              :data-testid="`delete-shopping-list-${list.id}`"
              @click.stop="deleteList(list)"
            />
          </template>
        </v-list-item>
      </v-list>
    </v-card>
  </v-container>
</template>
