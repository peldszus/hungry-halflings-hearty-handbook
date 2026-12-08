<script setup lang="ts">
import { ref, computed } from 'vue'
import { mdiDotsVertical, mdiCog, mdiDownload, mdiUpload, mdiPaperclip } from '@mdi/js'
import ThemeMenuItems from './ThemeMenuItems.vue'
import { useRecipesStore } from '@/stores/recipes'
import { useMealPlanStore } from '@/stores/mealPlan'
import { useShoppingListStore } from '@/stores/shoppingList'
import {
  buildBackup,
  downloadBackup,
  parseBackup,
  summarize,
  type BackupData,
  type DatabaseStats,
} from '@/utils/dataTransfer'

const props = defineProps<{
  iconType?: 'kebab' | 'settings'
}>()

const recipesStore = useRecipesStore()
const mealPlanStore = useMealPlanStore()
const shoppingListStore = useShoppingListStore()

const menuIcon = computed(() => (props.iconType === 'settings' ? mdiCog : mdiDotsVertical))

const importDialog = ref(false)
const selectedFile = ref<File | null>(null)
const parsedBackup = ref<BackupData | null>(null)
const importError = ref('')

const fileStats = computed<DatabaseStats | null>(() =>
  parsedBackup.value
    ? summarize(
        parsedBackup.value.recipes,
        parsedBackup.value.mealPlan,
        parsedBackup.value.shoppingLists
      )
    : null
)

const currentStats = computed<DatabaseStats>(() =>
  summarize(recipesStore.recipes, mealPlanStore.entries, shoppingListStore.savedLists)
)

function formatDate(value: string | undefined): string {
  if (!value) return '—'
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString()
}

function exportData() {
  downloadBackup(
    buildBackup(
      recipesStore.recipes,
      mealPlanStore.entries,
      new Date().toISOString(),
      shoppingListStore.savedLists
    )
  )
}

function resetImport() {
  selectedFile.value = null
  parsedBackup.value = null
  importError.value = ''
}

function openImportDialog() {
  resetImport()
  importDialog.value = true
}

function closeImportDialog() {
  importDialog.value = false
  resetImport()
}

async function onFileSelected(file: File | null) {
  parsedBackup.value = null
  importError.value = ''
  if (!file) return
  const text = await file.text()
  const result = parseBackup(text)
  if ('error' in result) {
    importError.value = result.error
  } else {
    parsedBackup.value = result.data
  }
}

function confirmImport() {
  if (!parsedBackup.value) return
  recipesStore.replaceAll(parsedBackup.value.recipes)
  mealPlanStore.replaceAll(parsedBackup.value.mealPlan)
  shoppingListStore.replaceAll(parsedBackup.value.shoppingLists)
  closeImportDialog()
}

defineExpose({
  importDialog,
  parsedBackup,
  importError,
  fileStats,
  exportData,
  openImportDialog,
  onFileSelected,
  confirmImport,
  closeImportDialog,
})
</script>

<template>
  <v-menu>
    <template #activator="{ props: menuProps }">
      <v-btn :icon="menuIcon" v-bind="menuProps" aria-label="Menu" />
    </template>
    <v-list density="compact">
      <v-list-subheader>Theme</v-list-subheader>
      <ThemeMenuItems />

      <v-divider class="my-1" />

      <v-list-subheader>Data</v-list-subheader>
      <v-list-item
        :prepend-icon="mdiDownload"
        title="Export data"
        data-testid="export-data"
        @click="exportData"
      />
      <v-list-item
        :prepend-icon="mdiUpload"
        title="Import data"
        data-testid="import-data"
        @click="openImportDialog"
      />
    </v-list>
  </v-menu>

  <v-dialog v-model="importDialog" max-width="520" @update:model-value="(v) => !v && resetImport()">
    <v-card>
      <v-card-title>Import data</v-card-title>
      <v-card-text>
        <v-file-input
          label="Select backup file"
          accept=".json,application/json"
          :prepend-icon="mdiPaperclip"
          density="compact"
          :model-value="selectedFile"
          @update:model-value="
            (f) => {
              selectedFile = Array.isArray(f) ? (f[0] ?? null) : f
              onFileSelected(selectedFile)
            }
          "
        />

        <v-alert v-if="importError" type="error" data-testid="import-error">
          {{ importError }}
        </v-alert>

        <template v-if="fileStats">
          <v-alert type="warning" class="mb-4">
            Importing irreversibly replaces your entire database.
          </v-alert>

          <v-table density="compact" data-testid="import-preview">
            <thead>
              <tr>
                <th></th>
                <th class="text-right">Current</th>
                <th class="text-right">In file</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>Recipes</td>
                <td class="text-right">{{ currentStats.recipeCount }}</td>
                <td class="text-right">{{ fileStats.recipeCount }}</td>
              </tr>
              <tr>
                <td>Planned meals</td>
                <td class="text-right">{{ currentStats.plannedMealCount }}</td>
                <td class="text-right">{{ fileStats.plannedMealCount }}</td>
              </tr>
              <tr>
                <td>Shopping lists</td>
                <td class="text-right">{{ currentStats.shoppingListCount }}</td>
                <td class="text-right">{{ fileStats.shoppingListCount }}</td>
              </tr>
              <tr>
                <td>Last planned meal</td>
                <td class="text-right">{{ formatDate(currentStats.lastMealDate) }}</td>
                <td class="text-right">{{ formatDate(fileStats.lastMealDate) }}</td>
              </tr>
              <tr>
                <td>Exported</td>
                <td class="text-right">—</td>
                <td class="text-right">{{ formatDate(parsedBackup?.exportedAt) }}</td>
              </tr>
            </tbody>
          </v-table>
        </template>
      </v-card-text>
      <v-card-actions>
        <v-spacer />
        <v-btn variant="text" @click="closeImportDialog">Cancel</v-btn>
        <v-btn
          v-if="fileStats"
          color="error"
          variant="text"
          data-testid="confirm-import"
          @click="confirmImport"
        >
          Overwrite
        </v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>
</template>
