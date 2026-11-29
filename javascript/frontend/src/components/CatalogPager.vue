<script setup>
defineProps({
  page: { type: Number, required: true },
  pageCount: { type: Number, required: true },
})

defineEmits(['go'])
</script>

<template>
  <nav v-if="pageCount > 1" class="mt-8 flex flex-wrap items-center gap-2" aria-label="Strony">
    <button
      type="button"
      class="border border-line bg-card px-3 py-2 text-sm font-semibold disabled:cursor-default disabled:opacity-40"
      :disabled="page <= 1"
      @click="$emit('go', page - 1)"
    >
      Poprzednia
    </button>
    <button
      v-for="number in pageCount"
      :key="number"
      type="button"
      class="min-w-10 border px-3 py-2 text-sm font-semibold"
      :class="number === page ? 'border-ink bg-ink text-paper' : 'border-line bg-card'"
      :aria-current="number === page ? 'page' : undefined"
      @click="$emit('go', number)"
    >
      {{ number }}
    </button>
    <button
      type="button"
      class="border border-line bg-card px-3 py-2 text-sm font-semibold disabled:cursor-default disabled:opacity-40"
      :disabled="page >= pageCount"
      @click="$emit('go', page + 1)"
    >
      Następna
    </button>
  </nav>
</template>
