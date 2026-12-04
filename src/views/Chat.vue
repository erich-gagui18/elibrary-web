<script setup>
import { ref, nextTick } from 'vue'
import { store, askAssistant, saveBook, isSaved } from '../store'

const text = ref('')
const busy = ref(false)
const box = ref(null)

async function send() {
  const t = text.value.trim()
  if (!t || busy.value) return
  text.value = ''
  busy.value = true
  const run = askAssistant(t)
  await nextTick()
  scroll()
  await run
  busy.value = false
  await nextTick()
  scroll()
}

function ask(q) {
  text.value = q
  send()
}

const scroll = () => box.value?.scrollTo({ top: box.value.scrollHeight, behavior: 'smooth' })

// The assistant only proposes a save. Pressing Confirm makes the real call.
const confirm = (a) => saveBook({ id: a.book_id, title: a.title })

const examples = ['Recommend a short adventure book', 'Compare Dracula and Frankenstein', 'What categories do you have?']
</script>

<template>
  <section class="hero">
    <h1>Assistant</h1>
    <p class="lede">Ask about the books. It searches the real catalog and can propose saving a book to your library.</p>
  </section>

  <section class="catalog chat">
    <div ref="box" class="log" aria-live="polite">
      <div v-if="!store.chat.length" class="empty left">
        <img src="/logo-mark.png" class="empty-mark" alt="" width="56" height="56" />
        <p>Try one of these:</p>
        <p class="examples">
          <button v-for="e in examples" :key="e" class="btn ghost small" @click="ask(e)">{{ e }}</button>
        </p>
      </div>

      <div v-for="(m, i) in store.chat" :key="i" class="msg" :class="[m.role, { error: m.error }]">
        <p>
          <span v-if="m.pending" class="typing" role="status" aria-label="The assistant is thinking"><i></i><i></i><i></i></span>
          <template v-else>{{ m.content }}</template>
        </p>
        <div v-if="m.actions?.length" class="msg-actions">
          <button
            v-for="a in m.actions"
            :key="a.book_id"
            class="btn solid small"
            :disabled="isSaved(a.book_id)"
            @click="confirm(a)"
          >
            {{ isSaved(a.book_id) ? `Saved “${a.title}”` : `Confirm: save “${a.title}”` }}
          </button>
        </div>
        <small v-if="m.tools?.length" class="used">Used: {{ [...new Set(m.tools)].join(', ') }}</small>
      </div>
    </div>

    <form class="composer" @submit.prevent="send">
      <label class="sr" for="ask">Ask the assistant</label>
      <input id="ask" v-model="text" type="text" placeholder="Ask the assistant" autocomplete="off" maxlength="2000" />
      <button class="btn solid" :disabled="busy || !text.trim()">{{ busy ? 'Wait' : 'Send' }}</button>
    </form>
  </section>
</template>
