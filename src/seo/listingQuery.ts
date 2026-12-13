import type { ArticleFeedKind } from '@/api/fishpi'
import type { ColumnOrder } from '@/api/v3-article-list'

/** 与列表接口的页码上限一致。重复参数、非十进制整数和越界值统一回到第一页。 */
export function listingPage(raw: unknown) {
  return typeof raw === 'string' && /^[1-9]\d{0,7}$/.test(raw) && Number(raw) <= 42_949_672 ? Number(raw) : 1
}

export function listingOrder(kind: ArticleFeedKind, raw: unknown): ColumnOrder {
  return kind === 'long' && raw === 'hot' ? 'hot' : 'recent'
}
