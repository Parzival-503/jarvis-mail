# CLAUDE.md

## Checking your work, principles and automatic review

- **Check your work:** run the `verify` skill (`.claude/skills/verify/`) before
  handing over: `node tools/verify-site.cjs` opens all three pages at desktop and phone size. Look at the screenshots of anything you touched.
- **Principles:** `docs/PRODUCT.md` (what the app is for), `docs/DESIGN.md` (how
  it should look and behave) and `docs/SECURITY.md` (threat model). Read the
  relevant one before product, UI or safety work; update it when the owner decides
  something new.
- **Automatic review:** `.github/workflows/claude-review.yml` reviews every PR;
  `claude.yml` answers `@claude` in PR comments. Both need the
  `CLAUDE_CODE_OAUTH_TOKEN` repo secret and skip or fail without it.

