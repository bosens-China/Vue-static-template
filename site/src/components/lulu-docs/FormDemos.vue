<script setup lang="ts">
import CheckboxStatesDemo from '@/content/lulu/components/checkbox/demos/checkbox-states.vue'
import FormLayoutSizeDemo from '@/content/lulu/components/form/demos/form-layout-size.vue'
import FormFullValidationDemo from '@/content/lulu/components/form/demos/full-validation.vue'
import InputBasicIconsDemo from '@/content/lulu/components/input/demos/basic-icons.vue'
import InputSizesStatesDemo from '@/content/lulu/components/input/demos/sizes-states.vue'
import TextareaBasicDemo from '@/content/lulu/components/input/demos/textarea-basic.vue'
import TextareaStatesDemo from '@/content/lulu/components/input/demos/textarea-states.vue'
import RadioGroupDemo from '@/content/lulu/components/radio/demos/group.vue'
import RangeInteractiveDemo from '@/content/lulu/components/range/demos/range-interactive.vue'
import SegmentedBasicDemo from '@/content/lulu/components/segmented/demos/segmented-basic.vue'
import SelectBasicDemo from '@/content/lulu/components/select/demos/select-basic.vue'
import SwitchInteractiveDemo from '@/content/lulu/components/switch/demos/switch-interactive.vue'

const { slug, demoId } = defineProps<{
  slug: string
  demoId: string
}>()
</script>

<template>
  <div class="demo-host">
    <InputBasicIconsDemo v-if="slug === 'lu-input' && demoId === 'basic-icons'" />
    <InputSizesStatesDemo v-else-if="slug === 'lu-input' && demoId === 'sizes-states'" />
    <TextareaBasicDemo v-else-if="slug === 'lu-input' && demoId === 'textarea-basic'" />
    <TextareaStatesDemo v-else-if="slug === 'lu-input' && demoId === 'textarea-states'" />
    <CheckboxStatesDemo v-else-if="slug === 'lu-checkbox' && demoId === 'checkbox-states'" />
    <RadioGroupDemo v-else-if="slug === 'lu-radio' && demoId === 'group'" />
    <SwitchInteractiveDemo v-else-if="slug === 'lu-switch' && demoId === 'switch-interactive'" />
    <SelectBasicDemo v-else-if="slug === 'lu-select' && demoId === 'select-basic'" />
    <RangeInteractiveDemo v-else-if="slug === 'lu-range' && demoId === 'range-interactive'" />
    <FormFullValidationDemo v-else-if="slug === 'lu-form' && demoId === 'full-validation'" />
    <FormLayoutSizeDemo v-else-if="slug === 'lu-form' && demoId === 'form-layout-size'" />
    <SegmentedBasicDemo v-else-if="slug === 'lu-segmented' && demoId === 'segmented-basic'" />
  </div>
</template>
