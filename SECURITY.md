# Security Policy

## Reporting a Vulnerability

Please report security issues privately via GitHub Security Advisories:

https://github.com/BlenderAPI/render-labs/security/advisories/new

Do not disclose an unpatched binary-parser or memory-safety bug in a public issue.

## Scope

All packages in `BlenderAPI/render-labs` are pure TypeScript math and file-header inspection utilities with zero runtime dependencies and zero network I/O. Binary parsers in `packages/format-inspector` enforce prefix scan caps and record budgets against malformed or hostile headers.

---

Copyright (c) 2026 [Arcmira Inc.](https://arcmira.com) ([BlenderAPI](https://blenderapi.com)).
