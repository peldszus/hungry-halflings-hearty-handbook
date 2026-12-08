<script setup lang="ts">
import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { mdiCartOutline, mdiDelete, mdiDotsVertical } from '@mdi/js'
import EmptyState from '@/components/EmptyState.vue'
import { useSnackbar } from '@/composables/useSnackbar'
import { useShoppingListStore, type SavedShoppingListItem } from '@/stores/shoppingList'
import { formatDateRange } from '@/utils/dateRange'

const route = useRoute()
const router = useRouter()
const store = useShoppingListStore()
const { showUndo } = useSnackbar()

const list = computed(() => store.getList(route.params.id as string))

const checkedCount = computed(() => list.value?.items.filter((item) => item.checked).length ?? 0)

function itemLabel(item: SavedShoppingListItem) {
  const parts: string[] = []
  if (item.quantity != null) parts.push(String(item.quantity))
  if (item.unit) parts.push(item.unit)
  parts.push(item.ingredient)
  return parts.join(' ')
}

function deleteList() {
  const current = list.value
  if (!current) return
  const removed = { ...current, items: current.items.map((item) => ({ ...item })) }
  store.removeList(removed.id)
  router.push({ name: 'shopping-list' })
  showUndo(`Deleted shopping list for ${formatDateRange(removed.startDate, removed.endDate)}`, () =>
    store.restoreList(removed)
  )
}
</script>

<template>
  <div>
    <v-container v-if="list">
      <div class="d-flex align-center mb-2">
        <div class="flex-grow-1">
          <h1 class="text-h6 detail-title">{{ formatDateRange(list.startDate, list.endDate) }}</h1>
          <p class="text-body-2 text-medium-emphasis mb-0">
            {{ checkedCount }} of {{ list.items.length }} bought
          </p>
        </div>
        <v-menu>
          <template #activator="{ props }">
            <v-btn
              v-bind="props"
              :icon="mdiDotsVertical"
              variant="text"
              aria-label="More shopping list actions"
              data-testid="shopping-list-actions"
            />
          </template>
          <v-list>
            <v-list-item
              :prepend-icon="mdiDelete"
              title="Delete"
              base-color="error"
              data-testid="delete-shopping-list"
              @click="deleteList"
            />
          </v-list>
        </v-menu>
      </div>

      <EmptyState
        v-if="list.items.length === 0"
        :icon="mdiCartOutline"
        headline="This shopping list is empty"
        supporting="No ingredients were planned for this period."
      />
      <v-list v-else>
        <v-list-item
          v-for="(item, index) in list.items"
          :key="index"
          :data-testid="`shopping-list-item-${index}`"
          @click="store.toggleItem(list.id, index)"
        >
          <template #prepend>
            <v-checkbox-btn
              :model-value="item.checked"
              @click.stop
              @update:model-value="store.toggleItem(list.id, index)"
            />
          </template>
          <v-list-item-title :class="{ 'text-disabled': item.checked }">
            {{ itemLabel(item) }}
          </v-list-item-title>
        </v-list-item>
      </v-list>
    </v-container>

    <v-container v-else>
      <EmptyState
        :icon="mdiCartOutline"
        headline="Shopping list not found"
        supporting="It may have been deleted."
      />
    </v-container>
  </div>
</template>
