// 年报插画只使用几何图形。每个场景共用 600 × 220 的画布坐标，按可用空间缩放。
export type Scene =
  | 'welcome'
  | 'days'
  | 'talk'
  | 'react'
  | 'posts'
  | 'read'
  | 'echoes'
  | 'luck'
  | 'park'
  | 'portrait'
type Paint = string | CanvasGradient | CanvasPattern
type Context = CanvasRenderingContext2D
interface Artwork {
  c: Context
  key: Scene
  p: number
  detail: number
  ellipse(x: number, y: number, rx: number, ry: number, f: Paint, a?: number): void
  rect(x: number, y: number, w: number, h: number, f: Paint, r?: number): void
  path(s: string, f: Paint | null, o?: string, n?: number): void
  line(o: string, n: number, x: number, y: number, ...points: number[]): void
  at(x: number, y: number, k: number, r: number, fn: () => void): void
  label(
    s: string,
    x: number,
    y: number,
    size: number,
    fill: string,
    weight?: number,
    align?: CanvasTextAlign,
  ): void
}

function texture() {
  const grain = document.createElement('canvas')
  grain.width = grain.height = 184
  const dust = grain.getContext('2d')!
  for (let i = 0; i < 1800; i++) {
    dust.fillStyle = i % 2 ? '#6520190e' : '#fff3d70e'
    dust.fillRect(Math.random() * 184, Math.random() * 184, 1.1, 0.9)
  }

  return grain
}
let grain: HTMLCanvasElement | undefined
function drawPaper(a: Artwork) {
  const { c, key, p, ellipse, rect, path, line, at, label } = a
  const ink = '#60261f',
    paper = '#fff9e4',
    rose = '#cc4b38',
    gold = '#eaa542',
    amber = '#fcad5c'
  const rise = 1 - Math.pow(1 - p, 4)
  const fish = () => {
    path('M-16 -8L-7 -3Q5 -16 19 0Q7 14 -7 3L-16 8L-13 0Z', gold)
    ellipse(11, -2, 1.4, 1.4, ink)
    path('M6 -6Q2 0 6 6', null, paper, 1.6)
  }
  const shine = (x: number, y: number, s: number) =>
    at(x, y, s * (0.85 + 0.2 * Math.sin(p * 8 + x)), 0, () =>
      path('M0 -10Q1 0 7 0Q1 1 0 10Q-1 1 -7 0Q-1 -1 0 -10', gold),
    )
  if (key === 'posts' || key === 'read') {
    const reading = key === 'read'
    rect(0, 86, 600, 134, '#d69352')
    rect(0, 86, 600, 7, '#f0b66c')
    for (let j = 0; j < 8; j++) {
      const y = 100 + j * 16
      line('#713e322b', 1, 0, y, 600, y)
      for (let i = 0; i < 7; i++) {
        const x = (i * 151 + 78 * j) % 600
        ellipse(x, y + 8, 9 + i * 4, 0.85, '#ffe8b539')
      }
    }
    ellipse(79, 155, 69, 10, '#63382447')
    at(77, 94, 1, 0, () => {
      for (let i = 0; i < 7; i++) {
        at(0, 8, 0.88 + 0.08 * (i % 3), -1.36 + i * 0.445 + 0.06 * Math.sin(p * 6 + i), () => {
          line(ink, 2, 0, -2, 0, -53)
          path('M0 -24Q-35 -52 0 -85Q28 -54 0 -24', i % 3 === 0 ? '#8d3830' : i % 3 === 1 ? '#d35531' : '#f68c32')
          line('#ffdb8c', 1.3, 0, -28, -2, -67)
          line('#ffdb8c', 1, -1, -41, 8, -52)
        })
      }
      path('M-30 4L-23 54Q0 61 23 54L30 4Z', '#a44b33')
      path('M-16 8H30L23 54Q10 60 -8 56Z', '#e76f45')
      rect(-34, 1, 68, 13, '#fc9257', 4)
      rect(-30, 13, 60, 3, '#853d3150')
      at(1, 35, 1.15, 0, () => {
        ellipse(0, 0, 13, 13, paper)
        at(0, 0, 0.63, 0, fish)
      })
    })
    ellipse(294, 190, 169, 11, '#42271f4a')
    at(295, 103, 1, 0.012, () => {
      path('M-145 -45Q-63 -71 0 -38Q70 -74 145 -45L166 81Q69 61 11 94L-9 94Q-69 65 -166 81Z', ink, ink, 4)
      for (let j = 3; j >= 0; j--)
        at(0, j * 3, 1, 0, () => {
          path(
            'M-139 -51Q-61 -77 0 -44Q67 -77 139 -51L157 65Q77 44 0 83Q-77 44 -157 65Z',
            j % 2 ? '#d7ad71' : '#f8dda5',
          )
        })
      path('M-139 -54Q-70 -80 0 -47L0 81Q-69 45 -156 62Z', '#fff1c9')
      path('M0 -47Q76 -83 139 -54L156 62Q65 45 0 81Z', paper)
      path('M-8 -51L0 -47L11 -52Q3 4 8 77L0 81L-6 78Z', '#b38b5242')
      path('M86 -64L99 -63L108 17L100 10L95 18Z', rose)
      if (!reading)
        at(-88, -10, 1, -0.09, () => {
          rect(-42, -37, 92, 81, '#80583433', 2)
          rect(-45, -40, 92, 81, '#fffef7', 2)
          rect(-40, -35, 82, 59, '#ffbd85')
          ellipse(22, -21, 8, 8, '#ffdf88')
          path('M-40 10L-13 -21L10 7L24 -5L42 16V24H-40Z', '#cb5434')
          path('M-40 24V17L-14 4L-3 9L21 3L42 14V24Z', ink)
          rect(-19, -44, 39, 10, '#f9be63d0')
          line(rose, 1.4, -15, 32, 16, 32)
        })
      else {
        at(-67, -27, 1.1, 0, fish)
        for (let j = 0; j < 6; j++) line('#8c7556', 1.8, -126, -6 + j * 9, -18 - (j % 3) * 11, 2 + j * 9)
      }
      line(rose, 3, 18, -34, 66, -42)
      for (let j = 0; j < 7; j++)
        path(
          'M17 ' + (-15 + j * 10) + 'q37 -11 ' + (j === 6 ? 52 : 102 - (j % 3) * 7) + ' -5',
          null,
          '#dcca9f',
          1.6,
        )
      if (reading) {
        const turn = Math.min(1, p * 1.6),
          wide = Math.cos(turn * Math.PI)
        if (turn < 1) {
          c.save()
          c.scale(wide, 1)
          path('M0 -47Q68 -102 134 -54L155 62Q75 24 0 81Z', wide > 0 ? '#fff6da' : '#f0d695', '#dacaac', 1)
          for (let j = 0; j < 6; j++) path('M20 ' + (-22 + j * 12) + 'q48 -19 95 -8', null, '#cfc3a2', 2)
          c.restore()
        }
        path('M-28 -57Q-23 30 -43 99L-33 94L-28 102Q-12 26 -16 -54Z', rose)
      } else {
        const stop = rise * 93
        c.beginPath()
        c.moveTo(17, 52)
        for (let j = 0; j <= stop; j++) c.lineTo(17 + j, 52 + Math.sin(j * 0.55) * 3 - j * 0.058)
        c.strokeStyle = ink
        c.lineWidth = 1.8
        c.stroke()
        at(17 + stop, 52 + Math.sin(stop * 0.55) * 3 - stop * 0.058, 1, 0.61, () => {
          path('M0 0L-5 -13L0 -24L5 -13Z', gold, ink, 1)
          line(ink, 1, 0, -10, 0, 0)
          rect(-6, -114, 12, 96, ink, 5)
          rect(-5, -108, 3, 81, amber, 1.5)
          rect(-6, -83, 12, 5, gold)
          rect(-6, -23, 12, 5, gold)
        })
      }
    })
    ellipse(529, 180, 56, 10, '#6e41295c')
    ellipse(524, 155, 51, 28, '#ffeac0')
    ellipse(524, 153, 44, 22, '#e5be8b')
    ellipse(566, 134, 15, 16, paper)
    ellipse(566, 134, 8, 9, '#c5854d')
    path('M489 117Q489 166 524 166Q559 166 559 117Z', '#f8e8bd')
    ellipse(524, 117, 35, 19, paper)
    ellipse(524, 117, 30, 15, '#73402c')
    ellipse(525, 118, 25, 12, '#bb7041')
    path('M525 126Q498 111 516 111L525 114Q552 104 525 126', paper)
    for (let i = 0; i < 3; i++)
      at(510 + i * 14, 96 - 6 * p, 1, 0.17 * Math.sin(i + p * 7), () =>
        path('M0 0C14 -15 -11 -19 2 -39', null, '#c0895382', 2),
      )
    shine(149, 31, 0.8)
    shine(452, 34, 1)
    return
  }
  const red = '#cf4736',
    high = '#f77346',
    shade = '#942f31'
  ellipse(482, 91, 54, 54, '#ffb57e')
  path('M0 124Q98 23 220 126Q308 83 390 126Q499 69 600 90V220H0Z', '#fac090')
  path('M0 141Q86 102 193 156Q345 193 441 138Q556 91 600 130V220H0Z', '#e29a6b')
  for (let i = 0; i < 18; i++) {
    const x = (i * 97) % 600
    const y = 179 - 28 * Math.cos(x * 0.012)
    ellipse(x, y, 42, 28, i % 2 ? '#9b4237' : '#bd5031')
  }
  path('M0 185Q200 162 394 184T600 165V220H0Z', '#68252b')
  for (let j = 0; j < 24; j++) {
    const x = (j * 63) % 599,
      y = 213 - (j % 3) * 13
    ellipse(x, y, 4, 10, j % 2 ? '#fc9e4e' : '#d4663b', j * 2)
    if (j % 3 === 0) ellipse(x + 3, y - 9, 3, 3, gold)
  }
  at(155, 113, 1, 0, () => {
    rect(-19, 28, 38, 82, shade, 3)
    rect(-10, 31, 12, 79, red)
    rect(-48, 41, 96, 20, shade, 6)
    path('M-69 35V-43Q-68 -85 0 -85Q70 -85 70 -43V35Z', shade)
    rect(-61, -47, 132, 88, red, 5)
    path('M-62 -43Q-62 -81 4 -81Q63 -81 71 -43Z', red)
    path('M-48 -61Q-26 -79 13 -73', null, high, 5)
    rect(-80, -52, 160, 13, shade, 6)
    rect(-77, -53, 154, 6, high, 3)
    rect(-74, 30, 150, 15, shade, 5)
    rect(-70, 29, 146, 6, high, 3)
    rect(-46, -31, 99, 17, shade, 4)
    rect(-42, -28, 91, 9, ink, 3)
    rect(-40, -17, 88, 2, high)
    rect(-25, -5, 56, 25, paper, 4)
    at(3, 8, 1, 0.02, fish)
    line(high, 4, -52, -32, -52, 21)
  })
  at(418, 141, 0.93, 0.15, () => {
    rect(-83, -50, 166, 100, '#e5c291', 3)
    rect(-79, -46, 158, 92, '#fff1ce')
    rect(-72, -41, 144, 74, '#ffca93')
    path('M-72 30V7L-49 -28L-6 15L22 -21L72 18V33H-72Z', '#c15b3b')
    for (let i = 0; i < 3; i++) line(ink, 1, 49, -26 + i * 5, 96, -24 + i * 5)
  })
  const travel = rise
  at(
    154 + 171 * travel,
    91 - 38 * Math.sin(travel * Math.PI) + 19 * travel,
    0.39 + travel * 0.62,
    0.08 - travel * 0.25,
    () => {
      rect(-93, -54, 193, 125, '#403c3150', 6)
      rect(-96, -60, 192, 124, paper, 5)
      path('M-95 60L-13 -7H9L95 60Z', '#f8e4bd')
      line('#dcb47e', 1.6, -94, 60, -10, -6, 10, -6, 94, 60)
      path('M-96 -57L-7 12Q0 17 8 12L96 -57Z', '#f5d69e')
      path('M-95 -60L-5 3Q0 7 6 3L95 -60Z', '#fff2d4')
      ellipse(0, 5, 19, 19, '#ab3d31')
      ellipse(0, 3, 16, 16, '#e46642')
      at(0, 4, 0.72, -0.3, fish)
      rect(51, -53, 35, 39, '#f8e8c2')
      rect(54, -50, 29, 33, '#a83925')
      at(68, -34, 0.64, -0.35, fish)
      for (let i = 0; i < 6; i++) ellipse(51 + 7 * i, -53, 2, 2, paper)
    },
  )
  at(484, 63, 0.93, 0.22, () => {
    c.beginPath()
    c.arc(0, 0, 31, 0, 2 * Math.PI)
    c.strokeStyle = ink
    c.lineWidth = 1.5
    c.stroke()
    c.beginPath()
    c.arc(0, 0, 27, 0, 2 * Math.PI)
    c.stroke()
    line(ink, 1, -28, -9, 28, -9)
    line(ink, 1, -28, 9, 28, 9)
    label('2026', 0, 0, 14, ink)
    at(0, -17, 0.43, 0, fish)
    for (let i = -1; i <= 1; i++) path('M28 ' + i * 7 + 'q12 -7 24 0t24 0', null, ink, 1.5)
  })
  shine(251, 31, 1.2)
  shine(273, 22, 0.62)
  shine(427, 77, 0.8)
}
function drawSocial(a: Artwork) {
  const { c, key, p, detail, ellipse, rect, path, line, at, label } = a
  const ink = '#58202a',
    cream = '#fff4d3',
    cinnabar = '#b52c28',
    red = '#e95538',
    gold = '#ffc34c',
    ivory = '#fffbde'
  const wave = Math.sin(Math.PI * p),
    sway = wave * Math.sin(p * 11)
  const pop = (t: number) => {
    const v = Math.min(1, Math.max(0, (p - t) * 3.3))
    return 0.01 + 0.99 * (1 - (1 - v) ** 3) + 0.09 * Math.sin(v * Math.PI)
  }
  const star = (x: number, y: number, k: number, color: string) =>
    at(x, y, k * (1 + 0.28 * sway), 0, () => path('M0 -12 Q1 -1 10 0 Q1 1 0 12 Q-1 1 -10 0 Q-1 -1 0 -12', color))
  const gradient = (y: number, h: number, top: string, bottom: string) => {
    const f = c.createLinearGradient(0, y, 0, y + h)
    f.addColorStop(0, top)
    f.addColorStop(1, bottom)
    return f
  }
  c.save()
  c.lineJoin = 'round'
  c.lineCap = 'round'
  if (key === 'luck') {
    const ruby = '#9e2424'
    at(300, 137, 1, 0, () => {
      for (let i = 0; i < 28; i++)
        at(0, 0, 1, (i * Math.PI) / 14 + 0.08 * sway, () => {
          path('M0 0 L-8 -116 Q0 -126 8 -116Z', '#ef953b25')
        })
    })
    const cloud = (x: number, y: number, k: number, col: string, flip: boolean) =>
      at(x, y, k, 0, () => {
        if (flip) c.scale(-1, 1)
        path(
          'M-125 24 Q-91 21 -84 5 Q-76 -12 -55 -6 C-51 -43 -4 -47 6 -16 C18 -24 39 -16 39 0 Q55 -2 64 9 Q71 18 119 24Z',
          col,
        )
        path(
          'M-91 23 Q-87 6 -72 7 Q-60 7 -64 14 Q-67 19 -74 13 M-58 16 C-63 0 -42 5 -39 -13 C-32 -40 3 -20 -9 -4 C-18 7 -34 -5 -21 -11 M-27 16 C-3 18 -4 -9 15 -7 Q31 -6 29 9 Q27 17 16 13',
          null,
          '#fff1b3',
          2.5,
        )
      })
    cloud(64 - 24 * sway, 152, 0.99, '#f1a454', false)
    cloud(514 + 21 * sway, 144, 1.05, '#f1a454', true)
    cloud(179, 182, 1.2, '#e66b43', true)
    cloud(426, 187, 1.3, '#e66b43', false)
    path('M0 187 Q82 153 164 187 Q260 219 330 181 Q476 141 600 191 L600 220H0Z', '#bd4430')
    path('M0 206 Q100 170 244 205 Q356 232 491 200 Q540 186 600 202V220H0Z', '#862828')
    ellipse(300, 208, 177, 11, '#63172766')
    const coin = (x: number, y: number, k: number, r: number, stamp = false) =>
      at(x, y, k, r, () => {
        c.scale(stamp ? 1 : 0.82 + 0.12 * sway, 1)
        ellipse(0, 3, 22, 22, '#a9421e')
        ellipse(0, 1, 22, 22, '#ec8a28')
        ellipse(0, -1, 22, 22, gold)
        ellipse(0, -2, 18, 18, '#fff0a1')
        ellipse(0, -1, 16, 16, '#df7b20')
        ellipse(0, 0, 14.8, 14.8, '#ffba34')
        if (stamp) label('福', 0, -1, 23, ruby, 700)
        else {
          rect(-6, -6, 12, 12, '#cb561d', 2)
          rect(-4, -4, 8, 8, '#f69227', 1)
        }
        path('M-18 -8 Q-15 -17 -6 -19', null, ivory, 2.5)
      })
    if (detail) {
      for (const [x, n] of [
        [289, 7],
        [207, 4],
        [369, 5],
        [331, 3],
      ]) {
        for (let j = 0; j < n; j++) {
          const y = 196 - j * 17 - 42 * (1 - pop(0.04 * j))
          ellipse(x, y + 4, 47, 12, '#ae481c')
          ellipse(x, y, 47, 12, '#f99d21')
          rect(x - 47, y - 9, 94, 10, '#f49c27')
          for (let dx = -36; dx <= 36; dx += 8) line('#e28322', 2, x + dx, y - 8, x + dx, y + 5)
          ellipse(x, y - 9, 47, 11, '#ffe278')
          ellipse(x, y - 10, 37, 7, '#ffb428')
        }
      }
      coin(265, 164, 1.82, -0.29, true)
    } else {
      at(300, 0, 1, 0.018 * sway, () => {
        path('M-93 102 L-17 46 Q0 32 17 46 L93 102 V194 H-93Z', ruby, '#ca3a22', 5)
        path('M-89 105 L-14 52 Q0 41 14 52 L89 105Z', '#861c25')
        at(-6, 91 + 26 * (1 - pop(0.02)), 1, -0.13, () => {
          rect(-71, -25, 142, 90, cream, 7)
          rect(-66, -20, 132, 80, '#ffce78', 5)
          rect(-64, -18, 128, 76, cream, 5)
          label('好 运 到', 0, -2, 17, '#bf4924', 700)
        })
        path(
          'M-95 100 L-2 147 L95 100 V195 Q95 205 85 205 H-85 Q-95 205 -95 195Z',
          gradient(100, 105, '#ff6940', '#c32b27'),
          '#bb2c1e',
          2,
        )
        path('M-95 195 L-8 140 Q0 135 8 140L95 195 Q95 205 83 205H-83 Q-95 205 -95 195Z', '#e94729')
        path('M-94 102 L-9 143 Q0 148 9 143L94 102 M-84 196 L-26 163 M84 196 L26 163', null, '#ffae51', 2)
        coin(0, 150, 1.36, 0, true)
      })
    }
    for (const [x, y, k, r, t] of [
      [171, 73, 1.18, -0.58, 0.04],
      [235, 34, 0.76, -0.24, 0.15],
      [315, 32, 0.95, 0.22, 0.02],
      [386, 57, 0.8, 0.61, 0.11],
      [453, 87, 1.15, 0.48, 0.21],
      [109, 120, 0.61, -0.55, 0.14],
    ]) {
      const m = pop(t)
      coin(300 + (x - 300) * m, 122 + (y - 122) * m - 9 * wave, k * m, r + sway * 0.38)
    }
    cloud(39, 200, 1.1, '#e98239', true)
    cloud(575, 197, 1.28, '#e98239', false)
    for (const [x, y, k] of [
      [77, 66, 0.91],
      [205, 107, 0.58],
      [271, 25, 0.62],
      [430, 37, 0.82],
      [530, 82, 1.21],
      [484, 145, 0.6],
      [141, 23, 0.53],
    ])
      star(x, y, k, gold)
  } else {
    const amber = '#ffad5a',
      claret = '#873031'
    ellipse(300, 209, 255, 9, '#91373540')
    for (let i = 0; i < 49; i++) {
      const x = 12 + 12 * i,
        t = (Math.sin(i * 0.65) + 1) * 9 + 11
      const h = t * (1.13 + 0.46 * Math.sin(i + p * 18) * wave) + 5
      rect(x - 3, 164 - h, 6, h * 2, '#f8c797', 4)
    }
    const bubble = (x: number, y: number, side: number, k: number, col: string, t: number, heart = false) =>
      at(x, y, k * pop(t), side * (0.08 + 0.055 * sway), () => {
        c.scale(side, 1)
        rect(-45, -27, 90, 52, col, 24)
        path('M6 18 Q25 38 41 31 Q27 25 28 12Z', col)
        if (heart) {
          path('M0 14 C-42 -10 -10 -26 0 -12 C10 -26 42 -10 0 14', cream)
        } else {
          for (let j = -1; j < 2; j++) ellipse(16 * j, -2 - 5 * wave * Math.cos(p * 18 + j * 2), 5, 5, cream)
        }
      })
    bubble(115, 78, 1, 1.12, cinnabar, 0.03, key === 'react')
    bubble(482, 64, -1, 1.19, red, 0.16, true)
    bubble(550, 114, -1, 0.61, claret, 0.26)
    bubble(49, 127, 1, 0.59, red, 0.21, true)
    for (const [x, y, k] of [
      [58, 39, 0.81],
      [186, 40, 1],
      [437, 111, 0.8],
      [399, 25, 0.58],
      [550, 22, 0.56],
    ])
      star(x, y, k, '#f3a531')
    line(ink, 4, 195, 133, 153, 25)
    line(cream, 1, 195, 130, 155, 26)
    ellipse(153, 25, 5, 5, ink)
    at(300, 77 + 3 * sway, 1, 0.04 * sway, () => {
      path('M-73 10 C-81 -93 82 -93 73 10', null, ink, 15)
      path('M-73 10 C-81 -93 82 -93 73 10', null, cinnabar, 7)
      path(
        'M-58 -20 L-59 -54 Q-57 -62 -48 -57 L-25 -39 Q0 -46 25 -39 L48 -57 Q57 -62 59 -54 L58 -20 Q80 47 8 49 L-8 49 Q-80 47 -58 -20Z',
        '#ffa339',
        ink,
        3,
      )
      path('M-52 -29L-53 -49L-33 -35Z M52 -29L53 -49L33 -35Z', '#ee6a46')
      path('M-22 -40Q-18 -16 -13 -41 M-5 -42Q0 -10 5 -42 M13 -41Q18 -16 22 -40', red)
      path('M-56 8Q-32 17 -15 -1Q0 -14 15 -1Q32 17 56 8Q58 45 0 45 Q-58 45 -56 8', cream)
      for (const s of [-1, 1]) {
        ellipse(s * 40, 10, 9, 5, '#ff9f76')
        ellipse(s * 66, -1, 15, 25, ink)
        rect(s * 72 - 9, -18, 18, 35, cinnabar, 8)
        line(amber, 2, s * 76, -11, s * 76, 8)
        path('M' + (s * 23 - 7) + ' 0 q7 -10 14 0', null, ink, 3.5)
      }
      ellipse(0, 6, 5, 3, ink)
      ellipse(0, 18, 7, 6 + wave * Math.sin(p * 34) * 3, ink)
      path('M-13 11 Q-7 15 0 8 Q7 15 13 11', null, ink, 2)
      path('M67 11Q66 35 22 29', null, ink, 4)
      ellipse(19, 28, 11, 6, ink)
    })
    rect(186, 190, 43, 20, ink, 7)
    rect(371, 190, 43, 20, ink, 7)
    rect(163, 113, 274, 92, ink, 20)
    rect(167, 116, 266, 84, cinnabar, 17)
    rect(167, 116, 266, 74, amber, 17)
    rect(173, 121, 254, 67, cream, 14)
    rect(182, 128, 110, 53, claret, 9)
    for (let j = 0; j < 6; j++)
      for (let i = 0; i < 13; i++) ellipse(190 + i * 7.7 + (j % 2) * 2.3, 135 + j * 7.7, 1.9, 1.9, amber)
    rect(301, 128, 117, 24, ink, 6)
    for (let i = 0; i < 22; i++) line('#ffdf8d', 1.5, 307 + i * 5, 134, 307 + i * 5, 138 + (i % 4 === 0 ? 5 : 0))
    line('#ff724a', 3, 362 + 14 * sway, 132, 362 + 14 * sway, 148)
    for (const x of [314, 350]) {
      ellipse(x, 169, 12.5, 12.5, ink)
      ellipse(x, 167, 10, 10, x === 314 ? red : gold)
      line(cream, 2, x, 166, x + 4, 160)
    }
    rect(373, 159, 43, 17, red, 4)
    label('ON AIR', 394.5, 168, 10, cream, 700)
    for (const x of [257, 343]) {
      ellipse(x, 115, 16, 11, ink)
      ellipse(x, 113, 14, 10, cream)
      for (const dx of [-5, 4]) line('#cc8546', 1.5, x + dx, 117, x + dx, 121)
    }
  }
  c.restore()
}
function drawPark(a: Artwork) {
  const { c, p, detail, ellipse: E, rect: R, path: P, line: L, at: A } = a
  c.save()
  const umber = '#903d32',
    ink = '#582226',
    gold = '#f5cb72',
    rice = '#fef2cb'
  const grad = (y: number, b: number, s: string, t: string) => {
    const g = c.createLinearGradient(0, y, 0, b)
    g.addColorStop(0, s)
    g.addColorStop(1, t)
    return g
  }
  const drift = 1 - Math.pow(1 - p, 3)
  const halo = c.createRadialGradient(372, 54, 24, 372, 54, 92)
  halo.addColorStop(0, '#ffe1a582')
  halo.addColorStop(1, '#ffe1a500')
  R(277, -40, 190, 186, halo)
  E(372, 54, 32, 32, '#fac277')
  function peak(x: number, y: number, k: number, shade: string, light: string) {
    A(x, y, k, 0, () => {
      P('M-92 148L-57 96L-46 84L-34 48L-29 46L-12 9L-3 1L3 0L12 11L17 32L22 34L42 92L62 116L80 148Z', shade)
      P(
        'M3 1L-11 35L-7 33L-24 72L-19 69L-45 119L-28 94L-29 105L-58 148H-92L-57 96L-46 84L-34 48L-29 46L-12 9L-3 1Z',
        light,
      )
      for (let i = 0; i < 5; i++)
        L('#fff5cf47', 1, 2 + i * 4, 22 + i * 9, 2 + i * 5, 32 + i * 11, 9 + i * 5, 54 + i * 14)
    })
  }
  for (const [x, y, k] of [
    [27, 35, 1.2],
    [128, 14, 1.3],
    [179, 51, 1],
    [216, 28, 0.98],
    [251, 44, 0.83],
    [310, 62, 0.78],
    [497, 26, 1.2],
    [557, 8, 1.2],
    [596, 42, 1],
  ])
    peak(x, y, k, '#eba87b', '#ffd79e')
  const mist = '#fff9daae'
  for (const [x, y, w] of [
    [132, 61, 102],
    [215, 70, 96],
    [466, 52, 82],
    [353, 78, 64],
    [88, 83, 120],
  ])
    E(x - 26 + 26 * drift, y, w, 3.4, mist, -0.055)
  R(0, 73, 600, 79, grad(73, 152, '#ffd5aa00', '#ffe4b7'))
  peak(177, 81, 0.88, '#c45a3d', '#ee9a61')
  peak(75, 49, 1.14, '#a63a2d', '#dd744c')
  peak(533, 72, 1.1, '#b74630', '#d65b3a')
  for (let i = 0; i < 4; i++)
    A(264 + i * 16 - 23 * (1 - drift), 34 + Math.sin(i * 3.9) * 8, 0.6 + i * 0.11, 0, () =>
      P('M-7 -2Q-2 -3 0 2Q2 -3 6 -4', null, umber, 1.5),
    )
  A(435, 103, 0.99, 0, () => {
    L(ink, 1.6, 0, -93, 0, -79)
    E(0, -93, 2, 2, gold)
    for (let i = 3; i >= 0; i--)
      A(0, -18 * i, 1 - i * 0.124, 0, () => {
        R(-22, -23, 44, 24, '#ac5136')
        R(-20, -18, 40, 14, '#733f2b')
        for (let x = -16; x <= 16; x += 8) {
          R(x - 2.5, -16, 5, 11, '#ffcb72')
          L('#fff4b9', 0.8, x - 2, -11, x + 2, -11)
        }
        R(-27, -4, 54, 4, '#bf682f')
        P('M-38 -27 Q-20 -19 0 -40 Q20 -19 38 -27L29 -20L0 -18L-29 -20Z', ink)
        P('M-38 -27Q-20 -19 0 -40 Q20 -19 38 -27', null, gold, 1.2)
        L(gold, 1, -28, -4, 28, -4)
      })
  })
  P('M322 171L341 140L375 129L391 109L418 104L428 98L472 101L495 114L545 62L551 83L600 54V220H320Z', umber)
  P('M331 161L351 138L377 129L392 109L438 100L419 113L423 114L390 138Z', '#de7c40')
  P('M401 116L409 119L405 128L410 130L395 157L370 161L389 140Z', '#ffe5b8')
  for (let i = 0; i < 5; i++) L(rice, 0.95, 401 + i, 118, 395 + i, 131, 385 + i, 148)
  const tree = (x: number, y: number, k: number, col: string) =>
    A(x, y, k, 0, () => {
      L(ink, 2.2, 0, 0, -3, -12, 1, -29)
      L(ink, 1.6, -2, -11, 9, -18, -10, -22)
      E(-8, -22, 12, 4, col)
      E(7, -18, 12, 4, col)
      E(2, -31, 10, 4, col)
      E(-1, -33, 7, 1.7, '#ffd577')
    })
  for (const [x, y, k] of [
    [462, 106, 0.78],
    [482, 115, 1.23],
    [393, 113, 0.76],
    [503, 127, 1],
    [75, 146, 1.35],
    [115, 135, 0.78],
    [153, 141, 0.95],
  ])
    tree(x, y, k, umber)
  P('M0 140L168 130Q244 115 322 129L397 157L600 179V220H0Z', grad(130, 220, '#ffd88b', '#e46d49'))
  P('M0 92Q80 111 160 129Q188 141 265 144Q296 150 224 161L161 194L0 212Z', '#b33828')
  P('M600 114Q483 108 417 144Q383 151 330 153Q291 156 363 168L600 204Z', '#e78335')
  P('M600 137Q468 137 393 164L600 213Z', '#ac312a')
  for (let i = 0; i < 23; i++) {
    const x = 228 + ((i * 53) % 129),
      y = 159 + i * 2.75
    L('#fff3c48a', 1, x + 6 * drift, y, x + 10 + 6 * drift + (i % 16), y)
  }
  P('M174 158Q270 87 360 157L363 167L337 164Q268 104 201 165L174 171Z', '#a67544')
  P('M174 158Q270 87 360 157', null, '#fee0a3', 4)
  P('M174 146Q270 75 360 145', null, '#a5562b', 2)
  for (let i = 0; i <= 10; i++) {
    const x = 174 + i * 18.6,
      y = 158 - 142 * (i / 10) * (1 - i / 10)
    L('#88411f', 2, x, y, x, y - 15)
    E(x, y - 15, 2, 2, gold)
  }
  P('M0 137Q53 119 128 173Q165 186 221 184L299 221H0Z', '#942836')
  P('M380 221Q466 183 494 160L556 151L600 166V221Z', '#6e2030')
  function leaf(x: number, y: number, k: number) {
    A(x, y, k, 0, () => {
      P('M0 0L35 9C-9 26 -81 -2 -36 -15C-11 -28 67 -17 46 4Z', '#c97431', '#ffce77', 1.1)
      for (let j = 0; j < 5; j++) L('#ffc071', 0.95, 0, 0, -38 + j * 19, -14 + Math.abs(2 - j) * 4)
    })
  }
  leaf(194, 196, 0.84)
  leaf(399, 197, 0.74)
  if (detail < 2) {
    A(287, 183 + (1 - drift) * 16 + Math.sin(p * Math.PI * 3) * 2, detail === 1 ? 1.15 : 1, 0, () => {
      E(0, 13, 48, 5, '#a5311877')
      R(-32, -27, 65, 39, '#be7135', 17)
      E(0, -19, 34, 30, '#f0af59')
      E(-24, -40, 7, 8, '#a8602b')
      E(23, -41, 7, 8, '#a8602b')
      E(-2, -10, 18, 13, '#ffdda3')
      E(-4, -14, 5, 3, ink)
      L(ink, 1.2, -4, -13, -4, -9)
      P('M-10 -9Q-7 -6 -4 -9Q-1 -6 3 -9', null, ink, 1.4)
      for (let x of [-18, 13]) {
        E(x, -21, 2.6, 3.1, ink)
        E(x + 0.8, -22, 1, 1, rice)
        E(x * 1.35, -14, 4, 2, '#df7948')
      }
      leaf(0, -46, 0.82)
      P('M-3 -46Q-7 -56 2 -60', null, umber, 2)
      for (let x of [-17, 17]) E(x, 5, 7, 5, '#be7135')
      E(0, 12, 45, 2, '#ffdb8a')
    })
  } else if (detail === 2)
    A(251 + 44 * drift, 120, 1, 0.13, () => {
      P('M-46 -2L-42 -13L-21 -19L-12 -30H10L27 -18L42 -14L47 -4Z', '#67262c', '#ffd674', 2)
      P('M-16 -18L-9 -28H9L22 -18Z', '#f5b469')
      L('#ffe582', 3, -32, -10, 36, -10)
      L(gold, 3, 36, -14, 42, -12)
      for (const x of [-28, 28]) {
        E(x, -3, 8, 8, ink)
        E(x, -3, 4, 4, '#ffdf97')
      }
    })
  else
    A(180, 159, 1, 0, () => {
      R(-36, -62, 72, 62, '#874626')
      R(-30, -49, 60, 31, '#ffe0a2')
      R(-41, -24, 82, 8, '#dc8847')
      for (let x = -36; x <= 36; x += 12) {
        R(x - 6, -71, 12, 25, x % 24 ? rice : '#d74125', 4)
      }
      for (let x of [-44, 44]) {
        L(ink, 1, x, -56, x, -41)
        E(x, -39, 7, 10, '#f54423')
        E(x, -40, 3, 8, '#ffe369')
      }
      for (let x of [-15, 9]) {
        R(x - 6, -35, 17, 11, rice, 5)
        E(x + 1, -36, 9, 3, '#eaad44')
      }
    })
  for (const [x, k, direction] of [
    [5, 1, 1],
    [52, 0.71, 1],
    [594, 0.87, -1],
  ]) {
    c.save()
    c.translate(x, 220)
    c.scale(direction * k, k)
    for (let i = 0; i < 5; i++) {
      const y = -i * 45
      L(ink, 9, -0.11 * y, y, 5 - 0.11 * y, y - 45)
      L('#d58b47', 2, 2 - 0.11 * y, y, 7 - 0.11 * y, y - 45)
      L('#eeb06b', 2, -4 - 0.11 * y, y, 5 - 0.11 * y, y)
      if (!i) continue
      A(-0.11 * y, y, 1, -0.19 + 0.05 * Math.sin(p * 5 + i), () => {
        L(ink, 1.5, 0, 0, 32, -21, 79, -31)
        for (let j = 0; j < 6; j++) {
          A(16 + j * 10, -12 - j * 3, 1, (j % 2 ? -0.9 : 0.45) + j * 0.06, () =>
            P('M0 0 Q15 -10 40 4 Q29 3 21 4 Q8 7 0 0Z', j % 3 ? umber : '#a64423'),
          )
        }
      })
    }
    c.restore()
  }
  for (let i = 0; i < 10; i++) {
    const b = (i * 0.419 + p * 0.61) % 1
    c.globalAlpha = Math.sin(Math.PI * b)
    E(
      100 + ((i * 157) % 394) + 23 * Math.cos(5 * p + i),
      15 + b * 173,
      5.4,
      1.7,
      i % 2 ? gold : '#db8130',
      b * 5 + i,
    )
  }
  c.restore()
}
function drawDays({ c, detail, p, ellipse: E, rect: R, path: P, line: L, at: A, label: T }: Artwork) {
  const ink = '#633725',
    red = '#cf4627',
    gold = '#efa942',
    leaf = '#973635'
  const jump = Math.sin(Math.PI * p),
    sway = Math.sin(2 * Math.PI * p)
  E(466, 109, 84, 84, '#ffc15a99')
  P('M0 136Q110 48 213 120T390 107Q460 64 600 129V220H0Z', '#e8a147')
  P('M0 97Q137 117 186 154T430 133Q548 95 600 118V220H0Z', '#c46035')
  P('M0 163 Q153 119 277 175T600 149V220H0Z', '#8b4524')
  function twig(x: number, y: number, tilt: number, k: number) {
    A(x, y, k, tilt + 0.05 * sway, () => {
      P('M0 0Q-28 -55 4 -118', null, leaf, 3)
      for (let j = 0; j < 5; j++) {
        let s = j % 2 ? 1 : -1
        A(-10 + (j - 2) ** 2 * 1.25, -18 - j * 20, 1 - j * 0.06, s * 0.85, () => {
          P('M0 0 Q-26 -26 0 -53 Q26 -17 0 0', j % 2 ? '#e99437' : '#b7422d')
          L('#dfc966', 1, 0, 0, 0, -36)
        })
      }
    })
  }
  twig(173, 198, -0.68, 1.04)
  twig(430, 190, 0.76, 0.97)
  twig(485, 210, 1.2, 0.84)
  twig(118, 216, -1.15, 0.8)
  E(299, 199, 190, 14, '#522f2777')
  A(300, 101 + 22 * (1 - p) ** 4, 1, -0.04 + 0.02 * sway, () => {
    P('M66 -75 L117 -75 149 96 24 96Z', ink)
    R(-120, -72, 244, 169, red, 13)
    R(-116, -68, 236, 158, '#e6a654', 11)
    R(-116, -72, 236, 155, '#fff6d9', 10)
    R(-116, -72, 236, 35, red, 9)
    R(-116, -47, 236, 11, red)
    for (const x of [-81, -54, 58, 85]) {
      E(x, -59, 6, 6, ink)
      R(x - 3.6, -84, 7, 27, '#74472d', 3)
      R(x - 2, -84, 3.5, 23, '#efc677', 2)
    }
    T('年 度 足 迹', 2, -53, 14, '#fff9de')
    const value = detail
    T(String(Math.max(1, Math.round(value * (1 - (1 - p) ** 5)))), -12, 10, detail > 99 ? 63 : 78, red, 800)
    T('天', 68, 24, 18, ink)
    L('#dab27e', 1, -89, 48, 90, 48)
    T('2 0 2 6', 0, 65, 15, ink)
    if (p < 0.46) {
      A(0, -36, 1, 0, () => {
        c.scale(1, Math.cos((Math.PI * p) / 0.46))
        c.globalAlpha = (1 - p / 0.46) * 0.6
        R(-115, 0, 235, 116, '#fff8df', 6)
      })
    }
    A(108, 48, Math.min(1, Math.max(0.001, p * 6 - 2.5)) * (1 + 0.15 * Math.sin(9 * p) * jump), 0.14, () => {
      E(0, 0, 34, 34, '#fff5dc')
      E(0, 0, 31, 31, red)
      E(0, 0, 28, 28, '#fff5dc')
      E(0, 0, 25, 25, red)
      L('#ffe7ad', 5, -12, 0, -3, 9, 14, -9)
    })
  })
  for (let j = 0; j < 10; j++) {
    const x = (j % 2 ? 455 : 24) + j * 12 + 10 * sway
    A(x, 17 + ((j * 46) % 133) + 30 * p, 0.62 + (j % 4) * 0.15, j + 3 * p, () => {
      P('M0 0Q-22 -4 -15 -22 Q3 -18 0 0', j % 3 ? gold : '#eb753a')
      L('#a0522b', 1, -11, -16, 3, 4)
    })
  }
}
function drawStars({ c, p, ellipse: E, path: P, line: L, at: A }: Artwork) {
  const gold = '#ffd789',
    ivory = '#fff2be',
    s = Math.sin(p * Math.PI)
  const fin = '#ff9033'
  const star = (x: number, y: number, v: number, col: string) =>
    A(x, y, v, 0, () => P('M0 -1 Q0 0 .85 0 Q0 0 0 1 Q0 0 -.85 0 Q0 0 0 -1', col))
  for (let i = 0; i < 86; i++) {
    const x = (i * 173 + 21) % 600,
      y = (i * 83 + 14) % 210
    const b = 0.6 + 0.4 * Math.sin(i + 9 * p)
    if (i % 6) E(x, y, 0.7 + b, 0.7 + b, i % 3 ? '#ffdf9d99' : gold)
    else star(x, y, 3 + b * 7, ivory)
  }
  for (let j = 0; j < 3; j++) {
    const t = p * 1.32 - j * 0.19
    if (t > 0 && t < 1)
      A(575 - 370 * t - 124 * j, 12 + t * 170, 0.7, -0.42, () => {
        c.globalAlpha = Math.sin(Math.PI * t)
        P('M0 0 L123 -1 0 3Z', '#ffc46a94')
        star(0, 0, 12, ivory)
      })
  }
  P('M0 178Q56 143 98 178Q140 168 180 204Q320 227 460 188Q508 167 548 169Q570 142 600 137V220H0Z', '#c64629')
  P('M0 186Q65 171 148 201T328 210Q500 200 600 165V220H0Z', '#831c27')
  for (let j = 0; j < 2; j++) {
    A(j ? 489 : 89, j ? 72 : 112, j ? 0.93 : 0.7, -0.4, () => {
      const glow = c.createRadialGradient(0, 0, 1, 0, 0, 85)
      glow.addColorStop(0, '#ffcf6c8c')
      glow.addColorStop(1, '#ff712900')
      E(0, 0, 85, 85, glow)
      for (let i = 0; i < 18; i++) {
        const theta = (Math.PI * i) / 9,
          t = 46 + 12 * s
        A(0, 0, 1, theta, () => {
          L(i % 3 ? gold : ivory, 1.45, 0, t * 0.47, 0, t * (i % 2 ? 0.85 : 1))
          E(0, t + 7, 1.8, 1.8, i % 3 ? fin : gold)
          A(0, 0, 1, Math.PI / 18, () => {
            L('#ffa646', 1.1, 0, t * 0.25, 0, t * 0.5)
            star(0, t * (i % 2 ? 1.24 : 1.54), 2 + (i % 3), gold)
          })
        })
      }
      star(0, 0, 9, gold)
    })
  }
  A(300 + Math.pow(1 - p, 3) * 57, 109 - 13 * s, 1, 0.06 - 0.09 * s, () => {
    c.save()
    c.rotate(-0.18)
    c.strokeStyle = '#f9cb7977'
    c.lineWidth = 1.25
    c.beginPath()
    c.ellipse(2, 0, 170, 77, 0, 0, Math.PI * 2)
    c.stroke()
    star(136, -46, 12, ivory)
    star(-119, 56, 9, gold)
    c.restore()
    P('M-15 -40Q11 -84 73 -42L54 -15Z', fin, gold, 2)
    P('M18 21Q37 66 72 65L59 22Z', fin, gold, 2)
    A(87, 12, 1, 0.17 * s, () => {
      P('M-13 -5C36 -10 29 -66 103 -54Q55 -33 47 -1Q65 51 105 53Q29 69 -13 15Z', fin, ivory, 2)
      P('M0 6Q61 -42 80 -44M0 8Q63 44 79 46', null, '#fff1c4', 1.7)
    })
    const paint = c.createLinearGradient(0, -44, 0, 49)
    paint.addColorStop(0, fin)
    paint.addColorStop(1, '#fff2c1')
    P('M-115 -9C-82 -69 19 -61 99 17C44 31 -66 79 -115 -9Z', paint, ivory, 2)
    P('M-61 -42Q-17 -4 -56 37', null, '#a45438', 2)
    for (let i = 0; i < 5; i++)
      for (let j = 0; j < 7 - i; j++) {
        const x = -30 + j * 15 + i * 5,
          y = -24 + i * 11 + j * j * 0.8
        P('M' + x + ' ' + y + ' q7 10 14 1', null, '#fdf6c4', 2)
      }
    E(-79, -10, 10, 10, ivory)
    E(-81, -10, 6.8, 6.8, '#562023')
    E(-83, -12, 2.2, 2.2, '#fffde4')
    P('M-48 7Q-20 4 1 38Q-40 40 -48 7', fin, ivory, 2)
    P('M-112 -6Q-103 0 -96 -5', null, '#8e4727', 2)
    star(-4, -53, 12 + 3 * s, ivory)
  })
}
const scenes = {
  days: [drawDays, '#fff2cc'],
  talk: [drawSocial, '#ffe4c4'],
  react: [drawSocial, '#ffe4c4'],
  posts: [drawPaper, '#fff2db'],
  read: [drawPaper, '#fff2db'],
  echoes: [drawPaper, '#ffe5de'],
  luck: [drawSocial, '#ffe7bd'],
  park: [drawPark, '#ffe9c9'],
  portrait: [drawStars, '#9a1b2c'],
} as const

function sceneArt(c: Context, w: number, h: number, key: Exclude<Scene, 'welcome'>, p: number, detail: number) {
  const [paint, sky] = scenes[key]
  const night = key === 'portrait'
  const skyPaint = c.createLinearGradient(0, 0, 0, h)
  skyPaint.addColorStop(0, night ? '#550e22' : '#fff8ea')
  skyPaint.addColorStop(0.73, sky)
  skyPaint.addColorStop(1, night ? '#631324' : sky)
  c.fillStyle = skyPaint
  c.fillRect(0, 0, w, h)
  c.save()

  const sx = w / 600,
    // 文字下方始终留出绘图区，宽屏上的日历和星星不能伸到标题里。
    sy = Math.min(sx * 1.08, 236 / 220)
  c.translate(0, h - sy * 220 + 1)
  c.scale(sx, sy)
  c.lineCap = c.lineJoin = 'round'
  const tools: Artwork = {
    c,
    key,
    p,
    detail,
    ellipse: (x, y, rx, ry, f, a = 0) => {
      c.beginPath()
      c.ellipse(x, y, rx, ry, a, 0, Math.PI * 2)
      c.fillStyle = f
      c.fill()
    },
    rect: (x, y, b, l, f, r = 0) => {
      c.fillStyle = f
      c.beginPath()
      c.roundRect(x, y, b, l, r)
      c.fill()
    },
    path: (s, f, o, n = 1) => {
      const d = new Path2D(s)
      if (f) {
        c.fillStyle = f
        c.fill(d)
      }
      if (o) {
        c.strokeStyle = o
        c.lineWidth = n
        c.stroke(d)
      }
    },
    line: (o, n, x, y, ...coords) => {
      c.strokeStyle = o
      c.lineWidth = n
      c.beginPath()
      c.moveTo(x, y)
      for (let i = 0; i < coords.length; i += 2) c.lineTo(coords[i], coords[i + 1])
      c.stroke()
    },
    at: (x, y, k, r, fn) => {
      c.save()
      c.translate(x, y)
      c.scale(k, k)
      c.rotate(r)
      fn()
      c.restore()
    },
    label: (s, x, y, size, fill, weight = 600, align = 'center') => {
      c.fillStyle = fill
      c.textAlign = align
      c.textBaseline = 'middle'
      c.font = weight + ' ' + size + 'px "PingFang SC", sans-serif'
      c.fillText(s, x, y)
    },
  }
  paint(tools)
  c.restore()
}

export function drawScene(canvas: HTMLCanvasElement, key: Scene, p: number, detail: number) {
  const c = canvas.getContext('2d'),
    w = canvas.clientWidth,
    h = canvas.clientHeight
  if (!c || !w || !h) return
  const d = Math.min(2, window.devicePixelRatio || 1)
  if (canvas.width !== Math.round(w * d) || canvas.height !== Math.round(h * d)) {
    canvas.width = Math.round(w * d)
    canvas.height = Math.round(h * d)
  }
  c.setTransform(d, 0, 0, d, 0, 0)
  c.globalAlpha = 1

  if (key === 'welcome') drawHarbor(c, w, h, p)
  else sceneArt(c, w, h, key, p, detail)
  grain ??= texture()
  const pattern = c.createPattern(grain, 'repeat')
  if (pattern) {
    c.fillStyle = pattern
    c.fillRect(0, 0, w, h)
  }
}

function drawHarbor(c: Context, w: number, h: number, p: number) {
  const enter = Math.pow(Math.max(0, 1 - p * 1.8), 3)
  const ease = Math.sin(Math.PI * p)
  const swell = ease * Math.sin(Math.PI * 4 * p),
    tilt = ease * Math.sin(Math.PI * 4 * p + 0.9)
  const blink = 1 - 0.94 * Math.max(0, 1 - Math.abs(p - 0.59) * 36)
  const jump = Math.max(0, 1 - Math.pow((p - 0.39) / 0.224, 2))
  let seed = 183
  const r = () => {
    seed = (seed * 16807) % 2147483647
    return seed / 2147483647
  }
  const g = (top: string, y1: number, bottom: string, y2: number) => {
    const f = c.createLinearGradient(0, y1, 0, y2)
    f.addColorStop(0, top)
    f.addColorStop(1, bottom)
    return f
  }
  const line = (color: string, n: number, ...points: number[]) => {
    c.beginPath()
    c.moveTo(points[0], points[1])
    for (let i = 2; i < points.length; i += 2) c.lineTo(points[i], points[i + 1])
    c.strokeStyle = color
    c.lineWidth = n
    c.stroke()
  }
  const shape = (fill: Paint | null, path: string, stroke?: string, sw = 1) => {
    const p = new Path2D(path)
    if (fill) {
      c.fillStyle = fill
      c.fill(p)
    }
    if (stroke) {
      c.lineWidth = sw
      c.strokeStyle = stroke
      c.stroke(p)
    }
  }
  const circle = (x: number, y: number, rx: number, ry: number, color: Paint, a = 0) => {
    c.beginPath()
    c.ellipse(x, y, rx, ry, a, 0, Math.PI * 2)
    c.fillStyle = color
    c.fill()
  }
  const rect = (x: number, y: number, b: number, l: number, col: Paint) => {
    c.fillStyle = col
    c.fillRect(x, y, b, l)
  }
  const drawAt = (x: number, y: number, k: number, f: () => void) => {
    c.save()
    c.translate(x, y)
    c.scale(k, k)
    f()
    c.restore()
  }
  const scale = Math.min(w / 565, 1.15),
    sw = Math.max(0.65, scale)
  const water = h - 118 * sw
  const ink = '#53232a',
    red = '#f34825',
    yellow = '#ffbd4a',
    cream = '#fff3d7'
  const horizon = '#ffc278'
  const sky = c.createLinearGradient(0, 0, 0, water)
  sky.addColorStop(0, '#ffebcb')
  sky.addColorStop(0.38, '#fff7e0')
  sky.addColorStop(0.68, '#ffe8ba')
  sky.addColorStop(1, horizon)
  rect(0, 0, w, water, sky)
  c.lineJoin = 'round'
  c.lineCap = 'round'
  const sunX = w * 0.845 - 7 * enter,
    sunY = water - 111 * sw + 16 * enter * sw
  const rad = 49 * sw
  const halo = c.createRadialGradient(sunX, sunY, rad, sunX, sunY, rad * 2.2)
  halo.addColorStop(0, '#ffab4480')
  halo.addColorStop(1, '#ffab4400')
  circle(sunX, sunY, rad * 2.2, rad * 2.2, halo)
  circle(sunX, sunY, rad, rad, g('#ff492a', sunY - rad, '#ffab34', sunY + rad))
  for (let j = 1; j < 12; j++) {
    const length = rad * Math.sqrt(1 - Math.pow(j / 12, 2))
    line('#ffdfa2', 0.4 + j * 0.115, sunX - length, sunY + (rad * j) / 12, sunX + length, sunY + (rad * j) / 12)
  }
  c.globalAlpha = 0.75
  for (let j = 0; j < 13; j++) {
    const x = w * (0.7 + r() * 0.35) + (1 - p) * sw * (10 + j),
      y = sunY + (r() - 0.5) * 156 * sw
    circle(x, y, (17 + r() * 62) * sw, (0.7 + r() * 1.8) * sw, '#fffbdf', -0.04)
  }
  c.globalAlpha = 1
  // 灯笼沿右侧悬挂，给标题、船票抬头和右上角按钮留白。
  function lantern(x: number, y: number, k: number) {
    line('#a13923', 1.25, x, 0, x, y)
    drawAt(x, y, k, () => {
      c.rotate(0.075 * tilt)
      line('#cc2f1e', 2, 0, 13, 0, 29)
      shape('#e43c1c', 'M-2 23L2 23L4 42L-4 42Z')
      line('#ffc753', 1, 0, 26, 0, 42)
      circle(0, 23, 3.4, 3.4, yellow)
      circle(0, 0, 22, 17, '#bb1f1c')
      circle(0, 0, 16, 17, '#ed3820')
      circle(0, 0, 8, 17, '#ff632a')
      for (const dir of [-1, 1]) {
        drawAt(0, 0, 1, () => {
          c.scale(dir, 1)
          shape(null, 'M7 -16C20 -11 20 11 7 16M3 -16C9 -10 9 10 3 16', '#ffb64a', 1)
        })
        rect(-9, dir * 17 - 2, 18, 4, '#962221')
        rect(-8, dir * 16 - 1, 16, 2, yellow)
      }
    })
  }
  if (h >= 245 && w >= 270) {
    const tall = h >= 400
    const x = w - Math.max(71, 95 * sw)
    lantern(x, tall ? 56 : 28, (tall ? 1 : 0.78) * sw)
    if (w >= 380) lantern(x - 49 * sw, tall ? 33 : 16, 0.56 * sw)
  }
  for (let j = 0; j < 5; j++) {
    const x = w * (0.72 + j * 0.042) + (1 - p) * 43 * sw,
      y = sunY - (35 + Math.sin(j * 1.6) * 14 + 6 * swell) * sw
    const wings = 4 + 3.6 * Math.sin(p * 22 + j * 0.6)
    drawAt(x, y, (j % 2 ? 0.48 : 0.72) * sw, () =>
      shape(null, 'M-9 -' + wings + ' Q-4 -4 0 1 Q3 -5 8 -' + (wings + 2), '#8f3731', 1.8),
    )
  }
  for (let layer = 0; layer < 3; layer++) {
    c.beginPath()
    c.moveTo(0, water)
    for (let x = 0; x <= w + 3; x += 2) {
      const u = x - enter * (8 + layer * 9)
      const height =
        (18 +
          15 * Math.sin(u * 0.016 + 1 + layer) +
          8 * Math.cos(u * 0.028 + layer) +
          5 * Math.sin(u * 0.069) +
          r() * 4) *
        (1 - layer * 0.22)
      c.lineTo(x, water - sw * (height + 13 - 6 * layer))
    }
    c.lineTo(w, water)
    c.fillStyle = ['#f8ad6b', '#e57949', '#b84535'][layer]
    c.fill()
  }
  const wave = '#e66239'
  rect(0, water, w, h - water, g('#ffc059', water, wave, water + 34 * sw))
  rect(0, water + 33 * sw, w, h - water - 33 * sw, g(wave, water + 33 * sw, '#86182b', h - 24))
  for (let j = 0; j < 235; j++) {
    let x = r() * w + sw * Math.sin(p * 8 + j) * 5,
      y = water + r() * 91 * sw + sw * Math.cos(p * 9 + j)
    c.globalAlpha = 0.16 + r() * 0.33
    line(j % 3 ? cream : ink, r() * 1.5, x, y, x + r() * 28 * sw, y - r() * 1.4)
  }
  c.globalAlpha = 1
  for (let j = 0; j < 34; j++) {
    let x = sunX + (r() - 0.5) * 84 * sw,
      y = water + r() * 62 * sw
    const light = 0.66 + 0.34 * Math.sin(p * 21 + j)
    line('#ffe4a2', 0.2 + light * r() * 1.7, x, y, x + r() * 25 * sw * light, y)
  }
  const isleX = w - 65 * sw + enter * 12
  drawAt(isleX, water - 14 * sw, sw, () => {
    shape('#842635', 'M-109 22 L-99 14 -82 12 -72 6 -50 4 -38 -9 -22 -14 4 -21 55 -13 71 -6 90 27Z')
    shape('#c4452e', 'M-78 10 L-49 -6 -27 -16 41 -21 78 -9 78 0 30 -4 9 0 -11 -7 -30 -3Z')
    for (const x of [-42, -32, 31, 43, 54, 60]) {
      const y = x < 0 ? -7 : -16
      drawAt(x, y, 0.65 + r() * 0.7, () =>
        shape('#702037', 'M0 0 L-7 0 -3 -6 -6 -6 -2 -14 -5 -13 0 -28 5 -13 3 -14 7 -6 4 -6 9 0Z'),
      )
    }

    shape(cream, 'M-13 -12 L-8 -70 8 -70 13 -12Z')
    shape('#df613e', 'M-10 -56 L9 -56 11 -43 -11 -43Z')
    shape('#cc5938', 'M-12 -30 L12 -30 13 -17 -13 -17Z')
    shape('#7f172838', 'M3 -70 L8 -70 13 -12 7 -12Z')
    rect(-12, -72, 24, 4, ink)
    rect(-7, -85, 14, 14, ink)
    rect(-5, -82, 10, 9, yellow)
    line(ink, 1.6, 0, -83, 0, -72)
    line(ink, 1, 0, -100, 0, -91)
    shape(red, 'M-11 -84 L0 -94 11 -84Z')
    circle(0, -99, 1.7, 1.7, ink)
    rect(-4, -40, 4, 6, ink)
    rect(-3, -65, 3, 5, ink)
    rect(-29, -22, 18, 11, cream)
    rect(-24, -19, 5, 8, ink)
    shape(red, 'M-33 -21 L-21 -31 -7 -21Z')
    shape('#561729', 'M-50 15 L-30 8 -13 10 7 1 22 9 49 7 57 18 83 13 83 33Z')
  })
  const boatX = Math.max(187 * sw, w * 0.53 + enter * 17 * sw)
  drawAt(boatX, water + (46 + 4.3 * swell) * sw, sw, () => {
    circle(0, 17, 88, 4, '#69213280')
    for (let k = 0; k < 5; k++) line(cream, 0.8, -72 + k * 18, 18 + k * 2, -41 + k * 16, 18 + k * 2)
    c.rotate(0.038 * tilt)
    shape('#e89744', 'M16 -23 Q48 -9 47 -40 Q46 -49 54 -47 Q66 -44 58 -27 Q50 -9 19 -10Z', ink, 1.7)
    line('#a6532d', 3, 50, -30, 55, -26)
    shape('#b5332c', 'M-21 -15 Q-20 -49 4 -46 Q25 -43 24 -13Z', ink, 2)
    shape(
      cream,
      'M-27 -56 L-27 -79 -14 -68 Q-5 -71 4 -68 L20 -81 20 -57 Q29 -33 -6 -34 Q-32 -34 -27 -56Z',
      ink,
      2.2,
    )
    shape('#ee9947', 'M-26 -54 L-26 -77 -15 -67 Q-10 -69 -3 -68 L-9 -54 -16 -50Z')
    shape('#ee9947', 'M2 -68 L18 -79 19 -57 8 -58Z')
    shape(ink, 'M-29 -67 Q-18 -83 4 -78 L12 -67 Q-12 -70 -29 -64Z')
    shape('#f2c15e', 'M-36 -62 L-23 -68 6 -67 Q-20 -61 -36 -62Z')
    circle(-19, -52, 1.9, 2.4 * blink, ink)
    circle(-4, -53, 1.9, 2.4 * blink, ink)
    circle(-12, -49, 2, 1.4, '#a94f3c')
    shape(null, 'M-16 -46 Q-13 -44 -12 -48 Q-10 -44 -7 -46', ink, 1.1)
    for (let i = 0; i < 2; i++) {
      line(ink, 1, 6, -49 + i * 3, 19, -51 + i * 5)
      line(ink, 1, -23, -48 + i * 3, -34, -49 + i * 5)
    }
    shape(red, 'M-19 -36 Q-4 -32 12 -38 L13 -32 Q-2 -26 -18 -31Z')
    c.save()
    c.translate(10, -34)
    c.rotate(0.09 * ease * Math.sin(p * 28))
    c.translate(-10, 34)
    shape(red, 'M9 -34 Q27 -45 40 -37 L33 -35 35 -30 Q19 -36 9 -32Z')
    c.restore()
    shape(null, 'M-7 -9 Q-91 -111 -136 -50', '#462d20', 2.5)
    shape(null, 'M-136 -50 Q-142 -22 -134 0', '#fffbdb', 1)
    circle(-134, 0, 3, 4, red)
    circle(-26, -28, 6, 5, cream)
    circle(-15, -19, 6, 4.5, cream)
    shape('#c24d32', 'M-74 -20 Q-20 -9 75 -20 L49 10 Q0 18 -46 10Z', ink, 2)
    shape('#f7d089', 'M-74 -21 Q-15 -12 76 -21 L71 -14 Q-9 -7 -69 -15Z')
    shape(ink, 'M-55 1 Q-10 6 60 -1 L48 11 Q-11 18 -45 11Z')
    circle(-39, -6, 3.2, 3.2, cream)
    circle(43, -6, 3.2, 3.2, cream)
    drawAt(-163 + 8 * jump, -36 * jump, 1, () => {
      c.rotate(-0.48 + (p - 0.39) * jump * 7)
      shape('#ff9848', 'M-10 0 Q3 -16 17 0 Q6 12 -10 0 L-20 7 -18 0 -20 -7Z')
      circle(9, -1, 1.5, 1.5, ink)
      line(cream, 2, 3, -5, 1, 4)
    })
    if (p > 0.6 && p < 0.85) {
      const v = (p - 0.6) / 0.25
      c.globalAlpha = 1 - v
      for (let j = 0; j < 7; j++)
        circle(-163 + (j - 3) * v * 8, 4 - (10 + (j % 3) * 5) * Math.sin(Math.PI * v), 1.2, 2, cream)
      c.globalAlpha = 1
    }
  })
  for (let i = 0; i < 4; i++) {
    const y = water + (69 + 12 * i) * sw
    c.beginPath()
    c.moveTo(0, h)
    for (let x = 0; x < w + 4; x += 2)
      c.lineTo(
        x,
        y + Math.sin(x / 41 + i * 1.4 + p * 3.6) * 5 * sw + Math.cos(x / 19 + i * 1.2 - p * 6.2) * 1.6 * sw,
      )
    c.lineTo(w, h)
    c.strokeStyle = i % 2 ? '#f59147' : '#ffcf7c'
    c.lineWidth = 1.1 * sw
    c.stroke()
    c.fillStyle = ['#b1352b', '#981d28', '#7c0e26', '#580f21'][i]
    c.fill()
  }
}
