# Contributing to BlenderAPI Render Labs

## Development & Verification

```bash
# Run the full mathematical invariant, binary fuzzing, and CLI E2E suite (Node 22.18+ / 24+, zero installs)
npm test

# Run strict TypeScript typechecking across all packages, CLI, and tests
npm install
npm run verify
```

## Standards

- Keep all packages under `packages/` free of runtime dependencies and DOM/React couplings.
- Include deterministic numerical or differential tests for any math or parser change.
- Preserve the MIT SPDX header block at the top of every source file.

---

Copyright (c) 2026 [Arcmira Inc.](https://arcmira.com) ([BlenderAPI](https://blenderapi.com)).
