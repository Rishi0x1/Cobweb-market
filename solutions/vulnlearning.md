# Vulnerability learning notes

> **Spoilers.** This file explains every bug in Cobweb Market: where it is in the
> code, why it's a bug and how to fix it. Try each challenge yourself first,
> using its hints, and come back here once you've found the flag or got stuck.

Each challenge in the app has two versions of the same code, side by side,
switched with `isVulnerable('<challenge-id>')`:

```js
if (isVulnerable('some-challenge')) {
  // VULNERABLE: ...
} else {
  // SECURE: ...
}
```

Every entry below quotes both versions and explains the difference.

## How each entry is laid out

1. **The bug in one sentence.**
2. **Where it is**: the file and function, so you can open the real code.
3. **The vulnerable code** and exactly which part causes the bug.
4. **Why it happens**: the root cause, and why developers write code like this in real projects.
5. **How it's exploited**: hidden in a collapsed section, so you don't see it by accident.
6. **Impact**: what an attacker gets, with real-world examples.
7. **The fix**: the secure code, and why it blocks the attack completely.
8. **Fixing it in production**: what a real team does beyond the one-line fix,
   such as extra layers of defence, how to find the same bug elsewhere, and how to test for it.

## Challenges

| Milestone | Challenge | Id | Difficulty | Status |
| --- | --- | --- | --- | --- |
| 5 | Hidden in plain sight (warm-up) | `warmup-comment` | 1 | [Built](#hidden-in-plain-sight-warmup-comment) |
| 7 | IDOR on orders | `idor-orders` | 1 | Not built yet |
| 8 | SQL injection in search | `sqli-search` | 2 | Not built yet |
| 9 | Stored XSS in reviews | `xss-stored` | 2 | Not built yet |
| 10 | DOM XSS in search highlighting | `xss-dom` | 3 | Not built yet |
| 11 | Avatar upload bypass | `upload-avatar` | 3 | Not built yet |
| 12 | JWT none algorithm | `jwt-none` | 2 | Not built yet |
| 12 | JWT weak secret | `jwt-weak-secret` | 3 | Not built yet |
| 13 | SSRF in avatar import | `ssrf-avatar` | 3 | Not built yet |
| 14 | Coupon race condition | `race-coupon` | 3 | Not built yet |
| 15 | Prototype pollution in settings | `proto-settings` | 4 | Not built yet |

Entries are added here in the milestone that builds each challenge.

---

## Hidden in plain sight (`warmup-comment`)

**Category:** Information disclosure · **Difficulty:** 1 ·
**OWASP Top 10:** A05 Security Misconfiguration · **CWE-615:** Inclusion of Sensitive Information in Source Code Comments

### 1. The bug in one sentence

The home page sends a developer's note, with a secret in it, to every visitor
inside an HTML comment. The page doesn't show it, but the browser still receives it.

### 2. Where it is

- `src/routes/products.js`, the `router.get('/', ...)` handler
- `src/views/products/index.ejs`, the top of the page

### 3. The vulnerable code

```js
// src/routes/products.js
if (isVulnerable('warmup-comment')) {
  // VULNERABLE
  developerNote = `TODO before launch: remove the test flag ${getFlag('warmup-comment')}`;
}
```

```ejs
<!-- src/views/products/index.ejs -->
<% if (developerNote) { %>
<!-- <%= developerNote %> -->
<% } %>
```

The problem is the second snippet: `<!-- ... -->` is an **HTML** comment. EJS
treats it as ordinary text and sends it to the browser along with the rest of
the page. "Hidden" only means "not drawn on the screen". The text is still in
the response, so View Source, DevTools or Burp all show it.

Compare it with the line just above it in the same file:

```ejs
<%# This EJS comment is removed on the server and never reaches the browser. %>
```

`<%# %>` is a **template** comment. EJS removes it while building the page, so
it never leaves the server. The two kinds look alike but behave completely differently.

### 4. Why it happens

- Developers think of the browser's display as the page. They forget that
  everything in the response is public: comments, hidden inputs
  (`<input type="hidden">`), `display:none` elements, JavaScript files and source maps.
- Notes, test credentials, internal URLs and "TODO: remove" lines get added
  while building a feature, and nobody checks the final HTML before release.
- HTML comments and template comments look similar, so people use the wrong one.

### 5. How it's exploited

<details>
<summary>Spoiler: the exploit</summary>

1. Open http://127.0.0.1:3000/.
2. Press **Ctrl+U** (View Page Source), or find the `GET /` response in
   Burp's HTTP history.
3. Near the top of the page body there's a comment:
   `<!-- TODO before launch: remove the test flag COBWEB{...} -->`.
4. Copy the flag and submit it on `/scoreboard`.

From a terminal, the same thing in one line:

```powershell
(Invoke-WebRequest http://127.0.0.1:3000/).Content | Select-String "<!--"
```

</details>

### 6. Impact

On its own, a comment is only as bad as what's in it. Real examples of what
turns up in HTML comments and front-end files:

- Test or default account passwords, which give direct access to an account.
- API keys and tokens, which give direct access to a paid or internal service.
- Internal hostnames, admin paths and staging URLs, which point an attacker at
  less-protected systems.
- Software versions, which help an attacker find a known CVE.

Bug bounty programs usually rate a comment with no secret in it as informative,
and one with a working credential or key as medium to critical, depending on what it unlocks.

### 7. The fix

```js
// src/routes/products.js
} else {
  // SECURE: internal notes never go into the HTML at all.
  developerNote = null;
}
```

The secure version sends nothing. The real fix is to keep secrets out of
anything the browser receives, because no way of hiding them in the response
can work: the visitor's browser has the whole response. If a note really must
live in a template, use a template comment (`<%# %>` in EJS, `{{!-- --}}` in
Handlebars, `{# #}` in Jinja), which the server removes before sending the page.

**Why it blocks the attack:** in secure mode, the flag is simply not in the
response. There's nothing to find, however hard you look.

### 8. Fixing it in production

- **Treat every response as public.** Secrets belong in environment variables
  or a secrets manager on the server, never in templates or front-end code.
- **Strip comments at build time.** HTML minifiers (for example
  `html-minifier-terser` with `removeComments: true`) and JavaScript bundlers
  remove comments from what's shipped. Turn off source maps in production, or
  keep them off the public server.
- **Scan for secrets automatically.** Tools such as gitleaks and trufflehog run
  in CI and on every push, and fail the build when something that looks like a
  key or password is committed. GitHub's secret scanning does the same on the repository.
- **Check the real output.** Add a test that fetches key pages and fails if the
  HTML contains `<!--`, `TODO`, `password` or your flag or key formats.
- **Find the same bug elsewhere.** Search templates for HTML comments
  (`git grep -n "<!--" -- "*.ejs"`), and check hidden form fields, `data-`
  attributes and JavaScript files for anything internal.
- **If a secret has already leaked, rotate it.** Deleting the comment doesn't
  help once the page has been served, cached or archived. The key or password
  must be replaced.
