<script>
// Shows the assistant's answer with bold text, lists and paragraphs (see markdown.js).
import { h } from 'vue'
import { parseMarkdown } from './markdown'

const inline = (parts) => parts.map((p) => (p.b ? h('strong', p.t) : p.i ? h('em', p.t) : p.t))

export default {
  props: { text: { type: String, default: '' } },
  render() {
    return h(
      'div',
      { class: 'rich' },
      parseMarkdown(this.text).map((b) => {
        if (b.type === 'ul') return h('ul', b.items.map((it) => h('li', inline(it))))
        if (b.type === 'ol') return h('ol', { start: b.start }, b.items.map((it) => h('li', inline(it))))
        if (b.type === 'h') return h('p', { class: 'rich-h' }, inline(b.parts))
        return h('p', inline(b.parts))
      })
    )
  },
}
</script>
