import { spawnSync } from 'node:child_process'
import {
  cpSync,
  mkdirSync,
  mkdtempSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { after } from 'node:test'
import { TEMPLATES } from '../helpers.mjs'

const KIT = path.resolve(import.meta.dirname, '../..')
const STRICT = path.join(KIT, 'skills/frontend-guardrails/assets/levels/strict')

const TSCONFIG = {
  compilerOptions: {
    target: 'ES2022',
    module: 'ESNext',
    moduleResolution: 'Bundler',
    jsx: 'react-jsx',
    strict: true,
    noEmit: true,
    skipLibCheck: true,
    paths: { '@/*': ['./src/*'] },
  },
  include: ['src'],
}

/**
 * A throwaway git repo with the kit's lint setup, node_modules linked from
 * the kit. `sub` puts the frontend in a subfolder of the git repo.
 */
export function makeRepo({ sub = '' } = {}) {
  const top = mkdtempSync(path.join(tmpdir(), 'guardrails-'))
  after(() => rmSync(top, { recursive: true, force: true }))
  const root = path.join(top, sub)
  mkdirSync(path.join(root, 'src'), { recursive: true })
  for (const f of ['eslint', 'eslint.config.js', 'biome.json', 'knip.config.ts', 'scripts', '.claude']) {
    cpSync(path.join(TEMPLATES, f), path.join(root, f), { recursive: true })
  }
  for (const f of ['check-stories.mjs', 'check-locales.mjs']) {
    cpSync(path.join(STRICT, 'scripts', f), path.join(root, 'scripts', f))
  }
  // A junction needs no admin rights on Windows.
  symlinkSync(path.join(KIT, 'node_modules'), path.join(root, 'node_modules'), process.platform === 'win32' ? 'junction' : 'dir')
  writeFileSync(
    path.join(root, 'package.json'),
    `${JSON.stringify({ name: 'fixture', private: true, type: 'module', guardrails: { baseBranch: 'develop' } }, null, 2)}\n`
  )
  writeFileSync(path.join(root, 'tsconfig.json'), `${JSON.stringify(TSCONFIG, null, 2)}\n`)
  writeFileSync(path.join(root, '.gitignore'), 'node_modules\n')
  writeFileSync(path.join(root, 'src/index.css'), '@import "tailwindcss";\n')
  const git = (...args) => run(top, 'git', args)
  git('init', '-q', '-b', 'develop')
  git('config', 'user.email', 'test@example.com')
  git('config', 'user.name', 'Test')
  git('config', 'commit.gpgsign', 'false')

  return {
    top,
    root,
    git,
    write(rel, text) {
      const abs = path.join(root, rel)
      mkdirSync(path.dirname(abs), { recursive: true })
      writeFileSync(abs, text)
    },
    commit(message = 'chore: fixture') {
      git('add', '-A')
      const r = git('commit', '-q', '-m', message)
      if (r.status !== 0) {
        throw new Error(r.out)
      }
    },
    /** `git mv`, creating the target folder first. */
    mv(from, to) {
      mkdirSync(path.dirname(path.join(root, to)), { recursive: true })
      const r = git('mv', from, to)
      if (r.status !== 0) {
        throw new Error(r.out)
      }
    },
    /** Runs a script of the fixture with node. */
    node(script, ...args) {
      return run(root, process.execPath, [path.join(root, script), ...args])
    },
  }
}

export function run(cwd, cmd, args, input) {
  const r = spawnSync(cmd, args, { cwd, encoding: 'utf8', input })
  return { status: r.status, out: `${r.stdout ?? ''}${r.stderr ?? ''}` }
}
