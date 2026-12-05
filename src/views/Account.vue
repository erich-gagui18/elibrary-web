<script setup>
import { ref, computed, watch, onMounted } from 'vue'
import { RouterLink, useRouter } from 'vue-router'
import { store, logout, notify } from '../store'
import { api } from '../api'
import { shortTitle } from '../format'

const router = useRouter()
const summary = ref(null)
const marks = ref([])
const loading = ref(false)
const error = ref('')

async function load() {
  if (!store.user) {
    summary.value = null
    marks.value = []
    return
  }
  loading.value = true
  error.value = ''
  try {
    const [s, m] = await Promise.all([api('/account/summary'), api('/bookmarks')])
    summary.value = s
    marks.value = m.slice(0, 6)
  } catch (e) {
    error.value = e.message
  } finally {
    loading.value = false
  }
}
onMounted(load)
watch(() => store.user?.id, load)

const guestCounter = computed(() => {
  const s = store.status
  return s ? `${s.remaining} of ${s.limit} guest downloads left` : ''
})
const used = computed(() => summary.value?.downloads ?? null)
const usedPct = computed(() => (used.value ? Math.min(100, (used.value.used / used.value.limit) * 100) : 0))
const cards = computed(() => {
  const s = summary.value?.stats
  return s
    ? [
        ['Saved books', s.saved],
        ['Favorites', s.favorites],
        ['Bookmarks', s.bookmarks],
        ['Downloads', s.downloads],
      ]
    : []
})

const when = (iso) => (iso ? new Date(iso).toLocaleDateString([], { dateStyle: 'medium' }) : '')

function resetReading() {
  try {
    Object.keys(localStorage)
      .filter((k) => k.startsWith('el_page_') || k === 'el_size')
      .forEach((k) => localStorage.removeItem(k))
  } catch {
    /* storage blocked: nothing to reset */
  }
  notify('Reading positions and text size were reset on this device.')
}

async function signOut() {
  await logout()
  router.push('/')
}
</script>

<template>
  <section class="hero">
    <h1>Account</h1>
    <p class="lede">{{ store.user ? 'Your profile, downloads and reading in one place.' : 'Log in to unlock your library, bookmarks and more downloads.' }}</p>
  </section>

  <section class="account-page">
    <!-- ================= Signed in ================= -->
    <template v-if="store.user">
      <div class="panel profile">
        <div class="avatar" aria-hidden="true">{{ store.user.name?.charAt(0).toUpperCase() }}</div>
        <div class="who">
          <h2>{{ store.user.name }}</h2>
          <p class="muted">{{ store.user.email }}</p>
          <p class="badges">
            <span class="pill">{{ store.user.role === 'admin' ? 'Administrator' : 'Member' }}</span>
            <span v-if="summary" class="pill" :class="{ warn: !summary.email_confirmed }">
              {{ summary.email_confirmed ? 'Email confirmed' : 'Email not confirmed' }}
            </span>
            <span v-if="summary?.member_since" class="pill">Member since {{ when(summary.member_since) }}</span>
          </p>
        </div>
        <div class="stack side">
          <RouterLink v-if="store.user.role === 'admin'" to="/admin" class="btn solid small">Admin dashboard</RouterLink>
          <button class="btn ghost small" @click="signOut">Log out</button>
        </div>
      </div>

      <div v-if="error" class="notice" role="alert">
        {{ error }}
        <button class="btn ghost small" @click="load">Try again</button>
      </div>

      <div class="stat-grid">
        <template v-if="summary">
          <div v-for="c in cards" :key="c[0]" class="stat">
            <span class="stat-label">{{ c[0] }}</span>
            <strong class="stat-num">{{ c[1] }}</strong>
          </div>
        </template>
        <template v-else-if="!error">
          <div v-for="n in 4" :key="n" class="stat skeleton" aria-hidden="true"></div>
        </template>
      </div>

      <div v-if="used" class="panel">
        <div class="panel-head">
          <h2>Downloads</h2>
          <span class="muted">{{ used.remaining }} of {{ used.limit }} left</span>
        </div>
        <div class="meter" role="img" :aria-label="`${used.used} of ${used.limit} downloads used`"><span :style="{ width: usedPct + '%' }"></span></div>
        <p class="muted small-note">Members can download {{ used.limit }} books as PDF. Reading books online is unlimited.</p>
      </div>

      <div class="two">
        <div class="panel">
          <h2>Bookmarks</h2>
          <p v-if="!marks.length" class="muted">Press “Bookmark” while reading and it appears here, on the website and in the app.</p>
          <ul class="plain">
            <li v-for="m in marks" :key="m.id">
              <RouterLink class="clip" :to="{ path: `/read/${m.book_id}`, query: { page: m.page } }" :title="m.book?.title">
                {{ shortTitle(m.book?.title || '') }}
              </RouterLink>
              <span class="muted">Page {{ m.page }}<template v-if="m.label"> · “{{ m.label }}”</template></span>
            </li>
          </ul>
        </div>

        <div class="panel">
          <h2>Recent downloads</h2>
          <p v-if="summary && !summary.recent_downloads.length" class="muted">Nothing downloaded yet.</p>
          <ul class="plain">
            <li v-for="(d, i) in summary?.recent_downloads ?? []" :key="i">
              <span class="clip" :title="d.title">{{ shortTitle(d.title || '') }}</span>
              <span class="muted">{{ when(d.at) }}</span>
            </li>
          </ul>
        </div>
      </div>

      <div class="panel">
        <h2>Shortcuts</h2>
        <div class="quick">
          <RouterLink to="/library" class="btn ghost">My Library</RouterLink>
          <RouterLink to="/assistant" class="btn ghost">Ask the assistant</RouterLink>
          <RouterLink to="/" class="btn ghost">Browse the catalog</RouterLink>
        </div>
      </div>
    </template>

    <!-- ================= Guest ================= -->
    <template v-else>
      <div class="panel">
        <h2>Browsing as a guest</h2>
        <p v-if="guestCounter" class="counter pill">{{ guestCounter }}</p>
        <p class="muted">Create a free account to get:</p>
        <ul class="perks">
          <li>10 PDF downloads instead of 5</li>
          <li>My Library and favorites that follow you between the website and the app</li>
          <li>Bookmarks in every book</li>
          <li>The assistant can save books for you (you confirm each one)</li>
        </ul>
        <div class="quick">
          <RouterLink to="/register" class="btn solid">Create an account</RouterLink>
          <RouterLink to="/login" class="btn ghost">Log in</RouterLink>
        </div>
      </div>
    </template>

    <!-- ================= Everyone ================= -->
    <div class="panel">
      <h2>Reading on this device</h2>
      <p class="muted">The website remembers your last page in each book and your text size on this device only.</p>
      <button class="btn ghost small" @click="resetReading">Reset reading positions and text size</button>
    </div>

    <div class="panel help">
      <h2>Help and about</h2>
      <details>
        <summary>How do downloads work?</summary>
        <p>A download is a PDF of the book. Guests get 5 and registered members get 10. Reading in the app or on the website does not use them.</p>
      </details>
      <details>
        <summary>Where do the books come from?</summary>
        <p>Every book is public domain and comes from Project Gutenberg, so it is legal to read and keep.</p>
      </details>
      <details>
        <summary>What is the assistant?</summary>
        <p>An AI that searches the real catalog for you. It only proposes saving a book; nothing is saved until you press Confirm.</p>
      </details>
      <details>
        <summary>Do bookmarks sync?</summary>
        <p>Yes. A bookmark you add on the website shows up in the Android app and the other way around, as long as you are logged in.</p>
      </details>
      <p class="muted small-note">E-Library AI · a student project for IPT102</p>
    </div>
  </section>
</template>
