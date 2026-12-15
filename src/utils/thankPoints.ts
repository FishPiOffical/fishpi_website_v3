import type { InteractionResource } from '@/api/v3-article-interactions'

const allowed: Record<InteractionResource, readonly number[]> = {
  articles: [5, 10, 20, 50],
  comments: [3, 5, 15],
}

export function validThankPoint(resource: InteractionResource, value: unknown): value is number {
  return typeof value === 'number' && allowed[resource]?.includes(value) === true
}

/** 旧服务只提供默认价，不能凭本地档位推断它支持按档扣款。 */
export function thankPrices(resource: InteractionResource, state: Record<string, unknown>, invalid: () => Error) {
  const { thankPoint, thankPointOptions: options } = state
  if (typeof thankPoint !== 'number' || !Number.isSafeInteger(thankPoint) || thankPoint < 0) throw invalid()
  if (options === undefined) return { thankPoint }
  if (!Array.isArray(options) || options.length > allowed[resource].length ||
      !options.every(value => validThankPoint(resource, value)) || new Set(options).size !== options.length ||
      (thankPoint === 0 ? options.length !== 0 : !options.includes(thankPoint))) throw invalid()
  return { thankPoint, thankPointOptions: [...options] as number[] }
}
