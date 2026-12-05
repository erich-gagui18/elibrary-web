<script setup>
import { ref, computed, nextTick, onMounted } from 'vue'
import { store, askAssistant, loadChatUsage, saveBook, isSaved } from '../store'
import RichText from '../RichText.vue'
import { toolSummary } from '../format'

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

onMounted(loadChatUsage)

// Limits are enforced by the API. This only shows the counter and stops sending once it reaches zero.
const usage = computed(() => store.chatUsage)
const limited = computed(() => usage.value?.limit > 0 && usage.value?.remaining === 0)
const usageText = computed(() => {
  const u = usage.value
  if (!u || !(u.limit > 0)) return ''
  const left = u.remaining ?? Math.max(0, u.limit - u.used)
  const who = u.tier === 'guest' ? ' Log in for more.' : ''
  return `${left} of ${u.limit} questions left today.${left === 0 ? who : ''}`
})

const examples = ['Recommend a short adventure book', 'Compare Dracula and Frankenstein', 'What categories do you have?']
</script>

<template>
  <section class="hero">
    <h1>Assistant</h1>
    <p class="lede">Ask about the books in this library. It searches the real catalog and can propose saving a book to your library. It cannot answer questions about anything else.</p>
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
        <p v-if="m.pending">
          <span class="typing" role="status" aria-label="The assistant is thinking"><i></i><i></i><i></i></span>
        </p>
        <RichText v-else-if="m.role === 'assistant' && !m.error" :text="m.content" />
        <p v-else>{{ m.content }}</p>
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
        <small v-if="toolSummary(m.tools)" class="used">{{ toolSummary(m.tools) }}</small>
      </div>
    </div>

    <p v-if="usageText" class="quota" :class="{ out: limited }" role="status">{{ usageText }}</p>

    <form class="composer" @submit.prevent="send">
      <label class="sr" for="ask">Ask the assistant</label>
      <input id="ask" v-model="text" type="text" placeholder="Ask about a book" autocomplete="off" maxlength="500" :disabled="limited" />
      <button class="btn solid" :disabled="busy || limited || !text.trim()">{{ busy ? 'Wait' : 'Send' }}</button>
    </form>
  </section>
</template>
