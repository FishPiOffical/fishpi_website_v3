export const valleyRoutes = ['foot', 'pet', 'cart'] as const
export const dishes = ['clear-cup', 'pepper-skewer', 'kelp-pot'] as const
export const townStops = ['home', 'farm', 'valley', 'pond', 'delivery', 'market'] as const

// 题码的第一版使用这一顺序。已分享的老题卡也要能重开。
export const exhibits = ['pinwheel', 'basket', 'bamboo', 'boat', 'mail', 'bowl'] as const
export const exhibitCovers = ['snow', 'lamp', 'pine'] as const
export type Curio = typeof exhibits[number]
export type ExhibitCover = typeof exhibitCovers[number]
export type Riddle = readonly [Curio, Curio, Curio]
