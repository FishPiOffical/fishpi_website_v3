import { defineStore } from 'pinia'
import { createChatConnectionOwners } from '@/utils/chatConnectionOwners'
import { computed,ref,watch,onScopeDispose } from 'vue'
import type { RedPacketContent } from '@/api/fishpi'
import { parseChatShare } from '@/utils/chatShare'
import { type ChatCardData } from '@/utils/chatCard'
import {useV3ChatPublicationStore} from './v3ChatPublication'
import {useV3ChatOnlineStore} from './v3ChatOnline'
import {useV3ChatTimelineStore} from './v3ChatTimeline'
import type {ChatAppearance} from '@/utils/chatAppearance'
import type {ChatMessage} from '@/api/v3-chat-messages'

export type ChatStyle = 'classic' | 'modern'

export interface ChatLine {
  oId: string
  tail?: ChatMessage['tail']
  petStatus?: ChatMessage['petStatus']
  appearance?: ChatAppearance
  reactions?: ChatMessage['reactions']
  reactionsUnavailable?: boolean
  reactionReadStarted?: number
  userOId?: string
  userName: string
  userNickname?: string
  userAvatarURL?: string
  content?: string
  html?: string
  time?: string
  client?: string
  redPacket?: RedPacketContent
  envelope?: boolean
  card?: ChatCardData
  sysMetal?: unknown
}

export interface OnlineUser {
  userOId?: string
  oId?: string
  userName: string
  userAvatarURL?: string
  userNickname?: string
}

export function asV3Line(message:ChatMessage):ChatLine{
 const card=message.card
 const redPacket:RedPacketContent|undefined=message.type==='redPacket'?{
  msgType:'redPacket',type:String(card.type),money:Number(card.money),count:Number(card.count),got:Number(card.got),
  msg:String(card.message),senderId:message.author.id,redPacketSkinId:typeof card.redPacketSkinId==='string'?card.redPacketSkinId:undefined,
 }:undefined
 const publicCard:ChatCardData|undefined=message.type==='music'?{msgType:'music',title:String(card.title),source:String(card.source),coverURL:String(card.coverURL),from:String(card.from)}:message.type==='weather'?{msgType:'weather',date:String(card.date),weatherCode:String(card.weatherCode),max:String(card.max),min:String(card.min),t:String(card.t),st:String(card.st)}:undefined
 const displayCard=message.type==='text'?parseChatShare(message.content):publicCard
 const envelope=!!redPacket || (displayCard?.msgType==='share' && !!displayCard.gardenId)
 return{content:message.type==='text'?message.content:undefined,petStatus:message.petStatus,sysMetal:message.medals,tail:message.tail,appearance:message.appearance,reactions:message.reactions,reactionsUnavailable:message.reactionsUnavailable,reactionReadStarted:message.reactionReadStarted,oId:message.id,userOId:message.author.id,userName:message.author.userName,userNickname:message.author.userNickname,userAvatarURL:message.author.userAvatarURL,html:message.type==='text'?message.contentHtml:message.type==='unavailable'?'<p>当前消息不可读取</p>':undefined,time:Number.isFinite(new Date(message.createdAt).getTime())?new Date(message.createdAt).toISOString():'',client:message.client,redPacket,card:displayCard,envelope}
}

export const useChatStore = defineStore('chat', () => {
  const publication=useV3ChatPublicationStore(),timeline=useV3ChatTimelineStore(),online=useV3ChatOnlineStore()
  const chatStyle = ref<ChatStyle>('classic')
  function restoreStyle(){if(import.meta.env.SSR||typeof localStorage==='undefined')return;const saved=localStorage.getItem('fp_chat_style');if(saved==='classic'||saved==='modern')chatStyle.value=saved}
  // 时间线收到修改时替换消息对象。未变的消息复用原行，预览也无需反复解析同一份 HTML。
  const lines = new WeakMap<ChatMessage, ChatLine>()
  function lineFor(message: ChatMessage) {
    let line = lines.get(message)
    if (!line) {
      line = asV3Line(message)
      lines.set(message, line)
    }
    return line
  }
  const messages = computed(() => timeline.messages.map(lineFor))
  const previewMessages = computed(() => timeline.messages.slice(-10).reverse().map(lineFor))
  const onlines=computed<OnlineUser[]>(()=>online.users.map(u=>({userOId:u.id,userName:u.userName,userAvatarURL:u.userAvatarURL})))
  const discuss = computed(()=>timeline.topic)
  const connected = computed(()=>timeline.connected)
  const connecting = computed(()=>timeline.connecting)
  /** 浮动聊天窗正在展示聊天室；连接生命周期由各入口的使用权统一管理。 */
  const floatingChatroomOpen = ref(false)
  const sending=computed(()=>publication.busy)
  const loading = computed(()=>timeline.loading)
  const loadingMore = computed(()=>timeline.loadingMore)
  const hasMore = computed(()=>timeline.hasMore)
  const error=computed(()=>timeline.error)
  const nodeName = computed(() => timeline.nodeName)
  // 首页先收弹幕等事件。只有预览进入视口附近、打开聊天室或浮窗才需要历史、话题和名单。
  // 两类使用权分别保留原来的路由交接宽限期，不切断已有连接。
  let reading = false
  const consumers = createChatConnectionOwners(() => { void timeline.connect(false) }, () => timeline.disconnect())
  const readers = createChatConnectionOwners(() => {
    reading = true
    void timeline.connect()
    void online.connect()
  }, () => {
    reading = false
    timeline.pauseReads()
    online.disconnect()
  })
  function acquire(owner: string, eventsOnly = false) {
    consumers.acquire(owner)
    if (!eventsOnly) readers.acquire(owner)
  }
  function release(owner: string) {
    readers.release(owner)
    consumers.release(owner)
  }
  watch(() => timeline.connected, value => { if (value && reading) void online.connect() })
  onScopeDispose(() => { readers.dispose(); consumers.dispose() })

  async function loadMore(){await timeline.loadMore()}
  watch(()=>publication.currentMessage,message=>{if(message)timeline.upsertConfirmed(message)})
  async function refreshMessages(){await timeline.readLatest()}

  async function send(text:string,replyToMessageId?:string){return !!await publication.send(text,undefined,replyToMessageId)}
  function clearScreen(){timeline.clearVisible(10)}

  return {
    messages,
    previewMessages,
    onlines,
    onlineTotal:computed(()=>online.total),
    discuss,
    connected,
    connecting,
    floatingChatroomOpen,
    sending,
    loading,
    loadingMore,
    hasMore,
    error,
    nodeName,
    acquire,
    release,
    loadMore,
    refreshMessages,
    topicError:computed(()=>timeline.topicError),
    send,
    clearScreen,
    chatStyle,
    restoreStyle,
    setChatStyle(style: ChatStyle) {
      chatStyle.value = style
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem('fp_chat_style', style)
      }
    },
    toggleChatStyle() {
      const next = chatStyle.value === 'classic' ? 'modern' : 'classic'
      chatStyle.value = next
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem('fp_chat_style', next)
      }
    },
  }
})
