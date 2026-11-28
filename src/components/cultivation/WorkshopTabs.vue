<script setup lang="ts" generic="T extends string">
const props = defineProps<{ options: readonly T[]; label: string; names?: Partial<Record<T, string>> }>()
const selected = defineModel<T>({ required: true })

function navigate(event: KeyboardEvent, index: number) {
  const last = props.options.length - 1
  let next: number
  switch (event.key) {
    case 'ArrowLeft': next = index === 0 ? last : index - 1; break
    case 'ArrowRight': next = index === last ? 0 : index + 1; break
    case 'Home': next = 0; break
    case 'End': next = last; break
    default: return
  }
  event.preventDefault()
  const tab = event.currentTarget as HTMLButtonElement
  const sibling = tab.parentElement?.querySelectorAll<HTMLButtonElement>('[role=tab]')[next]
  sibling?.focus()
  selected.value = props.options[next]!
}
</script>
<template>
  <div class="cult-tab-strip" role="tablist" :aria-label="label">
    <button v-for="(option,index) in options" :key="option" type="button" role="tab" class="cult-tab-choice"
      :aria-selected="selected === option" :tabindex="selected === option ? 0 : -1"
      @click="selected = option" @keydown="navigate($event, index)">{{ names?.[option] ?? option }}</button>
  </div>
</template>
