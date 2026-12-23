import type { CropId } from '@/api/v3-farm'
import type { TrialCrop } from '@/api/v3-farm-trial'

export const heirlooms = {
  scallion: {
    name: '稻香葱', dish: '葱香饭团', guest: '船工阿渡',
    hint: '明早要撑头班船。稻田里接着种的葱，拌进饭里最香。',
    ask: '留两个饭团给我吧。过了芦苇荡，再慢慢吃。',
    thanks: '船刚离岸就吃完了。明天得多带一个，留到对岸！',
  },
  tomato: {
    name: '霞纹番茄', dish: '番茄米汤', guest: '灯匠棠姨',
    hint: '稻茬上长出的番茄带着金纹，熬进米汤里像一盏灯。',
    ask: '给桥头挂完最后一盏灯，正想喝碗热米汤。',
    thanks: '这碗汤暖到了指尖。瞧，今晚的灯也染上了番茄色。',
  },
} as const

// 仅预告当前搭配，能否记入手记以收获后的农场快照为准。
export function trialResult(previous?: CropId | null, crop?: CropId): TrialCrop | undefined {
  if (previous === 'rice' && (crop === 'scallion' || crop === 'tomato')) return crop
}
