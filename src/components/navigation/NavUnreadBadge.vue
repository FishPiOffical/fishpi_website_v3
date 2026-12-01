<script setup lang="ts">
defineProps<{ count: number }>()
</script>

<template>
  <span v-if="count > 0" class="nav-unread-badge" aria-hidden="true">{{ count > 99 ? '99+' : count }}</span>
</template>

<style scoped>
.nav-unread-badge {
  position: absolute;
  top: -2px;
  right: -3px;
  display: grid;
  place-items: center;
  box-sizing: border-box;
  min-width: 18px;
  height: 18px;
  padding: 0 3px;
  border: 2px solid var(--fp-nav);
  border-radius: 999px;
  background: var(--fp-accent);
  color: #fff;
  font-size: 10px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  line-height: 1;
  pointer-events: none;
}
</style>
