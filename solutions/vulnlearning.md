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
