const { spawnSync } = require('node:child_process')
const { createHash } = require('node:crypto')
const fs = require('node:fs/promises')
const path = require('node:path')

const runtime = path.resolve(__dirname, '../resources/mpv/memc-runtime')
const packages = [
  {
    url: 'https://www.python.org/ftp/python/3.12.10/python-3.12.10-embed-amd64.zip',
    sha256: '4acbed6dd1c744b0376e3b1cf57ce906f9dc9e95e68824584c8099a63025a3c3',
    target: '.'
  },
  {
    url: 'https://files.pythonhosted.org/packages/20/f3/f24603ae03380831708f7af47a23492fb0e2c61c38a1c4a3b1f31a1e4744/vapoursynth-76-cp312-abi3-win_amd64.whl',
    sha256: 'cb64d4751d05d7256534ef6a7c08f4c665c15216f99b1aafc58bc7ebf46d8ec0',
    target: 'Lib/site-packages'
  },
  {
    url: 'https://files.pythonhosted.org/packages/28/f5/1697a4c7238f442a24982a3e5b7b4cbc54d411b40bf3f83b955ab0ed3cc2/vapoursynth_mvtools-29-py3-none-win_amd64.whl',
    sha256: 'd64d6525d88ce52572f93e04598083c7cff2a92bf6bc269168130fd7a5227746',
    target: 'Lib/site-packages'
  }
]

async function setupMemc(context) {
  if (context && context.electronPlatformName !== 'win32') return
  if (process.platform !== 'win32') throw new Error('Preparing the Windows MEMC runtime requires Windows')
  const signature = packages.map(pkg => pkg.sha256).join('\n')
  const versionFile = path.join(runtime, '.runtime-version')
  if (await fs.readFile(versionFile, 'utf8').catch(() => '') === signature) return

  await fs.mkdir(runtime, { recursive: true })
  for (const pkg of packages) {
    const response = await fetch(pkg.url, { signal: AbortSignal.timeout(60_000) })
    if (!response.ok) throw new Error(`MEMC runtime download failed: ${response.status} ${pkg.url}`)
    const bytes = Buffer.from(await response.arrayBuffer())
    if (createHash('sha256').update(bytes).digest('hex') !== pkg.sha256) {
      throw new Error(`MEMC runtime checksum mismatch: ${pkg.url}`)
    }
    const archive = path.join(runtime, '.download.zip')
    const target = path.join(runtime, pkg.target)
    await fs.mkdir(target, { recursive: true })
    await fs.writeFile(archive, bytes)
    try {
      const unpack = spawnSync('tar.exe', ['-xf', archive, '-C', target], { windowsHide: true, encoding: 'utf8' })
      if (unpack.status !== 0) throw new Error(unpack.error?.message || unpack.stderr || 'Could not unpack MEMC runtime')
    } finally {
      await fs.unlink(archive)
    }
  }
  await fs.writeFile(path.join(runtime, 'python312._pth'), 'python312.zip\n.\nLib/site-packages\n')
  const probe = spawnSync(path.join(runtime, 'python.exe'), ['-c', 'import vapoursynth as vs; assert vs.core.mv.FlowFPS'], {
    windowsHide: true, encoding: 'utf8'
  })
  if (probe.status !== 0) throw new Error(probe.error?.message || probe.stderr || 'Unable to load MEMC runtime')
  await fs.writeFile(versionFile, signature)
  console.log('Prepared the MyCinema MEMC runtime')
}

module.exports = setupMemc
if (require.main === module) setupMemc().catch(error => {
  console.error(error.message)
  process.exitCode = 1
})
