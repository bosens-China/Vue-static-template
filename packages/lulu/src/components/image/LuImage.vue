<script setup lang="ts">
import LuImagePreview from './LuImagePreview.vue'

const {
  src,
  alt = '',
  caption = '',
  aspectRatio = 'auto',
  fit = 'cover',
  radius = '',
  width = '',
  height = '',
  loading = 'lazy',
  preview = false,
} = defineProps<{
  src: string
  alt?: string
  caption?: string
  aspectRatio?: '16/9' | '4/3' | '1/1' | 'auto' | (string & {})
  fit?: 'cover' | 'contain'
  radius?: string
  width?: string
  height?: string
  loading?: 'lazy' | 'eager'
  preview?: boolean
}>()
</script>

<template>
  <figure
    class="lu-image"
    :style="
      [width ? `width: ${width}` : '', radius ? `--lu-image-radius: ${radius}` : '']
        .filter(Boolean)
        .join('; ') || undefined
    "
  >
    <LuImagePreview
      v-if="preview"
      :src="src"
      :alt="alt"
      :caption="caption"
      :aspect-ratio="aspectRatio"
      :fit="fit"
      :height="height"
      :loading="loading"
    />
    <div
      v-else
      class="lu-image-frame"
      :style="
        [
          aspectRatio && aspectRatio !== 'auto' ? `aspect-ratio: ${aspectRatio}` : '',
          height ? `height: ${height}` : '',
        ]
          .filter(Boolean)
          .join('; ') || undefined
      "
    >
      <img
        class="lu-image-img"
        :class="fit === 'contain' ? 'lu-image-img--contain' : undefined"
        :src="src"
        :alt="alt"
        :loading="loading"
      />
    </div>

    <figcaption v-if="caption" class="lu-image-caption">{{ caption }}</figcaption>
  </figure>
</template>

<style scoped>
.lu-image {
  margin: 0;
  display: flex;
  flex-direction: column;
  gap: 8px;
  max-width: 100%;
}

.lu-image-frame {
  position: relative;
  display: block;
  width: 100%;
  padding: 0;
  border: 1px solid var(--lu-image-border, var(--ui-light-border, #ededef));
  border-radius: var(--lu-image-radius, calc(var(--ui-radius, 4px) + 2px));
  background-color: var(--ui-light, #f7f9fa);
  overflow: hidden;
}

.lu-image-img {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.lu-image-img--contain {
  object-fit: contain;
}

.lu-image-caption {
  font-size: 12.5px;
  line-height: 1.5;
  color: var(--ui-gray, #767f90);
  text-align: center;
}
</style>
