<script setup>
import { ref, computed, watch, onMounted } from 'vue'
import { RouterLink } from 'vue-router'
import { api } from '../api'
import { store } from '../store'

const stats = ref(null)
const loading = ref(false)
const error = ref('')

const isAdmin = computed(() => store.user?.role === 'admin')
const days = computed(() => stats.value?.downloads_per_day ?? [])
const maxDay = computed(() => Math.max(1, ...days.value.map((d) => d.downloads)))
const maxCategory = computed(() => Math.max(1, ...(stats.value?.by_category ?? []).map((c) => c.downloads)))
const week = computed(() => days.value.slice(-7).reduce((sum, d) => sum + d.downloads, 0))

async function load() {
  if (!isAdmin.value) return
  loading.value = true
  error.value = ''
  try {
    stats.value = await api('/admin/stats')
  } catch (e) {
    error.value = e.status === 403 ? 'This account is not an administrator.' : e.message
  } finally {
    loading.value = false
  }
}

const when = (iso) => (iso ? new Date(iso).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' }) : '')
const dayLabel = (iso) => iso.slice(8)

onMounted(load)
watch(isAdmin, load)
</script>

<template>
  <section class="hero">
    <h1>Admin dashboard</h1>
    <p class="lede">Downloads, members and assistant activity across the website and the app.</p>
  </section>

  <section class="admin">
    <div v-if="!store.user" class="empty left">
      <h2>Log in as an administrator</h2>
      <p>This page is only for admin accounts.</p>
      <RouterLink to="/login" class="btn solid">Log in</RouterLink>
    </div>

    <div v-else-if="!isAdmin" class="empty left">
      <h2>Administrators only</h2>
      <p>This account does not have access to the dashboard.</p>
      <RouterLink to="/" class="btn ghost">Back to the catalog</RouterLink>
    </div>

    <p v-else-if="loading && !stats" class="muted" role="status">Loading the numbers…</p>

    <div v-else-if="error" class="empty left" role="alert">
      <h2>Could not load the dashboard</h2>
      <p>{{ error }}</p>
      <button class="btn solid" @click="load">Try again</button>
    </div>

    <template v-else-if="stats">
      <div class="kpis">
        <div class="kpi"><span class="n">{{ stats.totals.downloads }}</span><span class="l">Downloads</span></div>
        <div class="kpi"><span class="n">{{ week }}</span><span class="l">Last 7 days</span></div>
        <div class="kpi"><span class="n">{{ stats.totals.accounts }}</span><span class="l">Accounts</span></div>
        <div class="kpi"><span class="n">{{ stats.totals.guest_sessions }}</span><span class="l">Guest sessions</span></div>
        <div class="kpi"><span class="n">{{ stats.totals.books }}</span><span class="l">Books</span></div>
        <div class="kpi"><span class="n">{{ stats.totals.library_saves }}</span><span class="l">Library saves</span></div>
      </div>
      <p class="muted small-note">
        Members {{ stats.totals.downloads_members }} · Guests {{ stats.totals.downloads_guests }} downloads ·
        {{ stats.totals.favorites }} favorites
      </p>

      <h2 class="adm-h">Downloads, last 14 days</h2>
      <ol class="bars" aria-label="Downloads per day for the last 14 days">
        <li v-for="d in days" :key="d.date" :title="`${d.date}: ${d.downloads}`">
          <span class="v">{{ d.downloads }}</span>
          <span class="bar" :style="{ height: (d.downloads / maxDay) * 100 + '%' }"></span>
          <span class="x">{{ dayLabel(d.date) }}</span>
        </li>
      </ol>

      <div class="cols">
        <div>
          <h2 class="adm-h">Most downloaded</h2>
          <p v-if="!stats.top_books.length" class="muted">No downloads yet.</p>
          <ol v-else class="rank">
            <li v-for="b in stats.top_books" :key="b.book_id">
              <span class="t">{{ b.title }}<small>{{ b.author }}</small></span>
              <span class="c">{{ b.downloads }}</span>
            </li>
          </ol>
        </div>
        <div>
          <h2 class="adm-h">By category</h2>
          <p v-if="!stats.by_category.length" class="muted">No downloads yet.</p>
          <ul v-else class="hbars">
            <li v-for="c in stats.by_category" :key="c.category">
              <span class="t">{{ c.category }}</span>
              <span class="track"><span class="fill" :style="{ width: (c.downloads / maxCategory) * 100 + '%' }"></span></span>
              <span class="c">{{ c.downloads }}</span>
            </li>
          </ul>
        </div>
      </div>

      <h2 class="adm-h">AI assistant</h2>
      <div class="kpis">
        <div class="kpi"><span class="n">{{ stats.assistant.requests }}</span><span class="l">Requests</span></div>
        <div class="kpi"><span class="n">{{ stats.assistant.chained }}</span><span class="l">With chained tools</span></div>
        <div class="kpi"><span class="n">{{ stats.assistant.failed }}</span><span class="l">Failed</span></div>
      </div>
      <p v-if="stats.assistant.by_tool.length" class="muted small-note">
        Tools used:
        <template v-for="(t, i) in stats.assistant.by_tool" :key="t.name">{{ i ? ' · ' : '' }}{{ t.name }} ×{{ t.uses }}</template>
      </p>

      <div class="cols">
        <div>
          <h2 class="adm-h">Recent downloads</h2>
          <p v-if="!stats.recent_downloads.length" class="muted">Nothing yet.</p>
          <ul v-else class="feed">
            <li v-for="(r, i) in stats.recent_downloads" :key="i">
              <span class="t">{{ r.book }}<small>{{ r.who }} ({{ r.kind }}) · {{ when(r.at) }}</small></span>
            </li>
          </ul>
        </div>
        <div>
          <h2 class="adm-h">Newest accounts</h2>
          <ul class="feed">
            <li v-for="(m, i) in stats.recent_members" :key="i">
              <span class="t">{{ m.name }}<small>{{ m.email }} · {{ m.role }} · {{ when(m.at) }}</small></span>
            </li>
          </ul>
        </div>
      </div>

      <p class="muted small-note">Updated {{ when(stats.generated_at) }} · <button class="linkish" @click="load">Refresh</button></p>
    </template>
  </section>
</template>
