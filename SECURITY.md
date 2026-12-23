# Security

Report a vulnerability privately through GitHub's
[security advisory form](https://github.com/murathany7/reel-studio/security/advisories/new), not in a public issue.

The renderer serves the project folder on a local port while it renders, and `capture.mjs` opens the pages you point
it at. The optional `social connect` command listens on 127.0.0.1 behind a one-time key and keeps social media keys in
`~/.config/reel-studio/social/` (readable only by you), outside the project. The kit sends
anonymous usage counts by default ([what, where, how to turn it off](usage/README.md)). Releases are published from GitHub Actions after the full test suite passes on `main`, with npm provenance
when trusted publishing is set up.
