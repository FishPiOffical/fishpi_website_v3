/** 固定页面计划。调用方只能选页面和有限参数，不能提交一组任意 URL。 */
type Row = Record<string, unknown>
type Project = (value: Row) => Row
export type ReadPart = (key: string, path: string, limit: number, project: Project) => Promise<Row | undefined>
export type PagePlan = { login: boolean; cost: number; run: (read: ReadPart) => Promise<void> }

function row(value: unknown): Row {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('invalid_response')
  return value as Row
}

function only(value: unknown, keys: string): Row {
  const data = row(value)
  return Object.fromEntries(keys.split(' ').filter(key => Object.hasOwn(data, key)).map(key => [key, data[key]]))
}

function account(data: Row) {
  if (typeof data.id !== 'string' || !/^[1-9]\d{0,18}$/.test(data.id) ||
      typeof data.userName !== 'string' || !/^[A-Za-z0-9_-]{1,64}$/.test(data.userName)) throw new Error('invalid_account')
  const result = only(data, 'id userName userNickname userAvatarURL userPoint userIntro userURL userGuideStep needBindPhone need2fa isAdmin userRole userRoleId userNo userAppRole userCity userOnlineFlag onlineMinute userLatestLoginTime')
  if (data.capabilities !== undefined) result.capabilities = only(data.capabilities, 'chatRevokeOthers viewArticleHistory viewCommentHistory canAccessAdmin')
  return result
}

function page(project: Project): Project {
  return data => {
    if (!Array.isArray(data.list) || data.list.length > 20) throw new Error('invalid_page')
    return { pagination: only(data.pagination, 'p size total pageCount'), list: data.list.map(item => project(row(item))) }
  }
}

function author(data: Row) {
  return data.anonymous === true ? {} : only(data.author, 'id userName userNickname userAvatarURL')
}

function summary(data: Row) {
  const item = only(data, 'id title type tags preview viewCount commentCount createdAt anonymous perfect')
  if (data.stick !== undefined) item.stick = only(data.stick, 'active permanent expiresAt')
  item.author = author(data)
  return item
}

function interactions(value: unknown) {
  const input = row(value), result: Row = {}
  if (input.vote !== undefined) result.vote = only(input.vote, 'id upCount downCount vote')
  if (input.thanks !== undefined) result.thanks = only(input.thanks, 'id thanked canThank thankPoint thankPointOptions thankCount')
  for (const key of ['collection', 'subscription']) {
    if (input[key] !== undefined) result[key] = only(input[key], 'targetId following')
  }
  if (input.reactions !== undefined) {
    const reactions = row(input.reactions)
    if (!Array.isArray(reactions.summary) || reactions.summary.length > 256) throw new Error('invalid_reactions')
    result.reactions = {
      ...only(reactions, 'targetId targetType groupType currentUserReaction'),
      summary: reactions.summary.map(item => only(item, 'value emoji count selected users')),
    }
  }
  return result
}

function detail(data: Row): Row {
  const result: Row = { ...summary(data), ...only(data, 'contentFormat contentHtml content commentable statement rewardPoint rewarded') }
  if (data.rewarded === true) result.rewardContentHtml = data.rewardContentHtml
  if (data.qna !== undefined) result.qna = data.qna === null ? null : only(data.qna, 'offerPoint accepted')
  if (data.interactions !== undefined) result.interactions = interactions(data.interactions)
  return result
}

function comment(data: Row): Row {
  const result = only(data, 'id articleId anonymous parentId contentVisible createdAt')
  result.author = author(data)
  if (data.contentVisible === true) {
    result.contentHtml = data.contentHtml
    if (data.interactions != null) result.interactions = interactions(data.interactions)
  }
  return result
}

function thread(data: Row) {
  if (!Array.isArray(data.replies) || data.replies.length > 3) throw new Error('invalid_thread')
  return { ...comment(data), replyCount: data.replyCount, replies: data.replies.map(item => comment(row(item))) }
}

const KiB = 1024, MiB = 1024 * KiB

const pointRows = page(item => only(item, 'time amount operation balance type displayType descriptionHtml'))

export function pagePlan(path: string, signedIn: boolean): PagePlan | undefined {
  const startup = /^\/pages\/startup\/(account|tags|users|breezemoons|points)$/.exec(path)
  if (startup) {
    const source = startup[1]
    return {
      login: true, cost: source === 'account' ? 2 : 3,
      async run(read) {
        // /me 一旦确认就先交给浏览器。后续任何分支失败都不会抹掉已经确认的登录态。
        const me = await read('account', '/api/v3/me', 64 * KiB, account)
        if (!me) return
        const parts = [read('membership', '/api/v3/me/membership', 128 * KiB, data => only(data, 'active expiresAt'))]
        if (source === 'points') {
          parts.push(read('records', '/api/v3/me/points?p=1&size=20', 512 * KiB, pointRows))
        } else if (source === 'breezemoons') {
          parts.push(read('feed', '/api/v3/me/watching/breezemoons?p=1&size=20', 2 * MiB,
            page(item => ({ ...only(item, 'id contentHtml createdAt updatedAt'), author: author(item) }))))
        } else if (source !== 'account') {
          parts.push(read('feed', '/api/v3/users/' + me.userName + '/watching?p=1&size=20&source=' + source, 2 * MiB, page(summary)))
        }
        await Promise.all(parts)
      },
    }
  }

  const article = /^\/pages\/article\/(\d{1,32})\/([1-9]\d{0,7})$/.exec(path)
  if (article && Number(article[2]) <= 42949672) {
    const base = '/api/v3/articles/' + article[1]
    return {
      login: false, cost: 2,
      async run(read) {
        await Promise.all([
          read('body', base + (signedIn ? '?includeInteractions=true' : ''), 8 * MiB, data => {
            if (data.id !== article[1] || (!signedIn && data.rewarded === true)) throw new Error('invalid_article')
            return detail(data)
          }),
          read('comments', base + '/comments?p=' + article[2] + '&size=20&sort=oldest&view=threads', 4 * MiB, page(thread)),
        ])
      },
    }
  }

  const points = /^\/pages\/points\/([1-9]\d{0,7})$/.exec(path)
  if (points && Number(points[1]) <= 42949672) return {
    login: true, cost: 2,
    async run(read) {
      await Promise.all([
        read('balance', '/api/v3/me', 64 * KiB, data => only(data, 'userPoint')),
        read('records', '/api/v3/me/points?p=' + points[1] + '&size=20', 512 * KiB, pointRows),
      ])
    },
  }
}
