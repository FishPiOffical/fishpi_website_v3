import { defineAsyncComponent, type Component } from 'vue'
import AdModule from './modules/AdModule.vue'
import ActivityModule from './modules/ActivityModule.vue'
import BreezemoonsModule from './modules/BreezemoonsModule.vue'
import IncomeModule from './modules/IncomeModule.vue'
import MutesModule from './modules/MutesModule.vue'
import OnlineModule from './modules/OnlineModule.vue'
import ProfileModule from './modules/ProfileModule.vue'
import TopicModule from './modules/TopicModule.vue'
import { SIDEBAR_WIDGET_META, type ChatSidebarModuleId, type ChatSidebarModuleMeta } from './meta'

export interface ChatSidebarModule extends ChatSidebarModuleMeta {
  component: Component
}

const COMPONENTS: Record<ChatSidebarModuleId, Component> = {
  profile: ProfileModule,
  breezemoons: BreezemoonsModule,
  income: IncomeModule,
  topic: TopicModule,
  online: OnlineModule,
  activity: ActivityModule,
  appearance: defineAsyncComponent(() => import('./modules/AppearanceModule.vue')),
  ad: AdModule,
  mutes: MutesModule,
}

const SIDEBAR_WIDGETS: ChatSidebarModule[] = SIDEBAR_WIDGET_META.map((m) => ({
  ...m,
  component: COMPONENTS[m.id],
}))

export function sidebarModule(id: string): ChatSidebarModule | undefined {
  return SIDEBAR_WIDGETS.find((m) => m.id === id)
}
