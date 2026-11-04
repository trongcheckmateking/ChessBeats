import test from 'node:test'
import assert from 'node:assert/strict'
import { build } from 'esbuild'
import { mkdtemp, rm } from 'node:fs/promises'
import { fileURLToPath, pathToFileURL } from 'node:url'
import path from 'node:path'

// Render component thật để kiểm tra liên kết nhãn/nút, không thay cho browser test.
test('analysis and board badges render accessible move labels and selected replay rows', async () => {
  const root = fileURLToPath(new URL('../', import.meta.url))
  const temp = await mkdtemp(path.join(root, 'tests/.review-render-'))
  try {
    const output = path.join(temp, 'render.mjs')
    await build({
      stdin: { contents: `
        import React from 'react';
        import { renderToStaticMarkup } from 'react-dom/server';
        import GameAnalysis from './src/components/GameAnalysis.jsx';
        import Badge from './src/components/MoveQualityBadge.jsx';
        const row = { ply: 1, color: 'w', played: 'e4', to: 'e4', fen: 'test-fen', best: 'e4', loss: 0, label: { title: 'Nước tốt nhất', color: 'success' } };
        export const panel = renderToStaticMarkup(<GameAnalysis sanMoves={['e4']} result="1-0" initialRows={[row]} activePly={1} />);
        export const badge = renderToStaticMarkup(<Badge move={row} fen="test-fen" orientation="black" />);
        export const stale = renderToStaticMarkup(<Badge move={row} fen="other-fen" orientation="white" />);
      `, resolveDir: root, loader: 'jsx' },
      outfile: output, bundle: true, platform: 'node', format: 'esm', packages: 'external', jsx: 'automatic', logLevel: 'silent',
    })
    const rendered = await import(pathToFileURL(output).href)
    assert.match(rendered.panel, /aria-pressed="true"/)
    assert.match(rendered.panel, /aria-label="e4: Nước tốt nhất"/)
    assert.match(rendered.panel, /class="[^"]*analysis-move-row/)
    assert.match(rendered.badge, /data-square="e4"/)
    assert.match(rendered.badge, /left:37.5%;top:37.5%/)
    assert.match(rendered.badge, /★/)
    assert.equal(rendered.stale, '')
  } finally {
    await rm(temp, { recursive: true, force: true })
  }
})
