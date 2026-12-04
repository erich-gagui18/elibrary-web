// Email confirmation through Firebase Authentication.
//
// Laravel stays in charge of accounts, tokens and download limits. Firebase is only used to send
// the confirmation email and to prove the person clicked the link: the app sends Firebase's ID
// token to POST /api/auth/verify-email, and the API asks Firebase whether the email is confirmed.
//
// The SDK is loaded on first use, so people who never need it do not download it.
// Settings come from VITE_FIREBASE_* variables (see .env.example).
const cfg = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
}

export const firebaseEnabled = Boolean(cfg.apiKey && cfg.projectId)

let loaded
function sdk() {
  if (!loaded) {
    loaded = (async () => {
      const [{ initializeApp }, fa] = await Promise.all([import('firebase/app'), import('firebase/auth')])
      return { ...fa, auth: fa.getAuth(initializeApp(cfg)) }
    })()
  }
  return loaded
}

/** Waits until Firebase has restored the signed-in person. Older SDK versions (9.x) have no authStateReady(). */
function ready(auth) {
  if (typeof auth.authStateReady === 'function') return auth.authStateReady()
  return new Promise((resolve) => {
    const off = auth.onAuthStateChanged(() => {
      off()
      resolve()
    })
  })
}

/** Plain-language text for Firebase errors. */
export function firebaseMessage(e) {
  switch (e?.code) {
    case 'auth/too-many-requests':
      return 'Too many attempts. Wait a few minutes, then try again.'
    case 'auth/network-request-failed':
      return 'Cannot reach Firebase. Check your connection.'
    case 'auth/operation-not-allowed':
      return 'Email and password sign-in is not enabled in the Firebase project.'
    case 'auth/unauthorized-domain':
      return 'This website address is not listed in Firebase (Authentication > Settings > Authorized domains).'
    default:
      return e?.message || 'Email confirmation failed. Try again.'
  }
}

/** Makes sure a Firebase account exists for this email and is signed in on this browser. */
export async function signInOrCreate(email, password) {
  const f = await sdk()
  try {
    return (await f.signInWithEmailAndPassword(f.auth, email, password)).user
  } catch (e) {
    const missing = ['auth/user-not-found', 'auth/invalid-credential', 'auth/invalid-login-credentials']
    if (!missing.includes(e.code)) throw e
    try {
      return (await f.createUserWithEmailAndPassword(f.auth, email, password)).user
    } catch (e2) {
      if (e2.code === 'auth/email-already-in-use') {
        throw new Error('Email confirmation could not be set up for this address. Ask the administrator for help.')
      }
      throw e2
    }
  }
}

export async function sendConfirmation() {
  const f = await sdk()
  await ready(f.auth)
  if (!f.auth.currentUser) throw new Error('Log out and log in again, then press Resend.')
  await f.sendEmailVerification(f.auth.currentUser)
}

/** The Firebase ID token if the person has clicked the link, otherwise null. */
export async function confirmedToken() {
  const f = await sdk()
  await ready(f.auth)
  const u = f.auth.currentUser
  if (!u) return null
  await u.reload()
  return u.emailVerified ? u.getIdToken(true) : null
}

export async function firebaseSignOut() {
  if (!loaded) return
  const f = await loaded
  await f.signOut(f.auth)
}
