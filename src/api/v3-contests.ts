import { ApiError, getAccessToken, getAuthContextVersion, request } from './http'
import { decodeV3ContentPage } from './v3-content'

const phases = ['SUBMIT', 'REVIEW', 'VOTING', 'VERIFY', 'PUBLISHED'] as const
const formats = ['TEXT', 'IMAGE', 'MIXED', 'OPTION'] as const
export type ContestPhase = typeof phases[number]
export type ContestFormat = typeof formats[number]

export interface ContestSummary {
  id: string
  title: string
  description: string
  phase: ContestPhase
  format: ContestFormat
  groupSize: number
  maxChoices: number
  minReviews: number
  accountDays: number
  activeDays: number
  submitUntil: number
  voteFrom: number
  voteUntil: number
  extensionDays: number
  extended: boolean
  award: string
  winners: number
  createdAt: number
}
export interface ContestPage {
  list: ContestSummary[]
  pagination: { p: number; size: number; total: number; pageCount: number }
}
export interface ContestWork {
  title: string
  content: string
  imageUrl: string
}
export interface ContestEntryInput extends ContestWork {
  version: number
}
export interface ContestEntry extends ContestEntryInput {
  id: string
  status: 'PENDING' | 'APPROVED' | 'REJECTED'
  reason: string
}
export interface ContestBallot {
  status: 'DRAWN' | 'VOTED' | 'ABSTAIN' | 'VOID'
  version: number
  reason: string
  appeal: string
  appealResolved: boolean
  items?: ContestWork[]
  choices?: number[]
}
export interface ContestResultItem extends ContestWork {
  authorName: string
  supports: number
  reviews: number
  rank: number
  winner: boolean
}
export interface ContestResults {
  ranked: boolean
  validBallots: number
  items: ContestResultItem[]
}
export interface ContestDetail {
  contest: ContestSummary
  eligible: boolean
  myEntry: ContestEntry | null
  showcase?: ContestWork[]
  ballot: ContestBallot | null
  results: ContestResults | null
}
export type ContestCommand =
  | { kind: 'entry'; input: ContestEntryInput }
  | { kind: 'draw' }
  | { kind: 'ballot'; choices: number[]; version: number }
  | { kind: 'appeal'; reason: string }

const root = '/api/v3/contests'
const validId = (id: unknown): id is string => typeof id === 'string' && /^[1-9]\d{0,18}$/.test(id)
const imagePattern = /^https:\/\/file\.fishpi\.cn\/(?:f|[a-z0-9][a-z0-9-]{1,63}\/files)\/(\d{4}\/\d{2}\/\d{2}\/[1-9]\d{0,17}\.(?:png|gif|jpe?g|webp))$/
const invalid = () => new ApiError('评选数据不完整，请重新读取', 502, 'invalid_response')
const badInput = (message: string) => new ApiError(message, 422, 'invalid_request')

// 个性域名路径可能含有投稿人名字。只接受站内文件，预览、盲选与提交共用标准路径。
function imagePath(value: unknown) {
  if (value === '') return ''
  const match = typeof value === 'string' && value.length <= 512 && imagePattern.exec(value)
  return match ? 'https://file.fishpi.cn/f/' + match[1] : null
}
export function canonicalContestImage(raw: string): string {
  const result = imagePath(raw)
  if (result === null) throw badInput('请使用站内图床上传的 PNG、GIF、JPEG 或 WebP 图片')
  return result
}

type Row = Record<string, unknown>
function row(value: unknown): Row {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw invalid()
  return value as Row
}
function text(value: unknown, max: number, required = false) {
  if (typeof value !== 'string' || value.length > max || (required && !value.trim())) throw invalid()
  return value
}
function bool(value: unknown) {
  if (typeof value !== 'boolean') throw invalid()
  return value
}
function count(value: unknown, min = 0, max = Number.MAX_SAFE_INTEGER) {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < min || value > max) throw invalid()
  return value
}
function oneOf<const T extends string>(value: unknown, allowed: readonly T[]): T {
  if (!allowed.some(item => item === value)) throw invalid()
  return value as T
}
function summary(r: Row): ContestSummary {
  if (!validId(r.id)) throw invalid()
  const format = oneOf(r.format, formats)
  const groupSize = count(r.groupSize, 2, 12)
  const dateLimit = 253402300799999
  const submitUntil = count(r.submitUntil, 0, dateLimit)
  const voteFrom = count(r.voteFrom, 1, dateLimit)
  const voteUntil = count(r.voteUntil, 1, dateLimit)
  if ((format === 'OPTION') !== (submitUntil === 0) || submitUntil >= voteFrom || voteFrom >= voteUntil) throw invalid()
  return {
    id: r.id, title: text(r.title, 80, true), description: text(r.description, 2000, true),
    format, phase: oneOf(r.phase, phases), groupSize, maxChoices: count(r.maxChoices, 1, groupSize - 1),
    minReviews: count(r.minReviews, 1, 10000), accountDays: count(r.accountDays, 0, 3650),
    activeDays: count(r.activeDays, 0, 30), submitUntil, voteFrom, voteUntil,
    extensionDays: count(r.extensionDays, 0, 14), extended: bool(r.extended), award: text(r.award, 200),
    winners: count(r.winners, 1, 20), createdAt: count(r.createdAt, 0, dateLimit),
  }
}

// 不展开响应原对象，盲选作品没有作者、作品 ID、得票或排名。
function work(r: Row, format: ContestFormat): ContestWork {
  const imageUrl = imagePath(r.imageUrl)
  if (imageUrl === null || !!imageUrl !== (format === 'IMAGE' || format === 'MIXED')) throw invalid()
  const content = text(r.content, 12000, format === 'TEXT' || format === 'MIXED')
  return { title: text(r.title, 80, true), content, imageUrl }
}
function entry(r: Row, format: ContestFormat): ContestEntry {
  if (!validId(r.id) || format === 'OPTION') throw invalid()
  return {
    ...work(r, format), id: r.id, status: oneOf(r.status, ['PENDING', 'APPROVED', 'REJECTED']),
    reason: text(r.reason, 300), version: count(r.version, 1),
  }
}
function validChoices(value: unknown, groupSize: number, maxChoices: number): value is number[] {
  return Array.isArray(value) && value.length <= maxChoices && new Set(value).size === value.length &&
    Array.from(value).every(n => Number.isInteger(n) && n >= 0 && n < groupSize)
}
function ballot(r: Row, contest: ContestSummary): ContestBallot {
  const state: ContestBallot = {
    status: oneOf(r.status, ['DRAWN', 'VOTED', 'ABSTAIN', 'VOID']), version: count(r.version, 1),
    reason: text(r.reason, 300), appeal: text(r.appeal, 300), appealResolved: bool(r.appealResolved),
  }
  if (contest.phase !== 'VOTING' || state.status === 'VOID') return state
  if (!Array.isArray(r.items) || r.items.length !== contest.groupSize ||
      !validChoices(r.choices, contest.groupSize, contest.maxChoices) ||
      (state.status === 'VOTED') !== (r.choices.length > 0)) throw invalid()
  state.items = r.items.map(item => work(row(item), contest.format))
  state.choices = [...r.choices]
  return state
}
function results(r: Row, format: ContestFormat): ContestResults {
  const ranked = bool(r.ranked)
  const validBallots = count(r.validBallots)
  if (!Array.isArray(r.items) || r.items.length > 200) throw invalid()
  const items = r.items.map(item => {
    const score = row(item)
    const reviews = count(score.reviews, 0, validBallots)
    const supports = count(score.supports, 0, reviews)
    const rank = count(score.rank, ranked ? 1 : 0, ranked ? 200 : 0)
    const winner = bool(score.winner)
    if (winner && (!ranked || !supports)) throw invalid()
    return { ...work(score, format), authorName: text(score.authorName, 255), reviews, supports, rank, winner }
  })
  return { ranked, validBallots, items }
}

async function data(path: string, init: RequestInit) {
  if (import.meta.env.SSR || !getAccessToken()) throw new ApiError('登录后可参与评选', 401)
  const context = getAuthContextVersion()
  const response = row(await request(path, { ...init, cache: 'no-store' }))
  if (init.signal?.aborted || context !== getAuthContextVersion() || !getAccessToken()) {
    throw new ApiError('评选请求已取消', 0, 'aborted')
  }
  if (response.code !== 0) throw invalid()
  return row(response.data)
}

export async function fetchContests(page = 1, phase: ContestPhase | 'ALL' = 'ALL', signal?: AbortSignal): Promise<ContestPage> {
  if (!Number.isSafeInteger(page) || page < 1 || page > 42949672 || (phase !== 'ALL' && !phases.includes(phase))) {
    throw badInput('评选页码或阶段不合法')
  }
  const response = await data(`${root}?p=${page}&phase=${phase}`, { signal })
  const { list, pagination } = decodeV3ContentPage(response)
  if (pagination.p !== page || pagination.size !== 20 || list.length !== Math.max(0, Math.min(20, pagination.total - (page - 1) * 20))) throw invalid()
  const summaries = list.map(summary)
  if (new Set(summaries.map(item => item.id)).size !== summaries.length ||
    (phase !== 'ALL' && summaries.some(item => item.phase !== phase))) throw invalid()
  return { list: summaries, pagination }
}

export async function fetchContest(id: string, signal?: AbortSignal): Promise<ContestDetail> {
  if (!validId(id)) throw badInput('评选编号不合法')
  const response = await data(`${root}/${id}`, { signal })
  const contest = summary(row(response.contest))
  const eligible = bool(response.eligible)
  if (contest.id !== id || (!eligible && response.ballot !== null) ||
      (contest.phase === 'PUBLISHED') !== (response.results !== null)) throw invalid()
  // 旧版服务端未提供展览时隐藏该区，不能把缺字段解释为零件作品。
  const preview = contest.format !== 'OPTION' && (contest.phase === 'SUBMIT' || contest.phase === 'REVIEW')
  const items = preview ? response.showcase : undefined
  if (items !== undefined && (!Array.isArray(items) || items.length > 200)) throw invalid()
  return {
    contest, eligible,
    ...(items === undefined ? {} : { showcase: items.map(item => work(row(item), contest.format)) }),
    myEntry: response.myEntry === null ? null : entry(row(response.myEntry), contest.format),
    ballot: response.ballot === null ? null : ballot(row(response.ballot), contest),
    results: response.results === null ? null : results(row(response.results), contest.format),
  }
}

function checkVersion(value: number, minimum: number) {
  if (!Number.isInteger(value) || value < minimum || value > 2147483646) throw badInput('请刷新后核对版本')
}

function inputText(value: string, limit: number, multiline: boolean) {
  if (typeof value !== 'string' || value.length > limit || /[\uD800-\uDFFF]/u.test(value) ||
      /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f]/.test(value) ||
      (!multiline && /[\n\r\t]/.test(value))) throw badInput('请检查文字长度和特殊字符')
  return value
}

// 每次新操作只复制接口允许的字段，尤其不能把整份选票或作者资料发回去。
function contestCommand(command: ContestCommand): ContestCommand {
  switch (command.kind) {
    case 'entry': {
      const { version, imageUrl } = command.input
      checkVersion(version, 0)
      const title = inputText(command.input.title, 80, false)
      const content = inputText(command.input.content, 12000, true)
      if (!title.trim() || (!content.trim() && !imageUrl)) throw badInput('请填写标题和作品内容')
      const input = Object.freeze({ title, content, imageUrl: canonicalContestImage(imageUrl), version })
      return Object.freeze({ kind: 'entry', input })
    }
    case 'draw':
      return Object.freeze({ kind: 'draw' })
    case 'ballot': {
      checkVersion(command.version, 1)
      if (!validChoices(command.choices, 12, 11)) throw badInput('选项重复或位置不合法')
      const choices = [...command.choices]
      Object.freeze(choices)
      return Object.freeze({ kind: 'ballot', choices, version: command.version })
    }
    case 'appeal': {
      const reason = inputText(command.reason, 300, true)
      if (!reason.trim()) throw badInput('请填写申诉理由')
      return Object.freeze({ kind: 'appeal', reason })
    }
    default:
      throw badInput('评选操作不合法')
  }
}

export function prepareContestWrite(id: string, input: ContestCommand, key: string) {
  if (!validId(id) || !/^[a-zA-Z0-9._:-]{1,128}$/.test(key)) throw badInput('评选操作编号不合法')
  const command = contestCommand(input)
  const { kind, ...fields } = command
  const body = JSON.stringify(command.kind === 'entry' ? command.input : fields)
  async function send() {
    const receipt = await data(`${root}/${id}/${kind}`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', 'Idempotency-Key': key }, body,
    })
    if (receipt.id !== id) throw invalid()
  }
  return { id, command, send }
}
