// Builds the downloadable PDF in the browser from the same text the reader shows.
// (The hosted API stays light: it only authorizes and counts the download.)
import { splitTitle, parseBlocks, fileName } from './format'

const W = 419.53 // A5 in points
const H = 595.28
const MX = 46
const TOP = 54
const BOTTOM = 58
const LINE = 15.5

/**
 * jsPDF's built-in fonts only know the Latin-1 character set, so curly quotes, dashes and a few
 * other characters are swapped for plain equivalents. Accented letters (é, ñ, ü ...) are kept.
 */
function latin(s) {
  return s
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
    .replace(/[\u2018\u2019\u201A\u2032]/g, "'")
    .replace(/[\u201C\u201D\u201E\u2033]/g, '"')
    .replace(/\u2013/g, '-')
    .replace(/\u2014/g, '--')
    .replace(/\u2026/g, '...')
    .replace(/\u2022/g, '*')
    .replace(/\u0153/g, 'oe')
    .replace(/\u0152/g, 'OE')
    .replace(/\u017F/g, 's')
    .replace(/[^\u0000-\u00FF]/g, (ch) => {
      const base = ch.normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      return /^[\u0020-\u00FF]+$/.test(base) ? base : '?'
    })
}

const tick = () => new Promise((r) => setTimeout(r)) // lets the page stay responsive on long books

/** Makes the PDF and starts the browser's download. `book` is { title, author, text } from /books/{id}/text. */
export async function savePdf(book, onProgress) {
  const { jsPDF } = await import('jspdf') // loaded only when someone downloads
  const doc = new jsPDF({ unit: 'pt', format: 'a5', compress: true })
  const usable = W - MX * 2
  const { main, sub } = splitTitle(book.title)

  // ---- Title page ----
  let y = 170
  doc.setFont('times', 'bold').setFontSize(24)
  for (const l of doc.splitTextToSize(latin(main), usable)) {
    doc.text(l, W / 2, y, { align: 'center' })
    y += 30
  }
  if (sub) {
    y += 6
    doc.setFont('times', 'italic').setFontSize(13)
    for (const l of doc.splitTextToSize(latin(sub), usable)) {
      doc.text(l, W / 2, y, { align: 'center' })
      y += 18
    }
  }
  y += 22
  doc.setFont('times', 'normal').setFontSize(15)
  doc.text(latin(book.author || ''), W / 2, y, { align: 'center' })
  doc.setFontSize(8)
  doc.text('Text from Project Gutenberg (gutenberg.org). Public domain in the United States.', W / 2, H - 40, { align: 'center' })

  // ---- Body ----
  const blocks = parseBlocks(book.text)
  doc.addPage()
  y = TOP
  doc.setFont('times', 'normal').setFontSize(11)

  for (let i = 0; i < blocks.length; i++) {
    const b = blocks[i]
    if (b.heading) {
      doc.setFont('times', 'bold').setFontSize(15)
      const lines = doc.splitTextToSize(latin(b.text), usable)
      if (y > TOP && y + lines.length * 20 + 70 > H - BOTTOM) {
        doc.addPage() // keep a heading together with the text after it
        y = TOP
      } else if (y > TOP) {
        y += 14
      }
      for (const l of lines) {
        doc.text(l, W / 2, y, { align: 'center' })
        y += 20
      }
      y += 8
      doc.setFont('times', 'normal').setFontSize(11)
    } else {
      for (const l of doc.splitTextToSize(latin(b.text), usable)) {
        if (y > H - BOTTOM) {
          doc.addPage()
          y = TOP
        }
        doc.text(l, MX, y)
        y += LINE
      }
      y += 5
    }
    if (i % 150 === 0) {
      onProgress?.(i / blocks.length)
      await tick()
    }
  }

  // ---- Page numbers (the title page has none) ----
  const pages = doc.getNumberOfPages()
  doc.setFontSize(9)
  for (let p = 2; p <= pages; p++) {
    doc.setPage(p)
    doc.text(String(p - 1), W / 2, H - 28, { align: 'center' })
  }

  doc.save(fileName(book.title))
  return pages
}
