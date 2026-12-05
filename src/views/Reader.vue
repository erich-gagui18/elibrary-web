<script setup>
import { ref, computed, watch, onMounted, onBeforeUnmount } from 'vue'
import { useRoute, RouterLink } from 'vue-router'
import { api } from '../api'
import { store, notify } from '../store'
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

// ---------- Bookmarks (members; they sync with the Android app) ----------
const marks = ref([])
const showMarks = ref(false)
const isMarked = computed(() => marks.value.some((m) => m.page === data.value?.page))

async function loadMarks() {
  if (!store.user) {
    marks.value = []
    return
  }
  try {
    marks.value = await api(`/books/${id}/bookmarks`)
  } catch {
    /* bookmarks are optional: reading still works */
  }
}

/** A short quote from the page, so the bookmark list is readable. */
function snippet() {
  const first = blocks.value.find((b) => !b.heading)
  return first ? first.text.replace(/\s+/g, ' ').slice(0, 90) : ''
}

async function toggleMark() {
  if (!store.user) return notify('Log in to save bookmarks that sync with the app.')
  if (!data.value) return
  try {
    const existing = marks.value.find((m) => m.page === data.value.page)
    if (existing) {
      await removeMark(existing)
    } else {
      const m = await api(`/books/${id}/bookmarks`, { method: 'POST', body: { page: data.value.page, label: snippet() } })
      marks.value = [...marks.value, m].sort((a, b) => a.page - b.page)
      notify(`Bookmarked page ${m.page}.`)
    }
  } catch (e) {
    notify(e.message)
  }
}

async function removeMark(m) {
  try {
    await api(`/bookmarks/${m.id}`, { method: 'DELETE' })
    marks.value = marks.value.filter((x) => x.id !== m.id)
    notify('Bookmark removed.')
  } catch (e) {
    notify(e.message)
  }
}

function openMark(m) {
  showMarks.value = false
  go(m.page)
}

// ---------- Go to any page ----------
const jumpTo = ref('')
function jump() {
  const n = Math.round(Number(jumpTo.value))
  const last = data.value?.total_pages ?? 1
  if (!n || n < 1 || n > last) return notify(`Enter a page from 1 to ${last}.`)
  jumpTo.value = ''
  go(n)
}

onMounted(() => {
  // A bookmark opened from the Account page arrives as ?page=; otherwise continue where you stopped.
  load(Number(route.query.page) || get(`el_page_${id}`, 1))
  loadMarks()
  window.addEventListener('keydown', keys)
})
watch(() => store.user?.id, loadMarks)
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
      <div class="reader-tools">
        <button class="btn ghost small" :aria-pressed="isMarked" @click="toggleMark">{{ isMarked ? '★ Bookmarked' : '☆ Bookmark' }}</button>
        <button class="btn ghost small" :aria-expanded="showMarks" @click="showMarks = !showMarks">
          Bookmarks{{ marks.length ? ` (${marks.length})` : '' }}
        </button>
      </div>
      <div class="reader-size">
        <button class="btn ghost small" aria-label="Smaller text" @click="resize(-0.1)">A−</button>
        <button class="btn ghost small" aria-label="Larger text" @click="resize(0.1)">A+</button>
      </div>
    </header>

    <aside v-if="showMarks" class="marks" aria-label="Bookmarks">
      <p v-if="!store.user" class="muted">Log in to keep bookmarks that sync with the Android app.</p>
      <p v-else-if="!marks.length" class="muted">No bookmarks in this book yet. Press “Bookmark” on a page to add one.</p>
      <ul v-else>
        <li v-for="m in marks" :key="m.id">
          <button class="mark-go" @click="openMark(m)">
            <b>Page {{ m.page }}</b>
            <span v-if="m.label">{{ m.label }}</span>
          </button>
          <button class="link-btn" :aria-label="`Remove the bookmark on page ${m.page}`" @click="removeMark(m)">Remove</button>
        </li>
      </ul>
    </aside>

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
      <span>{{ isMarked ? '★ ' : '' }}Page {{ data.page }} of {{ data.total_pages }}</span>
      <button class="btn solid small" :disabled="loading || data.page >= data.total_pages" @click="go(data.page + 1)">Next</button>
    </nav>

    <form v-if="data" class="jump" @submit.prevent="jump">
      <label class="sr" for="jump">Go to page</label>
      <input id="jump" v-model="jumpTo" type="number" inputmode="numeric" min="1" :max="data.total_pages" :placeholder="`Go to page (1 to ${data.total_pages})`" />
      <button class="btn ghost small" :disabled="loading || jumpTo === ''">Go</button>
    </form>
  </section>
</template>
