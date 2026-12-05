# E-Library Web (Vue 3 + Vite)

Website client for the E-Library API (`elibrary-api`, Laravel).

## Run it

1. Start the API: `php artisan serve` in `elibrary-api` (runs on http://127.0.0.1:8000).
2. In this folder:

```
npm install
npm run dev
```

Open http://localhost:5173. In development, `/api` is proxied to the Laravel server.

## Production build

Copy `.env.example` to `.env`, set `VITE_API_URL` to the deployed API (for example `https://your-api.example/api`), then:

```
npm run build
```

The static site is in `dist/`.

## What works in Phase 1

- Guest session on first visit (token kept in localStorage, sent as `X-Guest-Token`)
- Register, log in, log out (Sanctum token sent as a Bearer token)
- Book catalog with search, category filter and pagination
- Download button that calls the backend, which enforces the 5 (guest) and 10 (member) limits
- Live "downloads left" counter
- Save books to My Library, mark favorites, remove them (members only; synced through the API)
- AI assistant page (`/assistant`): asks `POST /agent/chat`; shows which tools were used; saving needs your Confirm
- Account page (signed-in user, downloads left, log in / sign up / log out)
- Log in or sign up returns you to the page you came from
- Covers retry when Gutenberg is busy, then fall back to a gray tile
- On phones the navigation becomes a bottom bar: Catalog, My Library, Account (same as the Android app)

## API contract used (from elibrary-api)

| Screen | Endpoint | Fields read |
|---|---|---|
| Start | `POST /guest/start` | `token` |
| Register / login | `POST /register`, `POST /login` | `token`, `user` (register sends `password_confirmation`) |
| Session | `GET /me` | `user` |
| Catalog | `GET /books?q=&category=&page=&per_page=` | Laravel paginator: `data`, `total`, `last_page` |
| Filters | `GET /categories` | `[{ category, total }]` |
| Download | `GET /books/{id}/download` | `download_url`, `limit`, `used`, `remaining` (429 on limit) |
| Counter | `GET /downloads/status` | `limit`, `used`, `remaining` |
| My Library | `GET/POST /library`, `PATCH /library/{bookId}/favorite`, `DELETE /library/{bookId}` | items `{ id, book_id, is_favorite, book }` |

## AI assistant

The `/assistant` page sends the conversation to `POST /api/agent/chat`. The API runs the LLM with tools that query the real library,
and returns `{ reply, actions, tools, out_of_scope, usage }`. Saving a book is only proposed by the assistant; the Confirm button makes the real `POST /library` call.

## Reading

Click a cover, a title or the Read button to open `/read/:id`. The page text comes from `GET /api/books/{id}/read`. Previous/Next buttons or the arrow keys change pages; the last page and text size are remembered in this browser.

## Admin dashboard

`/#/admin` (shown as **Admin** in the menu and on the Account page for admin accounts). It reads `GET /api/admin/stats` and shows downloads, the 14-day chart, top books, categories, assistant usage and recent activity. Other accounts see an "Administrators only" message; the API enforces the role either way.

## PDF downloads

**Download PDF** asks the API (`GET /api/books/{id}/download`) for permission, which checks the limit, makes sure the book text is available and counts the download. The PDF itself is then built in the browser (`src/pdf.js`, using jsPDF) from `GET /api/books/{id}/text`, the same text the reader shows, so the reader and the PDF are the same copy. Run `npm install` once after pulling, because `jspdf` is a new dependency. The PDF uses a built-in font, so curly quotes and dashes become plain ones and letters outside Latin-1 are simplified.

## Bookmarks, go to page, assistant text, account

- **Reader:** `Bookmark` stars the current page (members; synced with the Android app through `/api/books/{id}/bookmarks`), `Bookmarks` lists and removes them, and the box under the pager jumps to any page. `/read/:id?page=N` opens a given page (used by the Account page).
- **Assistant:** answers are shown with bold text and lists (`src/markdown.js`, `src/RichText.vue`, which never inserts HTML). The tools it used are shown as a plain sentence, not the internal names.
- **Account:** profile, email confirmation, download allowance, saved/favorites/bookmarks/downloads, recent downloads, bookmarks, shortcuts, reset reading data on this device, and help. It reads `/api/account/summary` and `/api/bookmarks`.

## Assistant scope and daily limit

- The assistant only answers about books in the catalog; anything else gets a fixed refusal from the API.
- The API limits questions per day (guest 5, member 30, admin 100). `Chat.vue` shows "X of Y questions left today" from `usage` in each answer and from `GET /api/agent/usage`, and disables the box at zero. The API's own 429 message is shown if the limit is hit. Nothing is enforced in the browser.
