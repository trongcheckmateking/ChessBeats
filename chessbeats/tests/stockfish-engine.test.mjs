import test from 'node:test'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

test('bundled Stockfish WASM starts, answers UCI and returns a legal best move', { timeout: 15_000 }, async () => {
  const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'chessbeats-stockfish-'))
  const loaderPath = path.join(tempDir, 'stockfish-19-lite-single.cjs')
  const wasmPath = path.join(tempDir, 'stockfish-19-lite-single.wasm')
  await Promise.all([
    fs.copyFile(path.join(projectRoot, 'public/engine/stockfish-19-lite-single.js'), loaderPath),
    fs.copyFile(path.join(projectRoot, 'public/engine/stockfish-19-lite-single.wasm'), wasmPath),
  ])

  try {
    const child = spawn(process.execPath, [loaderPath], { stdio: ['pipe', 'pipe', 'pipe'] })
    let output = ''
    const result = await new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        child.kill('SIGKILL')
        reject(new Error('Stockfish WASM did not return bestmove within 15 seconds.'))
      }, 14_000)
      child.once('error', reject)
      child.once('close', (code) => {
        clearTimeout(timer)
        resolve({ code, output })
      })
      child.stdout.on('data', (chunk) => {
        output += chunk.toString()
        if (/\bbestmove [a-h][1-8][a-h][1-8][qrbn]?\b/.test(output)) child.stdin.write('quit\n')
      })
      child.stderr.on('data', (chunk) => { output += chunk.toString() })
      child.stdin.write('uci\nisready\nposition startpos\ngo depth 8\n')
    })
    assert.equal(result.code, 0, result.output)
    assert.match(result.output, /uciok/)
    assert.match(result.output, /readyok/)
    assert.match(result.output, /bestmove [a-h][1-8][a-h][1-8][qrbn]?\b/)
  } finally {
    await fs.rm(tempDir, { recursive: true, force: true })
  }
})
