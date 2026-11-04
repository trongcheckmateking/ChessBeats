import { Worker } from 'node:worker_threads'

// Chạy đúng module worker của trình duyệt trong Node để kiểm tra giao thức.
export function createMoveWorker() {
  const url = new URL('../../src/workers/chessAi.worker.js', import.meta.url).href
  const worker = new Worker(`
    const { parentPort } = require('node:worker_threads');
    globalThis.self = { postMessage: value => parentPort.postMessage(value) };
    import(${JSON.stringify(url)}).then(() => {
      parentPort.on('message', data => self.onmessage({ data }));
      parentPort.postMessage({ ready: true });
    });
  `, { eval: true })
  let ready = false
  let pending
  const bridge = {
    onmessage: null,
    onerror: null,
    postMessage(value) {
      if (ready) worker.postMessage(value)
      else pending = value
    },
    terminate() { worker.terminate() },
  }
  worker.on('message', data => {
    if (data.ready) {
      ready = true
      if (pending) worker.postMessage(pending)
    } else bridge.onmessage?.({ data })
  })
  worker.on('error', error => bridge.onerror?.(error))
  return bridge
}
