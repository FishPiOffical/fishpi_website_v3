export interface ItemHintSection {
  title: string
  layout?: 'item-summary'
  rows: { text: string; label?: string; grade?: number }[]
}

export function itemHintAttributes(sections: ItemHintSection[], description?: string) {
  const groups = sections.filter(section => section.rows.length)
  return {
    'aria-description': description ?? groups.map(({ title, rows }) => [
      title,
      ...rows.map(row => row.label ? row.label + ' · ' + row.text : row.text),
    ].join('\n')).join('\n'),
    'data-item-sections': JSON.stringify(groups),
  }
}

export function readItemHintSections(value?: string): ItemHintSection[] | undefined {
  if (!value) return
  try {
    const groups = JSON.parse(value)
    if (Array.isArray(groups) && groups.length && groups.every(group =>
      typeof group?.title === 'string' && Array.isArray(group.rows) && group.rows.length
      && group.rows.every((row: ItemHintSection['rows'][number]) => typeof row?.text === 'string'
        && (row.label === undefined || typeof row.label === 'string')))) return groups
  } catch {
    // A plain accessible description is still available on the trigger.
  }
}
