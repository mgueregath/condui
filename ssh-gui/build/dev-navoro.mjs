// Dev-only launcher. Keep the selected Go module and its embedded UI together.
import { execFileSync, spawn } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../', import.meta.url))
const source = resolve(root, process.env.NAVORO_DIR || 'backend/dbexplorer')
const ref = process.env.NAVORO_REF?.trim()
const temp = mkdtempSync(join(tmpdir(), 'condui-navoro-'))

function run(cmd, args, cwd, env = process.env) {
  execFileSync(cmd, args, { cwd, env, stdio: 'inherit' })
}

async function main() {
  if (!existsSync(join(source, 'go.mod'))) {
    throw new Error(`No go.mod in ${source}. Set NAVORO_DIR to a Navoro checkout.`)
  }
  let repo = source
  if (ref) {
    const commit = execFileSync('git', ['rev-parse', '--verify', '--end-of-options', ref + '^{commit}'],
      { cwd: source, encoding: 'utf8' }).trim()
    repo = join(temp, 'navoro')
    run('git', ['clone', '--local', '--no-hardlinks', '--no-checkout', source, repo], temp)
    run('git', ['checkout', '--detach', commit], repo)
    console.log(`Navoro ${ref} (${commit}) from ${source}`)
  } else {
    console.log(`Navoro working tree at ${source}`)
  }

  const mod = readFileSync(join(repo, 'go.mod'), 'utf8')
  if (!/^module\s+github\.com\/mgueregath\/navoro\s*$/m.test(mod)) {
    throw new Error(`Expected the Navoro Go module in ${repo}`)
  }
  const ui = [join(repo, 'frontend'), join(repo, 'core/frontend')]
    .find(dir => existsSync(join(dir, 'package.json')))
  if (!ui) throw new Error(`No Navoro frontend in ${repo}`)

  run('go', ['work', 'init', root, repo], temp, { ...process.env, GOWORK: 'off' })
  const npm = args => process.platform === 'win32'
    ? run('cmd.exe', ['/d', '/c', 'npm', ...args], ui)
    : run('npm', args, ui)
  if (!existsSync(join(ui, 'node_modules/vite/package.json'))) npm(['ci'])
  npm(['run', 'build'])

  const tags = new Set((process.env.EXTRA_TAGS || '').split(/[ ,]+/).filter(Boolean))
  tags.add('dbmanager')
  const env = {
    ...process.env,
    GOWORK: join(temp, 'go.work'),
    CONDUI_NAVORO_READY: '1',
    EXTRA_TAGS: [...tags].join(','),
  }
  const child = spawn('wails3', ['dev', '-config', './build/config.yml', '-port', env.WAILS_VITE_PORT || '9245'],
    { cwd: root, env, stdio: 'inherit' })
  // Wait for Wails to exit before removing the workspace, including on Ctrl+C.
  for (const signal of ['SIGINT', 'SIGTERM']) {
    process.once(signal, () => child.kill(signal))
  }
  process.exitCode = await new Promise((resolveExit, reject) => {
    child.once('error', reject)
    child.once('close', (code, signal) => resolveExit(code ?? (signal === 'SIGINT' ? 130 : 1)))
  })
}

try {
  await main()
} catch (error) {
  console.error(error.message)
  process.exitCode = error.status || 1
} finally {
  rmSync(temp, { recursive: true, force: true })
}
