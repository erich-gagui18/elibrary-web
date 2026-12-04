<script setup>
import { ref, reactive, computed, onMounted } from 'vue'
import { RouterLink } from 'vue-router'
import { api } from '../api'
import { store, notify } from '../store'

const isAdmin = computed(() => store.user?.role === 'admin')

// ---------- Analytics ----------
const stats = ref(null)
const loading = ref(false)

async function loadStats() {
  loading.value = true
  try {
    stats.value = await api('/admin/stats')
  } catch (e) {
    notify(e.message)
  } finally {
    loading.value = false
  }
}

const t = computed(() => stats.value?.totals || {})
const cards = computed(() => [
  ['Members', t.value.users, `${t.value.new_users_7d ?? 0} new this week`],
  ['Guest sessions', t.value.guests, 'browsing without an account'],
  ['Books', t.value.books, `${t.value.categories ?? 0} categories`],
  ['Downloads', t.value.downloads, `${t.value.downloads_today ?? 0} today`],
  ['Saved books', t.value.saved_books, `${t.value.favorites ?? 0} favorites`],
])

const days = computed(() => stats.value?.downloads_per_day || [])
const maxDay = computed(() => Math.max(1, ...days.value.map((d) => d.downloads)))
const maxTop = computed(() => Math.max(1, ...(stats.value?.top_books || []).map((b) => b.downloads)))
const maxCat = computed(() => Math.max(1, ...(stats.value?.downloads_by_category || []).map((c) => c.downloads)))
const memberShare = computed(() => {
  const total = (t.value.downloads_member || 0) + (t.value.downloads_guest || 0)
  return total ? Math.round(((t.value.downloads_member || 0) / total) * 100) : 0
})
const dayLabel = (iso) => new Date(iso + 'T00:00:00').toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
const when = (iso) => new Date(iso).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })

// ---------- Users ----------
const users = ref({ data: [], current_page: 1, last_page: 1, total: 0 })
const userQuery = ref('')

async function loadUsers(page = 1) {
  try {
    users.value = await api('/admin/users', { params: { q: userQuery.value, page } })
  } catch (e) {
    notify(e.message)
  }
}

async function changeRole(u, role) {
  try {
    await api(`/admin/users/${u.id}/role`, { method: 'PATCH', body: { role } })
    u.role = role
    notify(`${u.name} is now ${role === 'admin' ? 'an admin' : 'a member'}`)
    loadStats()
  } catch (e) {
    notify(e.message)
    loadUsers(users.value.current_page)
  }
}

async function removeUser(u) {
  if (!confirm(`Delete ${u.name} (${u.email})? Their saved books will be removed too.`)) return
  try {
    await api(`/admin/users/${u.id}`, { method: 'DELETE' })
    notify('User deleted')
    await Promise.all([loadUsers(users.value.current_page), loadStats()])
  } catch (e) {
    notify(e.message)
  }
}

// ---------- Books ----------
const books = ref({ data: [], current_page: 1, last_page: 1, total: 0 })
const bookQuery = ref('')
const blank = () => ({ id: null, title: '', author: '', category: '', description: '', cover_url: '', file_url: '', language: 'en', gutenberg_id: '' })
const form = reactive(blank())
const editing = ref(false)
const saving = ref(false)

async function loadBooks(page = 1) {
  try {
    books.value = await api('/books', { params: { q: bookQuery.value, page, per_page: 10 } })
  } catch (e) {
    notify(e.message)
  }
}

function startAdd() {
  Object.assign(form, blank())
  editing.value = true
}
function startEdit(b) {
  Object.assign(form, blank(), b, { gutenberg_id: b.gutenberg_id ?? '', description: b.description ?? '', cover_url: b.cover_url ?? '' })
  editing.value = true
}

async function saveBook() {
  saving.value = true
  const body = {
    title: form.title, author: form.author, category: form.category, description: form.description || null,
    cover_url: form.cover_url || null, file_url: form.file_url, language: form.language || 'en',
    gutenberg_id: form.gutenberg_id === '' ? null : Number(form.gutenberg_id),
  }
  try {
    if (form.id) await api(`/admin/books/${form.id}`, { method: 'PUT', body })
    else await api('/admin/books', { method: 'POST', body })
    notify(form.id ? 'Book updated' : 'Book added')
    editing.value = false
    await Promise.all([loadBooks(books.value.current_page), loadStats()])
  } catch (e) {
    notify(e.message)
  } finally {
    saving.value = false
  }
}

async function removeBook(b) {
  if (!confirm(`Delete “${b.title}” from the catalog? It will also leave every member's library.`)) return
  try {
    await api(`/admin/books/${b.id}`, { method: 'DELETE' })
    notify('Book deleted')
    await Promise.all([loadBooks(books.value.current_page), loadStats()])
  } catch (e) {
    notify(e.message)
  }
}

onMounted(() => {
  if (isAdmin.value) {
    loadStats()
    loadUsers()
    loadBooks()
  }
})
</script>

<template>
  <section v-if="!isAdmin" class="hero">
    <h1>Admin</h1>
    <p class="lede">This page is for administrators only.</p>
    <RouterLink v-if="!store.user" to="/login?redirect=/admin" class="btn solid">Log in</RouterLink>
  </section>

  <template v-else>
    <section class="hero">
      <h1>Admin dashboard</h1>
      <p class="lede">Usage, members and the catalog, live from the same API the app uses.</p>
      <button class="btn ghost" :disabled="loading" @click="loadStats">{{ loading ? 'Refreshing…' : 'Refresh' }}</button>
    </section>

    <section class="admin">
      <!-- Totals -->
      <div class="stat-grid">
        <div v-for="c in cards" :key="c[0]" class="stat">
          <span class="stat-label">{{ c[0] }}</span>
          <strong class="stat-num">{{ c[1] ?? '–' }}</strong>
          <span class="stat-sub">{{ c[2] }}</span>
        </div>
      </div>

      <!-- Downloads per day -->
      <div class="panel">
        <h2>Downloads, last 14 days</h2>
        <div class="bars" role="img" :aria-label="`Downloads per day, highest ${maxDay}`">
          <div v-for="d in days" :key="d.date" class="bar-col" :title="`${dayLabel(d.date)}: ${d.downloads}`">
            <span class="bar-val">{{ d.downloads || '' }}</span>
            <span class="bar" :style="{ height: (d.downloads / maxDay) * 100 + '%' }"></span>
            <span class="bar-day">{{ Number(d.date.slice(8)) }}</span>
          </div>
        </div>
      </div>

      <div class="two">
        <!-- Top books -->
        <div class="panel">
          <h2>Most downloaded books</h2>
          <p v-if="!stats?.top_books?.length" class="muted">No downloads yet.</p>
          <ol class="rank">
            <li v-for="b in stats?.top_books || []" :key="b.book_id">
              <div class="rank-head"><span>{{ b.title }}</span><b>{{ b.downloads }}</b></div>
              <div class="meter"><span :style="{ width: (b.downloads / maxTop) * 100 + '%' }"></span></div>
            </li>
          </ol>
        </div>

        <!-- Categories + member vs guest -->
        <div class="panel">
          <h2>Downloads by category</h2>
          <p v-if="!stats?.downloads_by_category?.length" class="muted">No downloads yet.</p>
          <ol class="rank">
            <li v-for="c in stats?.downloads_by_category || []" :key="c.category">
              <div class="rank-head"><span>{{ c.category }}</span><b>{{ c.downloads }}</b></div>
              <div class="meter"><span :style="{ width: (c.downloads / maxCat) * 100 + '%' }"></span></div>
            </li>
          </ol>
          <h3 class="sub">Members vs guests</h3>
          <div class="split" :aria-label="`${memberShare}% of downloads are by members`">
            <span :style="{ width: memberShare + '%' }"></span>
          </div>
          <p class="muted">{{ t.downloads_member || 0 }} by members · {{ t.downloads_guest || 0 }} by guests</p>
        </div>
      </div>

      <!-- Recent -->
      <div class="panel">
        <h2>Recent downloads</h2>
        <p v-if="!stats?.recent_downloads?.length" class="muted">Nothing downloaded yet.</p>
        <ul class="plain">
          <li v-for="(r, i) in stats?.recent_downloads || []" :key="i">
            <span>{{ r.book }}</span>
            <span class="muted">{{ r.who }}{{ r.guest ? '' : ' (member)' }} · {{ when(r.at) }}</span>
          </li>
        </ul>
      </div>

      <!-- Users -->
      <div class="panel">
        <h2>Members <span class="muted">({{ users.total }})</span></h2>
        <form class="inline-search" @submit.prevent="loadUsers(1)">
          <label class="sr" for="uq">Search members</label>
          <input id="uq" v-model="userQuery" type="search" placeholder="Search name or email" />
          <button class="btn ghost">Search</button>
        </form>
        <div class="table-wrap">
          <table>
            <thead><tr><th>Name</th><th>Email</th><th>Downloads</th><th>Saved</th><th>Joined</th><th>Role</th><th></th></tr></thead>
            <tbody>
              <tr v-for="u in users.data" :key="u.id">
                <td>{{ u.name }}</td>
                <td>{{ u.email }}</td>
                <td>{{ u.downloads }}</td>
                <td>{{ u.saved }}</td>
                <td>{{ u.joined }}</td>
                <td>
                  <select :value="u.role" :disabled="u.id === store.user.id" :aria-label="`Role of ${u.name}`" @change="changeRole(u, $event.target.value)">
                    <option value="member">member</option>
                    <option value="admin">admin</option>
                  </select>
                </td>
                <td><button class="link-btn" :disabled="u.id === store.user.id" @click="removeUser(u)">Delete</button></td>
              </tr>
            </tbody>
          </table>
        </div>
        <div v-if="users.last_page > 1" class="pager">
          <button class="btn ghost" :disabled="users.current_page <= 1" @click="loadUsers(users.current_page - 1)">Previous</button>
          <span>Page {{ users.current_page }} of {{ users.last_page }}</span>
          <button class="btn ghost" :disabled="users.current_page >= users.last_page" @click="loadUsers(users.current_page + 1)">Next</button>
        </div>
      </div>

      <!-- Books -->
      <div class="panel">
        <h2>Catalog <span class="muted">({{ books.total }} books)</span></h2>
        <div class="row-gap">
          <form class="inline-search" @submit.prevent="loadBooks(1)">
            <label class="sr" for="bq">Search books</label>
            <input id="bq" v-model="bookQuery" type="search" placeholder="Search title or author" />
            <button class="btn ghost">Search</button>
          </form>
          <button class="btn solid" @click="startAdd">Add a book</button>
        </div>

        <form v-if="editing" class="book-form" @submit.prevent="saveBook">
          <h3>{{ form.id ? 'Edit book' : 'New book' }}</h3>
          <label>Title <input v-model="form.title" required maxlength="255" /></label>
          <label>Author <input v-model="form.author" required maxlength="255" /></label>
          <label>Category <input v-model="form.category" required maxlength="120" /></label>
          <label>Download link (EPUB) <input v-model="form.file_url" required type="url" placeholder="https://…" /></label>
          <label>Cover image link <input v-model="form.cover_url" type="url" placeholder="https://… (optional)" /></label>
          <label>Gutenberg id <input v-model="form.gutenberg_id" type="number" min="1" placeholder="needed for the in-app reader" /></label>
          <label>Language <input v-model="form.language" maxlength="10" /></label>
          <label>Description <textarea v-model="form.description" rows="3" maxlength="5000"></textarea></label>
          <div class="row-gap">
            <button class="btn solid" :disabled="saving">{{ saving ? 'Saving…' : 'Save book' }}</button>
            <button type="button" class="btn ghost" @click="editing = false">Cancel</button>
          </div>
        </form>

        <div class="table-wrap">
          <table>
            <thead><tr><th>Title</th><th>Author</th><th>Category</th><th></th></tr></thead>
            <tbody>
              <tr v-for="b in books.data" :key="b.id">
                <td>{{ b.title }}</td>
                <td>{{ b.author }}</td>
                <td>{{ b.category }}</td>
                <td class="actions">
                  <button class="link-btn" @click="startEdit(b)">Edit</button>
                  <button class="link-btn" @click="removeBook(b)">Delete</button>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <div v-if="books.last_page > 1" class="pager">
          <button class="btn ghost" :disabled="books.current_page <= 1" @click="loadBooks(books.current_page - 1)">Previous</button>
          <span>Page {{ books.current_page }} of {{ books.last_page }}</span>
          <button class="btn ghost" :disabled="books.current_page >= books.last_page" @click="loadBooks(books.current_page + 1)">Next</button>
        </div>
      </div>
    </section>
  </template>
</template>
