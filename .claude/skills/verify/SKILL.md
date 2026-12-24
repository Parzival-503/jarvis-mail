---
name: verify
description: Check a change to the Jarvis Mail pages before calling it done - open the home, privacy and terms pages in a real browser at desktop and phone size, check links, and look at the screenshots. Use after any change.
---

# Verify a Jarvis Mail page change

```
node tools/verify-site.cjs      # every page, desktop + phone; fails on errors and broken links
```

Look at the screenshots in `verify-output/` (light mode; check dark mode too
if you changed colours). These pages exist for Google's sign-in review, so the
privacy policy must still match what the mail helper really does: runs on the
owner's own computer, one user, never sends mail without approval.

This repository is public: no personal names, email addresses or private links.
