import { ref, watch } from 'vue'
import { defineStore } from 'pinia'
import type { Album, Arrangement } from '@/api/v3-town-album'
import { useTownStore } from '@/stores/town'
import type { Chapter } from './pages'

function initial(): Arrangement {
  return { snow: 'cat', seat: 'yard', note: 'home', spring: null, summer: null, autumn: null, stamp: null }
}

// 去谷里或夜市再回来时，保留这次排版。没有本地存档，刷新、退出或换号后以服务端为准。
export const useAlbumDraft = defineStore('townAlbumDraft', () => {
  const game = useTownStore()
  const layout = ref(initial())
  const page = ref<Chapter>('winter')
  const editing = ref(false)
  const edition = ref<number>()

  function reset() {
    layout.value = initial()
    editing.value = false
    edition.value = undefined
    page.value = 'winter'
  }
  watch(() => game.identity, reset, { flush: 'sync' })

  function open(saved: Album | null, edit = !saved) {
    if (saved) {
      const { snow, seat, note, spring, summer, autumn, stamp } = saved
      layout.value = { snow, seat, note, spring, summer, autumn, stamp }
    } else layout.value = initial()
    edition.value = saved?.edition ?? 0
    editing.value = edit
    page.value = 'winter'
  }

  return { layout, page, editing, edition, open }
})
