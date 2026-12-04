<script setup>
import { ref, computed, onMounted, onBeforeUnmount } from 'vue'
import { useRoute, RouterLink } from 'vue-router'
import { api } from '../api'
import { splitTitle, shortTitle, parseBlocks } from '../format'

const route = useRoute()
const id = route.params.id

const data = ref(null)
const error = ref('')
const loading = ref(false)

// The last page and the text size are remembered in this browser.
const get = (k, d) => {
  try { return JSON.parse(localStorage.getItem(k)) ?? d } catch { return d }
}
const set = (k, v) => {
  try { localStorage.setItem(k, JSON.stringify(v)) } catch { /* storage blocked: reading still works */ }
}
const size = ref(get('el_size', 1.15))

// Same blocks as the PDF: headings and paragraphs from the same text.
const blocks = computed(() => parseBlocks(data.value?.text ?? ''))
const parts = computed(() => splitTitle(data.value?.title ?? ''))

async function load(page) {
  loading.value = true
  error.value = ''
  try {
    data.value = await api(`/books/${id}/read`, { params: { page, chars: 3000 } })
    set(`el_page_${id}`, data.value.page)
    window.scrollTo({ top: 0 })
  } catch (e) {
    error.value = e.message
  } finally {
    loading.value = false
  }
}

const go = (n) => {
  if (!data.value || n < 1 || n > data.value.total_pages) return
  load(n)
}
function resize(d) {
  size.value = Math.min(2, Math.max(0.85, +(size.value + d).toFixed(2)))
  set('el_size', size.value)
}
function keys(e) {
  if (e.target.tagName === 'INPUT') return
  if (e.key === 'ArrowRight') go((data.value?.page ?? 1) + 1)
  if (e.key === 'ArrowLeft') go((data.value?.page ?? 1) - 1)
}

onMounted(() => {
  load(get(`el_page_${id}`, 1))
  window.addEventListener('keydown', keys)
})
onBeforeUnmount(() => window.removeEventListener('keydown', keys))
</script>

<template>
  <section class="reader">
    <header class="reader-bar">
      <RouterLink to="/" class="btn ghost small">Back</RouterLink>
      <div class="reader-title">
        <h1 :title="data?.title">{{ data ? shortTitle(data.title) : 'Loading…' }}</h1>
        <p v-if="data" class="author">{{ data.author }}</p>
      </div>
      <div class="reader-size">
        <button class="btn ghost small" aria-label="Smaller text" @click="resize(-0.1)">A−</button>
        <button class="btn ghost small" aria-label="Larger text" @click="resize(0.1)">A+</button>
      </div>
    </header>

    <p v-if="error" class="notice" role="alert">
      {{ error }}
      <button class="btn ghost small" @click="load(data?.page ?? 1)">Try again</button>
    </p>
    <div v-else-if="loading && !data" class="page" aria-busy="true">
      <p class="count">Opening the book. The first page can take a few seconds.</p>
      <div class="title-block">
        <span class="skel sk-line w60 center"></span>
        <span class="skel sk-line w40 center"></span>
      </div>
      <span v-for="n in 14" :key="n" class="skel sk-line" :class="n % 5 === 0 ? 'w40' : n % 3 === 0 ? 'w90' : 'w100'"></span>
    </div>

    <article v-if="data" class="page" :style="{ fontSize: size + 'rem' }" :aria-busy="loading">
      <header v-if="data.page === 1" class="title-block">
        <h2>{{ parts.main }}</h2>
        <p v-if="parts.sub" class="subtitle">{{ parts.sub }}</p>
        <p class="byline">{{ data.author }}</p>
      </header>
      <template v-for="(b, i) in blocks" :key="i">
        <h3 v-if="b.heading" class="chapter">{{ b.text }}</h3>
        <p v-else>{{ b.text }}</p>
      </template>
    </article>

    <nav v-if="data" class="pager" aria-label="Pages">
      <button class="btn ghost small" :disabled="loading || data.page <= 1" @click="go(data.page - 1)">Previous</button>
      <span>Page {{ data.page }} of {{ data.total_pages }}</span>
      <button class="btn solid small" :disabled="loading || data.page >= data.total_pages" @click="go(data.page + 1)">Next</button>
    </nav>
  </section>
</template>
