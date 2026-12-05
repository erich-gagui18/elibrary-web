// A tiny, safe Markdown reader for the assistant's answers: **bold**, *italic*, bullet and numbered
// lists, headings and paragraphs. It returns plain data and never produces HTML, so nothing a
// model (or anyone) writes can inject markup.

/** "a **b** c" -> [{ t: 'a ' }, { t: 'b', b: true }, { t: ' c' }] */
export function parseInline(text) {
  const parts = []
  const re = /\*\*(.+?)\*\*|\*([^*\s](?:[^*]*[^*\s])?)\*/g
  let last = 0
  let m
  while ((m = re.exec(text))) {
    if (m.index > last) parts.push({ t: text.slice(last, m.index) })
    parts.push(m[1] !== undefined ? { t: m[1], b: true } : { t: m[2], i: true })
    last = re.lastIndex
  }
  if (last < text.length) parts.push({ t: text.slice(last) })
  return parts
}

/** Blocks: { type: 'p' | 'h', parts } | { type: 'ul' | 'ol', items: parts[], start? } */
export function parseMarkdown(text = '') {
  const blocks = []
  let list = null
  for (const raw of text.replace(/\r/g, '').split('\n')) {
    const line = raw.trimEnd()
    const bullet = /^\s*[*\-\u2022]\s+(.*)$/.exec(line)
    const numbered = /^\s*(\d+)[.)]\s+(.*)$/.exec(line)
    const heading = /^#{1,6}\s+(.*)$/.exec(line)

    if (bullet) {
      if (!list || list.type !== 'ul') blocks.push((list = { type: 'ul', items: [] }))
      list.items.push(parseInline(bullet[1]))
    } else if (numbered) {
      if (!list || list.type !== 'ol') blocks.push((list = { type: 'ol', start: Number(numbered[1]), items: [] }))
      list.items.push(parseInline(numbered[2]))
    } else if (line.trim() === '') {
      list = null
    } else {
      list = null
      blocks.push(heading ? { type: 'h', parts: parseInline(heading[1]) } : { type: 'p', parts: parseInline(line.trim()) })
    }
  }
  return blocks
}
