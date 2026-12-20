# Security

## This app is vulnerable on purpose

Cobweb Market is a training lab. It contains deliberate vulnerabilities:
SQL injection, cross-site scripting, broken access control, weak login
tokens, server-side request forgery and more. **Please don't report those**:
they're the point. Each one is listed on the app's Challenges page, and
explained (with spoilers) in [`solutions/`](solutions/).

**Never deploy it** to a public server, a shared network or anywhere other
people can reach it. Run it on your own computer, where it listens on
`127.0.0.1` only, or in a private GitHub Codespace with its forwarded port
left **private**.

## What is worth reporting

Some parts are meant to be safe even while every challenge is vulnerable.
A bug in any of these is a real bug:

- **The lab guards.** The SSRF guard (`src/lab-guard.js`) must never let the
  app connect outside the lab: no public internet addresses, and never
  `169.254.0.0/16` (cloud metadata). The prototype guard
  (`src/lab-guard-prototype.js`) must never let anything but `true`/`false`
  land on `Object.prototype`.
- **Code execution on the server.** No challenge is meant to allow it, in
  either mode. If you find a way, please report it.
- **Escaping the lab** in any other way: the admin bot reaching other
  websites, uploads landing outside `uploads/avatars`, or the app listening on
  more than loopback by default.
- **Secure mode that isn't secure.** If an exploit still works after its
  challenge is switched to secure mode, that's a bug in the lesson.
- **Real secrets or flags** committed to the repository.

## How to report

Open a private report with GitHub's **Report a vulnerability** button on the
repository's **Security** tab. Please include the steps to reproduce it and
which mode the challenge was in. For anything that isn't sensitive, a normal
issue is fine.
