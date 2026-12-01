type GearReport = { powerDamage?: number; powerBlocked?: number; affixDamage?: number; affixBlocked?: number }

function effects(damage = 0, blocked = 0) {
  const parts = []
  if (damage) parts.push((damage > 0 ? '多打 ' : '少打 ') + Math.abs(damage) + ' 点')
  if (blocked) parts.push((blocked > 0 ? '少挨 ' : '多挨 ') + Math.abs(blocked) + ' 点')
  return parts.join('，')
}

export function gearBattleEffects(report: GearReport) {
  if (report.powerDamage !== undefined && report.powerBlocked !== undefined) {
    return [
      { label: '主属性浮动（相对图纸）', effect: effects(report.powerDamage, report.powerBlocked) },
      { label: '词缀', effect: effects(report.affixDamage, report.affixBlocked) },
    ]
  }
  // 早期战报只保存两项合计，无法还原各自的数值。
  if (report.affixDamage !== undefined || report.affixBlocked !== undefined) {
    return [{ label: '主属性与词缀合计（旧战报）', effect: effects(report.affixDamage, report.affixBlocked) }]
  }
  return []
}

export function compareGearEffects(current: GearReport, candidate: GearReport) {
  const sides = [gearBattleEffects(current), gearBattleEffects(candidate)]
  const labels = new Set(sides.flat().map(row => row.label))
  return Array.from(labels, label => ({
    label,
    cells: sides.map(rows => {
      const row = rows.find(entry => entry.label === label)
      return row ? row.effect || '0 点' : '—'
    }),
  }))
}
