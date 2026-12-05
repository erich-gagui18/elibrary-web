// Shared by the reader, the PDF builder and the admin page, so a book looks the same everywhere.

/** "A Carol in Prose; Being a Ghost Story" -> { main: "A Carol in Prose", sub: "Being a Ghost Story" } */
export function splitTitle(full = '') {
  const m = /\s*[:;]\s+/.exec(full)
  if (!m || m.index < 3) return { main: full.trim(), sub: '' }
  return { main: full.slice(0, m.index).trim(), sub: full.slice(m.index + m[0].length).trim() }
}

/** Short form for tight spaces (admin lists, file names). */
export const shortTitle = (full) => splitTitle(full).main

/** The API marks chapter-style headings with a leading "# "; everything else is a paragraph. */
export function parseBlocks(text = '') {
  return text
    .split('\n\n')
    .filter((p) => p.trim() !== '')
    .map((p) => (p.startsWith('# ') ? { heading: true, text: p.slice(2) } : { heading: false, text: p }))
}

export function fileName(title) {
  const base = shortTitle(title).replace(/[^\w\s-]/g, '').trim().replace(/\s+/g, ' ').slice(0, 60)
  return (base || 'book') + '.pdf'
}

// The assistant's tools run on the server. Their internal names are never shown to people:
// this turns them into a plain sentence (unknown names are simply left out).
const TOOL_LABELS = {
  search_books: 'Searched the catalog',
  get_book_details: 'Looked up book details',
  compare_books: 'Compared books',
  list_categories: 'Checked the categories',
  my_library: 'Looked at your library',
  save_to_library: 'Prepared a save for you to confirm',
}

export function toolSummary(names = []) {
  return [...new Set(names)].map((n) => TOOL_LABELS[n]).filter(Boolean).join(' · ')
}
