import test from 'node:test'
import assert from 'node:assert/strict'
import { build } from 'esbuild'
import { mkdtemp, rm } from 'node:fs/promises'
import { fileURLToPath, pathToFileURL } from 'node:url'
import path from 'node:path'

test('study routes render real boards and preserve the selected history ply', async () => {
  const root = fileURLToPath(new URL('../', import.meta.url))
  const dir = await mkdtemp(path.join(root, 'tests/.study-render-'))
  try {
    const output = path.join(dir, 'render.mjs')
    await build({
      stdin: {
        contents: `
    import {renderToStaticMarkup} from 'react-dom/server'
    import {MemoryRouter,Routes,Route} from 'react-router-dom'
    import {SessionProvider} from './src/context/SessionContext.jsx'
    import LearnPage from './src/pages/LearnPage.jsx'
    import AnalysisPage from './src/pages/AnalysisPage.jsx'
    export function render(pathname,state=null){
     return renderToStaticMarkup(<MemoryRouter initialEntries={[{pathname,state}]}>
      <SessionProvider><Routes>
       <Route path="/learn" element={<LearnPage/>}/>
       <Route path="/learn/lesson/:id" element={<LearnPage mode="lesson"/>}/>
       <Route path="/learn/puzzles/:id?" element={<LearnPage mode="puzzle"/>}/>
       <Route path="/analysis" element={<AnalysisPage/>}/>
      </Routes></SessionProvider>
     </MemoryRouter>)
    }
   `,
        resolveDir: root,
        loader: 'jsx',
      },
      outfile: output,
      bundle: true,
      platform: 'node',
      format: 'esm',
      packages: 'external',
      jsx: 'automatic',
      loader: { '.css': 'empty' },
      logLevel: 'silent',
    })
    const { render } = await import(pathToFileURL(output).href)
    const course = render('/learn')
    assert.equal((course.match(/class="cb-lesson"/g) || []).length, 36)
    assert.match(course, /href="\/learn\/lesson\/36"/)
    const lesson = render('/learn/lesson/1')
    assert.match(lesson, /Chạm vào tốt Trắng ở ô e2/)
    assert.equal((lesson.match(/data-square=/g) || []).length, 64)
    assert.match(render('/learn/puzzles'), /30 chủ đề/)
    assert.match(render('/learn/puzzles/1'), /1RuGa/)
    assert.match(render('/learn/lesson/99'), /Không tìm thấy bài/)
    const demo = render('/analysis')
    assert.match(demo, /Thiên tài/)
    assert.match(demo, /Qb8\+/)
    const imported = render('/analysis', {
      moves: ['e4', 'e5', 'Nf3'],
      ply: 1,
      white: 'White test',
      black: 'Black test',
    })
    assert.match(imported, /White test/)
    assert.match(imported, /Black test/)
    assert.match(imported, /<h2>1\. e4/)
    assert.doesNotMatch(imported, /Qb8\+/)
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
})
