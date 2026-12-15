<script setup lang="ts">
defineProps<{ name: string }>()
</script>

<template>
  <span class="gp-material" aria-hidden="true">
    <svg viewBox="0 0 40 40" fill="none" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round">
      <g v-if="name.includes('芦苇')">
        <path d="M22 36 12 10M22 35 26 5" stroke="#326450" />
        <path d="M21 34Q9 31 6 18Q18 23 21 34" fill="#6d9945" />
        <path d="M20 36Q21 25 34 17Q32 32 20 36" fill="#367c60" />
        <path d="M11 7 14 15M26 5 25 13" stroke="#b67636" stroke-width="5.5" />
        <path d="M10 7 11 10M25 5 24.5 8" stroke="#fae19b" />
      </g>
      <g v-else-if="name.includes('种子')">
        <path d="M19 26Q26 11 18 6" stroke="#386b3b" />
        <path d="M22 19Q19 5 36 6Q35 21 22 19" fill="#45935b" />
        <path d="M19 18Q19 4 4 5Q6 20 19 18" fill="#8fba43" />
        <path d="M21 20 30 11M18 17 10 10" stroke="#ddedac" />
        <path d="M7 29Q9 20 22 22Q35 21 31 29Q28 37 16 36Q6 36 7 29" fill="#af713c" />
        <path d="M12 30Q13 25 20 25" stroke="#fcd995" stroke-width="3" />
      </g>
      <g v-else-if="name.includes('贝')">
        <path d="M17 32Q2 22 4 16Q5 11 10 10Q13 5 18 7Q23 3 27 8Q34 7 34 14Q40 20 24 32L24 35H15Z" fill="#f3a581" stroke="#c56954" />
        <path d="M17 30 8 16M19 30 15 11M21 30 23 10M23 30 31 15" stroke="#fff3cb" stroke-width="2.2" />
      </g>
      <path v-else d="M6 11 20 4 34 11V29L20 36 6 29ZM6 11 20 18 34 11M20 18V36" stroke="#367c60" />
    </svg>
  </span>
</template>
<style scoped>
.gp-material { display: grid; place-items: center; width: 46px; height: 46px; flex: none; border-radius: 12px; background: #f5f1dc; }
svg { width: 36px; }
</style>
