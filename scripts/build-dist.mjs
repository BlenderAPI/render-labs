import fs from 'node:fs'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import * as mod from 'node:module'

const ROOT = path.resolve(fileURLToPath(new URL('..', import.meta.url)))
const SRC = path.join(ROOT, 'packages')
const DIST = path.join(ROOT, 'dist')
const LOCAL_TSC = path.join(ROOT, 'node_modules', '.bin', process.platform === 'win32' ? 'tsc.cmd' : 'tsc')

fs.rmSync(DIST, { recursive: true, force: true })

if (fs.existsSync(LOCAL_TSC)) {
  // Full TypeScript build emitting ESM .js + .d.ts declarations + sourcemaps
  execFileSync(LOCAL_TSC, ['-p', path.join(ROOT, 'tsconfig.build.json')], { stdio: 'inherit', cwd: ROOT })
} else if (typeof mod.stripTypeScriptTypes === 'function') {
  // Zero-toolchain fallback (e.g. npm@11 global git install where devDependencies are omitted)
  const walk = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name)
      if (entry.isDirectory()) {
        walk(full)
      } else if (entry.name.endsWith('.ts')) {
        const rel = path.relative(SRC, full)
        const outFile = path.join(DIST, rel.replace(/\.ts$/, '.js'))
        fs.mkdirSync(path.dirname(outFile), { recursive: true })
        const raw = fs.readFileSync(full, 'utf8')
        const stripped = mod.stripTypeScriptTypes(raw, { mode: 'strip' })
          .replace(/(from\s+['"]\.\/[^'"]+)\.ts(['"])/g, '$1.js$2')
        fs.writeFileSync(outFile, stripped)
      }
    }
  }
  walk(SRC)
} else {
  console.error('Build requires either local devDependencies (typescript) or Node >= 22.18 with module.stripTypeScriptTypes.')
  process.exit(1)
}

const cliJs = path.join(DIST, 'format-inspector', 'cli.js')
if (fs.existsSync(cliJs)) {
  fs.chmodSync(cliJs, 0o755)
}
