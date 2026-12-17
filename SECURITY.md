# Security Policy

## Reporting a vulnerability

Please **don't** open a public GitHub issue for a security problem.

Report it privately through this repository's
[private vulnerability reporting](../../security/advisories/new). We don't have
an email address for security reports, so please use that channel.

## Scope

This covers Little Acres (the game in `game/`) and the public site in `site/`.
Because Little Acres is a children's product, we care most about anything that
touches a child's data or a grown-up's key:

- the optional bring-your-own-key AI extras (`game/src/app/ai/`): the key
  store, the origin allowlist and anything that could send data to an address
  other than the provider a grown-up chose;
- the grown-ups' PIN gate and the grown-ups' area;
- local storage and save data (IndexedDB), the service worker and the offline
  cache;
- anything that makes the game contact a server we did not intend, or that
  breaks a promise on the [safety and privacy page](site/safety/index.html).

## What we especially want to hear about

In rough priority order:

1. A way for a child's data, or a grown-up's API key, to leave the device when
   it should not: for example sent to an address that is not the chosen
   provider, or sent while the AI extras are switched off.
2. A way past the grown-ups' PIN gate into the grown-ups' area or the AI
   settings.
3. Script injection from saved or imported data, or from anything a child can
   type.
4. A claim on the safety page that the code does not back up. We treat that as
   a serious bug.

Lower-severity issues are still welcome, just not as urgent.

## Supported versions

Only the latest published version gets fixes. If you are on an older build,
please update before reporting, or say which version you tested.

## What to expect

This is a small project, so reports are handled on a best-effort basis. You
can expect an acknowledgement within about 7 days. We aim to disclose within
90 days of a confirmed report, or sooner once a fix has shipped, whichever is
later; we'll coordinate timing with you if there's a reason to wait. There is
no bug bounty. If you'd like credit, tell us the name to credit you under and
we'll include it in the release notes.
