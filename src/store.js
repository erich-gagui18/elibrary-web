import { reactive } from 'vue'
import { api, session, saveSession } from './api'
import { firebaseEnabled, signInOrCreate, sendConfirmation, confirmedToken, firebaseSignOut, firebaseMessage } from './firebase'
import { shortTitle } from './format'

export const store = reactive({ user: null, status: null, library: [], toast: '', chat: [], chatUsage: null, exporting: null })

let toastTimer
export function notify(message) {
  store.toast = message
  clearTimeout(toastTimer)
  toastTimer = setTimeout(() => (store.toast = ''), 4500)
}

// ---------- Guest + download counter ----------

async function startGuest() {
  const d = await api('/guest/start', { method: 'POST' }) // { token, limit }
  saveSession(null, d.token)
}

export async function refreshStatus() {
  try {
    store.status = await api('/downloads/status') // { limit, used, remaining }
  } catch (e) {
    // Stale guest token (401): start a fresh guest session once and retry.
    if (!session.token && e.status === 401) {
      await startGuest()
      store.status = await api('/downloads/status')
    } else {
      throw e
    }
  }
}

// ---------- My Library ----------

export const isSaved = (bookId) => store.library.some((i) => i.book_id === bookId)

export async function loadLibrary() {
  if (!store.user) {
    store.library = []
    return
  }
  try {
    store.library = await api('/library') // [{ id, book_id, is_favorite, book: {...} }]
  } catch (e) {
    notify(e.message)
  }
}

export async function saveBook(book) {
  try {
    const item = await api('/library', { method: 'POST', body: { book_id: book.id } })
    if (!isSaved(item.book_id)) store.library.unshift(item)
    notify(`Saved “${book.title}”`)
  } catch (e) {
    notify(e.message)
  }
}

export async function toggleFavorite(bookId) {
  try {
    const item = await api(`/library/${bookId}/favorite`, { method: 'PATCH' })
    const i = store.library.findIndex((x) => x.book_id === bookId)
    if (i >= 0) store.library[i] = item
  } catch (e) {
    notify(e.message)
  }
}

export async function removeBook(bookId) {
  try {
    await api(`/library/${bookId}`, { method: 'DELETE' })
    store.library = store.library.filter((i) => i.book_id !== bookId)
    notify('Removed from My Library')
  } catch (e) {
    notify(e.message)
  }
}

// ---------- Session ----------

export async function init() {
  try {
    if (session.token) {
      try {
        store.user = (await api('/me')).user
      } catch (e) {
        if (e.status === 401) saveSession(null, session.guest)
        else throw e
      }
    }
    if (!session.token && !session.guest) await startGuest()
    await Promise.all([refreshStatus(), loadLibrary()])
  } catch (e) {
    notify(e.message)
  }
}

async function applyAuth(d) {
  saveSession(d.token, session.guest) // { message, user, token }
  store.user = d.user
  await Promise.all([refreshStatus(), loadLibrary()])
}

export async function login({ email, password }) {
  await applyAuth(await api('/login', { method: 'POST', body: { email, password } }))
}

export async function register({ name, email, password, password_confirmation }) {
  await applyAuth(
    await api('/register', { method: 'POST', body: { name, email, password, password_confirmation } })
  )
}

// ---------- Email confirmation (Firebase sends the email; the API records the result) ----------

export const needsConfirmation = () =>
  !!store.user && !!store.user.verification_required && !store.user.email_verified

/** Called right after register / login. Never blocks the login if Firebase is unreachable. */
export async function startEmailConfirmation(email, password, sendNow) {
  if (!firebaseEnabled || !needsConfirmation()) {
    // Browser console (F12) tells which condition stopped it.
    console.info('[email-confirm] skipped', {
      firebaseEnabled, // false = the site was built without the VITE_FIREBASE_* values
      verification_required: store.user?.verification_required, // false/undefined = the API has the switch off or is not redeployed
      email_verified: store.user?.email_verified,
    })
    return
  }
  try {
    await signInOrCreate(email, password)
    if (sendNow) {
      await sendConfirmation()
      notify(`We sent a confirmation link to ${email}. Open it, then come back here.`)
    }
  } catch (e) {
    notify(`Logged in, but the confirmation email could not be sent. ${firebaseMessage(e)}`)
  }
}

/** True when the email is now confirmed. `quiet` hides "not confirmed yet" messages. */
export async function checkEmailConfirmed(quiet = false) {
  if (!firebaseEnabled || !needsConfirmation()) return false
  try {
    const token = await confirmedToken()
    if (!token) {
      if (!quiet) notify('Not confirmed yet. Open the link in your email, then press this again.')
      return false
    }
    const d = await api('/auth/verify-email', { method: 'POST', body: { id_token: token } })
    store.user = d.user
    notify('Email confirmed. Thank you!')
    return true
  } catch (e) {
    if (!quiet) notify(e.message || firebaseMessage(e))
    return false
  }
}

export async function resendConfirmation() {
  try {
    await sendConfirmation()
    notify('Confirmation email sent again. Check your inbox and spam folder.')
  } catch (e) {
    notify(firebaseMessage(e))
  }
}

export async function logout() {
  try {
    await api('/logout', { method: 'POST' })
  } catch {
    /* token already invalid: still clear it locally */
  }
  firebaseSignOut().catch(() => {})
  saveSession(null, session.guest)
  store.user = null
  store.library = []
  store.chat = []
  store.chatUsage = null
  await refreshStatus().catch(() => {})
}

// ---------- Downloads (limits are enforced by the API, never here) ----------

export async function download(book) {
  if (store.exporting) {
    notify('Another PDF is still being prepared. One moment.')
    return
  }
  store.exporting = book.id
  const name = shortTitle(book.title)
  try {
    // 1. The API checks the limit, makes sure the text is available, and counts the download.
    const d = await api(`/books/${book.id}/download`) // { format: 'pdf', limit, used, remaining }
    store.status = { limit: d.limit, used: d.used, remaining: d.remaining }

    // 2. The PDF is built here from the same text the reader shows.
    notify(`Preparing “${name}” as a PDF…`)
    const text = await api(`/books/${book.id}/text`) // { title, author, text }
    const { savePdf } = await import('./pdf')
    await savePdf(text)
    notify(`Saved “${name}” as a PDF.`)
  } catch (e) {
    if (e.status === 429) {
      store.status = { limit: e.data.limit, used: e.data.used, remaining: 0 }
    }
    notify(e.message) // the API's own message, e.g. "Guest download limit reached (5). Register to get more."
  } finally {
    store.exporting = null
  }
}

// ---------- AI assistant (server runs the LLM and its tools against the real library) ----------

export async function askAssistant(text) {
  const history = store.chat.filter((m) => !m.pending && !m.error)
  store.chat.push({ role: 'user', content: text })
  const pending = { role: 'assistant', content: '', pending: true }
  store.chat.push(pending)
  try {
    const messages = [...history, { role: 'user', content: text }]
      .slice(-12)
      .map((m) => ({ role: m.role, content: m.content }))
    const d = await api('/agent/chat', { method: 'POST', body: { messages } }) // { reply, actions, tools, out_of_scope, usage }
    Object.assign(pending, { pending: false, content: d.reply, actions: d.actions ?? [], tools: (d.tools ?? []).map((t) => t.name) })
    if (d.usage) store.chatUsage = d.usage
  } catch (e) {
    // 429 = the daily question limit (enforced by the API); show its message and the counter at zero.
    if (e.status === 429 && e.data?.code === 'daily_limit') {
      store.chatUsage = { ...store.chatUsage, limit: e.data.limit, used: e.data.used, remaining: 0, resets_at: e.data.resets_at, tier: e.data.tier }
    }
    Object.assign(pending, { pending: false, error: true, content: e.message })
  }
}

/** How many assistant questions are left today (the API counts them; this only shows the number). */
export async function loadChatUsage() {
  try {
    store.chatUsage = await api('/agent/usage') // { tier, limit, used, remaining, resets_at }
  } catch {
    /* the counter is optional: the chat still works without it */
  }
}
