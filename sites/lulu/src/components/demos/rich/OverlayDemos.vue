<script setup lang="ts">
import DialogConfirmDangerDemo from '@/content/components/dialog/demos/confirm-danger.vue'
import DrawerPlacementsDemo from '@/content/components/drawer/demos/drawer-placements.vue'
import DropBasicDemo from '@/content/components/drop/demos/drop-basic.vue'
import PopoverBasicDemo from '@/content/components/popover/demos/popover-basic.vue'

const { slug, demoId } = defineProps<{
  slug: string
  demoId: string
}>()
</script>

<template>
  <div class="demo-host">
    <DrawerPlacementsDemo v-if="slug === 'lu-drawer' && demoId === 'drawer-placements'" />
    <DialogConfirmDangerDemo v-else-if="slug === 'lu-dialog' && demoId === 'confirm-danger'" />
    <DropBasicDemo v-else-if="slug === 'lu-drop' && demoId === 'drop-basic'" />
    <PopoverBasicDemo v-else-if="slug === 'lu-popover' && demoId === 'popover-basic'" />
  </div>
</template>
