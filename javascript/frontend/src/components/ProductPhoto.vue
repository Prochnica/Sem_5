<script setup>
import { onBeforeUnmount, ref, watch } from 'vue'

const props = defineProps({
  src: { type: String, required: true },
  alt: { type: String, required: true },
  fallback: { type: String, required: true },
  backgroundColor: { type: String, required: true },
  frameClass: { type: String, default: 'aspect-[4/3]' },
  letterClass: { type: String, default: 'text-6xl' },
})

const shownSrc = ref(props.src)
const failed = ref(false)
let timer

function show(src) {
  clearTimeout(timer)
  shownSrc.value = src
  failed.value = false
  if (!src.includes('placeholdr.dev')) {
    return
  }

  timer = setTimeout(() => {
    const joiner = src.includes('?') ? '&' : '?'
    shownSrc.value = `${src}${joiner}reload=1`
  }, 6000)
}

watch(() => props.src, show, { immediate: true })

onBeforeUnmount(() => {
  clearTimeout(timer)
})
</script>

<template>
  <div class="relative flex items-center justify-center overflow-hidden" :class="frameClass" :style="{ background: backgroundColor }">
    <template v-if="failed">
      <span class="emarket-stripe absolute inset-0"></span>
      <span class="font-display relative text-paper" :class="letterClass">{{ fallback }}</span>
    </template>
    <img
      v-else
      :src="shownSrc"
      :alt="alt"
      class="absolute inset-0 h-full w-full object-cover"
      @error="failed = true"
    />
  </div>
</template>

<style scoped>
.emarket-stripe {
  background: repeating-linear-gradient(
    135deg,
    transparent,
    transparent 10px,
    rgb(255 255 255 / 0.22) 10px,
    rgb(255 255 255 / 0.22) 11px
  );
}
</style>
