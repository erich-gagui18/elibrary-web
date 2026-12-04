<script setup>
import { computed } from 'vue'
import { RouterLink, RouterView, useRouter } from 'vue-router'
import { onMounted, onBeforeUnmount, watch, ref } from 'vue'
import { store, logout, needsConfirmation, checkEmailConfirmed, resendConfirmation } from './store'
import { busy } from './busy'

const router = useRouter()

const counter = computed(() => {
  const s = store.status
  if (!s) return ''
  return `${store.user ? 'Member' : 'Guest'}: ${s.remaining} of ${s.limit} downloads left`
})

const needsEmail = computed(() => needsConfirmation())
const checking = ref(false)

async function checkNow() {
  checking.value = true
  await checkEmailConfirmed(false)
  checking.value = false
}
// Coming back from the email tab confirms automatically.
const onFocus = () => needsEmail.value && checkEmailConfirmed(true)
watch(needsEmail, (v) => v && checkEmailConfirmed(true), { immediate: true })
onMounted(() => window.addEventListener('focus', onFocus))
onBeforeUnmount(() => window.removeEventListener('focus', onFocus))

// Thin loading bar at the top while the API is working (appears only after 150 ms, so quick requests do not flash it).
const barOn = ref(false)
let barTimer
watch(
  () => busy.n,
  (n) => {
    clearTimeout(barTimer)
    if (n > 0) barTimer = setTimeout(() => (barOn.value = true), 150)
    else barOn.value = false
  }
)

async function signOut() {
  await logout()
  router.push('/')
}
</script>

<template>
  <div class="topbar" :class="{ on: barOn }" aria-hidden="true"></div>

  <header class="top">
    <RouterLink to="/" class="brand">
      <img src="/logo-mark.png" class="brand-mark" alt="" width="28" height="28" />
      <span>E-Library</span>
    </RouterLink>
    <nav aria-label="Main">
      <RouterLink to="/">Catalog</RouterLink>
      <RouterLink to="/library">My Library</RouterLink>
      <RouterLink to="/assistant">Assistant</RouterLink>
      <RouterLink to="/account">Account</RouterLink>
      <RouterLink v-if="store.user?.role === 'admin'" to="/admin">Admin</RouterLink>
    </nav>
    <div class="account">
      <span v-if="counter" class="counter">{{ counter }}</span>
      <template v-if="store.user">
        <span class="who">{{ store.user.name || store.user.email }}</span>
        <button class="btn ghost" @click="signOut">Log out</button>
      </template>
      <template v-else>
        <RouterLink to="/login" class="btn ghost">Log in</RouterLink>
        <RouterLink to="/register" class="btn solid">Sign up</RouterLink>
      </template>
    </div>
  </header>

  <div v-if="needsEmail" class="confirm-bar" role="status">
    <span>
      <b>Confirm your email.</b>
      We sent a link to {{ store.user.email }}. Until you open it you can browse and read, but not save books or download.
    </span>
    <span class="confirm-actions">
      <button class="btn solid" :disabled="checking" @click="checkNow">{{ checking ? 'Checking…' : "I've confirmed" }}</button>
      <button class="btn ghost" @click="resendConfirmation">Resend email</button>
    </span>
  </div>

  <main>
    <RouterView />
  </main>

  <footer class="foot">
    <img src="/logo-mark.png" class="foot-mark" alt="" width="22" height="22" />
    Books come from Project Gutenberg. Every title is in the public domain.
  </footer>

  <div v-if="store.toast" class="toast" role="status">{{ store.toast }}</div>
</template>
