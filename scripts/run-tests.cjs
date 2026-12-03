
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { spawnSync } = require('node:child_process')
const { buildSync } = require('esbuild')

const sourceRoot = path.resolve(__dirname, '../src')
function listTests(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
    const file = path.join(dir, entry.name)
    if (entry.isDirectory()) return listTests(file)
    return entry.name.endsWith('.test.ts') ? [file] : []
  })
}

const sources = listTests(sourceRoot)
if (sources.length === 0) throw new Error('No tests found')
const tempRoot = fs.realpathSync(os.tmpdir())
const temp = fs.mkdtempSync(path.join(tempRoot, 'mycinema-tests-'))
try {
  buildSync({
    entryPoints: sources,
    outbase: sourceRoot,
    outdir: temp,
    bundle: true,
    platform: 'node',
    format: 'cjs'
  })
  const tests = sources.map(file => path.join(temp, path.relative(sourceRoot, file)).replace(/\.ts$/, '.js'))
  const result = spawnSync(process.execPath, ['--test', ...tests], { stdio: 'inherit' })
  if (result.error) throw result.error
  process.exitCode = result.status ?? 1
} finally {
  if (path.dirname(fs.realpathSync(temp)) === tempRoot) {
    fs.rmSync(temp, { recursive: true, force: true })
  }
}

