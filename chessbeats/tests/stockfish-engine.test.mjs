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

test(
  'bundled WASM responds through StockfishClient with three legal lines and a mate',
  { timeout: 30000 },
  async () => {
    const { createInterface } = await import('node:readline')
    const { StockfishClient } = await import('../src/utils/stockfish.js')
    const { inspectPosition, prepareGame, Review } = await import('../src/study/analysis.js')
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'chessbeats-multipv-'))
    const base = 'stockfish-19-lite-single'
    const pathJs = path.join(dir, base + '.cjs')
    await fs.copyFile(path.join(projectRoot, 'public/engine', base + '.js'), pathJs)
    await fs.copyFile(path.join(projectRoot, 'public/engine', base + '.wasm'), path.join(dir, base + '.wasm'))
    class LocalWorker {
      constructor() {
        this.child = spawn(process.execPath, [pathJs], { stdio: ['pipe', 'pipe', 'inherit'] })
        createInterface({ input: this.child.stdout }).on('line', (data) => this.onmessage({ data }))
        this.child.once('error', () => this.onerror())
      }
      postMessage(cmd) {
        this.child.stdin.write(cmd + '\n')
      }
      terminate() {
        this.child.kill()
      }
    }
    const client = new StockfishClient({ WorkerCtor: LocalWorker })
    try {
      const { rows } = prepareGame({ moves: ['e4', 'e5', 'Bc4', 'Nc6', 'Qh5', 'Nf6'] })
      const settings = { depth: 9, moveTime: 4000 }
      const first = await inspectPosition(client, rows[0], settings)
      assert.equal(first.lines.length, 3)
      for (const l of first.lines) assert.ok(Review.replay(rows[0].fen, l.pv).length)
      const last = await inspectPosition(client, rows.at(-1), settings)
      assert.equal(last.lines[0].pv[0], 'h5f7')
      assert.equal(last.lines[0].mate, 1)
      const quick = await client.analyze(rows[1].fen, { depth: 6 })
      assert.equal(quick.info.pv[0], quick.bestMove)
    } finally {
      client.terminate()
      await fs.rm(dir, { recursive: true, force: true })
    }
  },
)
