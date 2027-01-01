// Runs the production build on a temporary loopback server, without a user account.
import test from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import fs from 'node:fs/promises'
import path from 'node:path'
import express from 'express'
import { chromium } from 'playwright'
import { Chess } from 'chess.js'

const dist = path.resolve('dist')
const shots = process.env.SCREENSHOT_DIR
const button = (page, name) => page.getByRole('button', { name, exact: typeof name === 'string' })
const square = (page, id) => page.locator('[data-square="' + id + '"]').first()
async function move(page, uci) {
  await square(page, uci.slice(0, 2)).tap()
  await square(page, uci.slice(2, 4)).tap()
}
async function capture(page, name) {
  if (!shots) return
  await fs.mkdir(shots, { recursive: true })
  await page.screenshot({ path: path.join(shots, name + '.png'), animations: 'disabled' })
}
async function checkLayout(page, name) {
  await page.locator('.cb-study').waitFor()
  const size = await page.locator('html').evaluate((el) => [el.scrollWidth, el.clientWidth])
  assert.ok(size[0] <= size[1] + 1, name + ' has horizontal overflow ' + size)
  await capture(page, name)
}
test('ChessBeats study and review in Chromium', { timeout: 300000 }, async (t) => {
  await fs.access(path.join(dist, 'index.html'))
  const app = express()
  app.use(express.static(dist))
  app.get('*', (_, res) => res.sendFile(path.join(dist, 'index.html')))
  const server = app.listen(0, '127.0.0.1')
  t.after(() => server.close())
  await once(server, 'listening')
  const baseURL = 'http://127.0.0.1:' + server.address().port
  const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROMIUM_EXECUTABLE })
  t.after(() => browser.close())
  const errors = []
  async function open(width = 390, height = 844) {
    const page = await browser.newPage({
      baseURL,
      viewport: { width, height },
      hasTouch: width < 800,
      isMobile: width < 800,
    })
    page.setDefaultTimeout(16000)
    page.on('pageerror', (e) => errors.push(e.message))
    return page
  }
  await t.test('direct entry after a two-player game, engine, history, saved review and PGN', async () => {
    const page = await open()
    try {
      await page.goto('/play')
      await square(page, 'f2').waitFor()
      for (const [uci, piece] of [
        ['f2f3', 'wP'],
        ['e7e5', 'bP'],
        ['g2g4', 'wP'],
        ['d8h4', 'bQ'],
      ]) {
        await move(page, uci)
        await page.locator('[data-square="' + uci.slice(2) + '"] [data-piece="' + piece + '"]').waitFor()
      }
      const deep = page.getByRole('dialog').getByRole('link', { name: 'Phân tích sâu' })
      await deep.waitFor()
      await capture(page, 'finished')
      await deep.tap()
      await page.waitForURL('**/analysis')
      await page.getByText('Đã chấm xong toàn bộ ván.').waitFor({ timeout: 45000 })
      await checkLayout(page, 'checkmate')
      await button(page, 'Biên bản').tap()
      await page.locator('.cb-sheet button').filter({ hasText: 'g4' }).tap()
      await page.locator('.cb-verdict').getByText('2. g4').waitFor()
      await capture(page, 'grade')
      await button(page, 'Tổng quan').tap()
      const download = page.waitForEvent('download')
      await button(page, 'Tải PGN có chú thích').tap()
      const file = await download
      const pgn = await fs.readFile(await file.path(), 'utf8')
      const game = new Chess()
      game.loadPgn(pgn)
      assert.deepEqual(game.history(), ['f3', 'e5', 'g4', 'Qh4#'])
      assert.match(pgn, /Biến đề xuất/)
      await page.goto('/history')
      await page.getByRole('link', { name: 'Phân tích sâu' }).first().tap()
      await page.getByText('Đã mở lại kết quả chấm trong thẻ này.').waitFor()
      await page.locator('.cb-verdict').getByText('2… Qh4#').waitFor()
    } finally {
      await capture(page, 'history-review')
      await page.close()
    }
  })
  await t.test('lesson checkpoint, quiz, saved XP, puzzle replies and promotion', async () => {
    const page = await open(360, 780)
    try {
      await page.goto('/learn/lesson/1')
      await square(page, 'e2').tap()
      await button(page, /Tiếp tục/).tap()
      await move(page, 'e2e4')
      await page.getByText(/Chính xác · e4/).waitFor()
      await capture(page, 'lesson-feedback')
      await button(page, /Tiếp tục/).tap()
      await button(page, /Kiểm tra/).tap()
      await button(page, 'd8').tap()
      await page.getByText(/Hoàn thành bài học/).waitFor()
      await page.goto('/learn')
      await page.getByText('20 XP').waitFor()
      await page.goto('/')
      await page.locator('.home-goal', { hasText: '1/1' }).waitFor()
      await page.locator('.home-shortcut[href="/learn/lesson/2"]').waitFor()
      await page.goto('/learn/puzzles/41')
      await move(page, 'c1f1')
      await page.locator('[data-square="f2"] [data-piece="wR"]').first().waitFor()
      await move(page, 'f1f2')
      await page.getByText(/Giải chính xác/).waitFor()
      await capture(page, 'puzzle-solved')
      await page.getByRole('link', { name: 'Phân tích sâu' }).tap()
      await page.getByText('Đã chấm xong toàn bộ ván.').waitFor({ timeout: 45000 })
      await page
        .locator('.cb-verdict')
        .getByText(/… Rf1\+/)
        .waitFor()
      await page.goto('/learn/lesson/34')
      const paths = JSON.parse(await fs.readFile('src/study/data/path.json', 'utf8'))
      await square(page, paths[33].target).tap()
      await button(page, /Tiếp tục/).tap()
      await move(page, 'c7c8')
      await button(page, 'Phong xe').tap()
      await page.getByText(/Chính xác · c8=R/).waitFor()
    } finally {
      await capture(page, 'last-lesson')
      await page.close()
    }
  })
  await t.test('review sample, drawing a hint and correcting the f7 blunder', async () => {
    const page = await open()
    try {
      await page.goto('/analysis')
      await button(page, /Mở ván/).tap()
      await button(page, 'Đòn đánh vào f7').tap()
      await page.locator('.cb-verdict').getByText('Sai lầm nghiêm trọng', { exact: true }).waitFor()
      await button(page, 'Thử sửa').tap()
      await button(page, 'Gợi ý').tap()
      assert.equal(await page.locator('.cb-marks path').count(), 1)
      await move(page, 'g7g6')
      await page.getByText(/Tìm đúng nước/).waitFor()
      await button(page, 'Trở về ván').tap()
      await button(page, 'Tổng quan').tap()
      await checkLayout(page, 'mistakes')
    } finally {
      await capture(page, 'last-sample')
      await page.close()
    }
  })
  await t.test('guided practice retains the selected side and orders mistakes by loss', async () => {
    const page = await open(360, 780)
    try {
      await page.goto('/analysis')
      await button(page, 'Tổng quan').tap()
      const side = page.getByLabel('Bên cần ôn')
      await side.selectOption('b')
      await button(page, /Luyện 3 lỗi/).tap()
      for (const [index, uci] of ['e8d8', 'e7b4', 'd8d7'].entries()) {
        await page.getByText('Ôn lỗi ' + (index + 1) + '/3 · Đen đi').waitFor()
        if (index === 0) {
          await button(page, 'Gợi ý').tap()
          await capture(page, 'drill-hint')
        }
        await move(page, uci)
        if (index < 2) {
          await page.getByText('Đã sửa ' + (index + 1) + '/3 lỗi').waitFor()
          await button(page, /Lỗi tiếp theo/).tap()
        }
      }
      await page.getByText('Đã sửa đủ 3 lỗi!').waitFor()
      await capture(page, 'drill-end')
      await button(page, 'Về tổng quan').tap()
      assert.equal(await side.inputValue(), 'b')
      await button(page, 'Nước đi').tap()
      await page.locator('.cb-verdict').getByText('16. Qb8+').waitFor()
    } finally {
      await capture(page, 'last-drill')
      await page.close()
    }
  })
  await t.test('interrupt a PGN review and complete only the missing positions', async () => {
    const page = await open()
    try {
      const notation = '1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5 4. O-O Nf6 5. d3 d6'
      async function importGame() {
        await page.goto('/analysis')
        await button(page, /Mở ván/).tap()
        await page.getByLabel('Dán PGN hoặc FEN').fill(notation)
        await button(page, 'Mở trên bàn').tap()
      }
      await importGame()
      const level = page.getByLabel('Độ sâu tối đa')
      await level.selectOption('fast')
      // Stop on the first rendered partial result. A separate round trip to
      // Playwright can lose the race to Stockfish finishing a short game.
      await page.locator('.cb-engine').evaluate((panel) => {
        const observer = new MutationObserver(() => {
          const bar = panel.querySelector('progress[aria-label="Đang chấm ván"]')
          const stop = Array.from(panel.querySelectorAll('button')).find((b) => b.textContent === 'Dừng')
          if (!stop || !bar || bar.value <= 0 || bar.value >= bar.max) return
          observer.disconnect()
          stop.click()
        })
        observer.observe(panel, {
          childList: true,
          subtree: true,
          attributes: true,
          attributeFilter: ['value'],
        })
      })
      await button(page, 'Chấm cả ván').tap()
      const progress = page.getByLabel('Đang chấm ván')
      await button(page, 'Tiếp tục chấm').waitFor()
      const savedCount = () =>
        page.evaluate(() => {
          const key = Object.keys(sessionStorage).find((k) => k.startsWith('chessbeats:review:'))
          return JSON.parse(sessionStorage.getItem(key)).scans.filter(Boolean).length
        })
      const n = await savedCount()
      assert.ok(n > 0 && n < 11)
      await importGame()
      await page.getByText('Đã mở lại kết quả chấm trong thẻ này.').waitFor()
      assert.equal(await level.inputValue(), 'fast')
      await button(page, 'Tiếp tục chấm').tap()
      await progress.waitFor()
      assert.ok(Number(await progress.getAttribute('value')) >= n)
      assert.equal(await progress.getAttribute('max'), '11')
      await page.getByText('Đã chấm xong toàn bộ ván.').waitFor({ timeout: 45000 })
      assert.equal(await savedCount(), 11)
      await button(page, 'Chấm lại ván').waitFor()
    } finally {
      await capture(page, 'pgn-review')
      await page.close()
    }
  })
  await t.test('compact and wide viewports', async () => {
    for (const [width, height] of [
      [320, 640],
      [360, 780],
      [390, 844],
      [1366, 768],
    ]) {
      const page = await open(width, height)
      for (const [route, key] of [
        ['/', 'home'],
        ['/learn/puzzles', 'puzzles'],
        ['/learn', 'learn'],
        ['/learn/lesson/1', 'lesson'],
        ['/learn/puzzles/1', 'puzzle'],
        ['/analysis', 'analysis'],
      ]) {
        await page.goto(route)
        await checkLayout(page, width + '-' + key)
        if (key === 'analysis') {
          const verdict = await page.locator('.cb-verdict .cb-title').boundingBox()
          const nav = await page.locator('.mobile-bottom-nav').boundingBox()
          assert.ok(verdict.y + verdict.height <= (nav?.y || height), width + 'px hides the verdict')
        }
      }
      await page.close()
    }
  })
  await t.test(
    'notebook survives reload, separates teacher and student, exports and checks a retry',
    async () => {
      const teacher = await open(360, 780)
      const student = await open(320, 640)
      try {
        await teacher.goto('/learn/review')
        await checkLayout(teacher, 'book-empty')
        await teacher.getByRole('link', { name: /Thử ván mẫu/ }).tap()
        await teacher.locator('.cb-verdict').getByText('3… Nf6').waitFor()
        await button(teacher, 'Lưu vào Sổ ôn').tap()
        await teacher.getByRole('link', { name: /Mở Sổ ôn/ }).waitFor()
        await button(teacher, 'Tổng quan').tap()
        await button(teacher, 'Lưu 1 lỗi').tap()
        await teacher.getByRole('link', { name: /Mở Sổ ôn/ }).tap()
        await teacher.getByText('2 thế cần ôn').waitFor()
        await teacher.reload()
        await teacher.getByText('2 thế cần ôn').waitFor()
        await checkLayout(teacher, 'book-list')
        await teacher.getByLabel('Lọc thế đã lưu').selectOption('b')
        assert.equal(await teacher.locator('.cb-saved-row').count(), 1)
        await button(teacher, 'Giao bài').tap()
        await teacher.getByLabel('Tên phiếu').fill('Bảo vệ f7')
        await button(teacher, /Chọn Thế .*Đen đi/).tap()
        await checkLayout(teacher, 'book-picker')
        const file = teacher.waitForEvent('download')
        await button(teacher, 'Tải bài tập').tap()
        const homework = await (await file).path()
        const content = JSON.parse(await fs.readFile(homework, 'utf8'))
        assert.equal(content.title, 'Bảo vệ f7')
        assert.equal(content.positions.length, 1)
        assert.deepEqual(Object.keys(content.positions[0]).sort(), ['fen', 'lines'])
        assert.equal(await teacher.locator('.cb-printout section').count(), 1)
        await teacher.getByLabel('In kèm trang đáp án').check()
        await teacher.emulateMedia({ media: 'print' })
        assert.equal(await teacher.locator('.cb-printout section:visible').count(), 2)
        await teacher.emulateMedia({ media: 'screen' })
        await student.goto('/learn/review')
        await student.getByRole('link', { name: /Thử ván mẫu/ }).waitFor()
        const upload = student.getByLabel('Nhập bài tập')
        await upload.setInputFiles(homework)
        await student.getByText(/Đã thêm 1 thế mới/).waitFor()
        await button(student, /Làm bài vừa nhập/).tap()
        await move(student, 'g8f6')
        await student.getByText(/Nf6 hợp lệ/).waitFor()
        await button(student, 'Gợi ý').tap()
        await button(student, 'Xem mũi tên').tap()
        assert.equal(await student.locator('.cb-marks path').count(), 1)
        await checkLayout(student, 'book-hint')
        await move(student, 'g7g6')
        await student.getByText(/g6 · Chính xác/).waitFor()
        await button(student, /Xem kết quả/).tap()
        await student.getByText('Tự giải 0/1 thế').waitFor()
        await button(student, 'Ôn lại 1 thế').tap()
        await move(student, 'g7g6')
        await student.getByText(/Lần ôn tới · Ngày mai/).waitFor()
        await checkLayout(student, 'book-clean')
        await button(student, /Xem kết quả/).tap()
        await student.getByText('Tự giải 1/1 thế').waitFor()
        await button(student, 'Về Sổ ôn').tap()
        await student.reload()
        await student.getByText('Đã ôn xong hôm nay').waitFor()
        await upload.setInputFiles(homework)
        await student.getByText(/Đã thêm 0 thế mới/).waitFor()
        await student.getByText('Ngày mai · Mức 1/5').waitFor()
        await button(student, 'Bỏ thế 1').tap()
        await button(student, 'Hủy').tap()
        await button(student, 'Bỏ thế 1').tap()
        await button(student, 'Bỏ thế').tap()
        await student.getByText('Lưu thế cờ để luyện lại').waitFor()
      } finally {
        await capture(teacher, 'book-teacher')
        await capture(student, 'book-student')
        await teacher.close()
        await student.close()
      }
    },
  )

  await t.test('daily puzzle, goal, replay, difficulty and board styles persist through review', async () => {
    const page = await open()
    try {
      await page.goto('/')
      const daily = page.locator('.cb-daily')
      const id = Number(await daily.getAttribute('data-puzzle-id'))
      const puzzle = JSON.parse(await fs.readFile('src/study/data/puzzles.json', 'utf8'))[id - 1]
      assert.ok(puzzle.r < 1000)
      await button(page, 'Gợi ý').tap()
      await daily.locator('.cb-marks circle').waitFor()
      await button(page, 'Mũi tên').tap()
      await daily.locator('.cb-marks path').waitFor()
      await capture(page, 'daily-hint')
      async function solve() {
        for (let ply = 0; ply < puzzle.m.length; ply += 2) {
          const uci = puzzle.m[ply]
          await daily.locator('.daily-hint:enabled').waitFor()
          await move(page, uci.slice(0, 4))
          if (uci[4]) await button(page, 'Phong ' + { q: 'hậu', r: 'xe', b: 'tượng', n: 'mã' }[uci[4]]).tap()
        }
        await daily.locator('.daily-result').waitFor()
      }
      await solve()
      await page.locator('.home-xp', { hasText: '5 XP' }).waitFor()
      assert.match(await daily.innerText(), /\+5 XP/)
      await checkLayout(page, 'daily-won')
      await page.locator('.home-goal').tap()
      await button(page, '3 lượt').tap()
      await page.locator('.home-goal', { hasText: '1/3' }).waitFor()
      await page.reload()
      await button(page, 'Làm lại').tap()
      await solve()
      assert.doesNotMatch(await daily.innerText(), /\+5 XP/)
      assert.equal((await page.locator('.home-xp').innerText()).trim(), '5 XP')
      assert.match(await page.locator('.home-goal').innerText(), /1\/3/)
      await page.getByLabel('Độ khó hôm nay').selectOption('hard')
      assert.notEqual(Number(await daily.getAttribute('data-puzzle-id')), id)
      await page.reload()
      assert.equal(await page.getByLabel('Độ khó hôm nay').inputValue(), 'hard')
      await page.getByLabel('Độ khó hôm nay').selectOption('easy')
      await daily.locator('.daily-result').waitFor()
      await button(page, 'Tùy chỉnh bàn cờ').tap()
      await button(page, 'Ngọc bích').tap()
      await button(page, 'Hổ phách').tap()
      await capture(page, 'board-options')
      await button(page, 'Đóng').tap()
      await daily.getByRole('link', { name: 'Phân tích' }).tap()
      await page.waitForURL('**/analysis')
      await page.locator('.annotated-board[data-pieces="amber"]').first().waitFor()
      await page.getByText('Đã chấm xong toàn bộ ván.').waitFor({ timeout: 45000 })
      await checkLayout(page, 'daily-review')
      await page.goto('/learn/lesson/1')
      await page.locator('.annotated-board[data-pieces="amber"]').first().waitFor()
      assert.equal(await page.evaluate(() => localStorage.getItem('chessbeats-board-theme')), 'mint')
    } finally {
      await capture(page, 'daily-last')
      await page.close()
    }
  })
  await t.test(
    'Vietnamese search, filtered puzzle previews, mobile play and local game recovery',
    async () => {
      const page = await open(320, 640)
      try {
        await page.goto('/learn')
        await page.getByRole('searchbox').fill('toa do')
        assert.equal(await page.locator('.cb-lesson').count(), 1)
        await button(page, 'Xóa tìm kiếm').tap()
        assert.equal(await page.locator('.cb-lesson').count(), 36)
        await page.locator('.cb-tabs a[href="/learn/puzzles"]').tap()
        await page.getByRole('searchbox', { name: 'Tìm chủ đề' }).fill('don doi')
        assert.equal(await page.locator('.puzzle-preview').count(), 1)
        await page.getByLabel('Độ khó thế cờ').selectOption('medium')
        await checkLayout(page, 'search')
        const card = page.locator('.cb-theme')
        const href = await card.getAttribute('href')
        assert.match(href, /group=fork&level=medium/)
        await card.tap()
        await page.waitForURL('**' + href)
        await page.locator('.cb-board').waitFor()
        await page.locator('.cb-back').first().tap()
        assert.equal(await page.getByLabel('Độ khó thế cờ').inputValue(), 'medium')
        await button(page, 'Chơi cờ').tap()
        await page.getByRole('menuitem', { name: 'Máy hoặc hai người' }).waitFor()
        await page.keyboard.press('Escape')
        await page.goto('/')
        await page.getByRole('link', { name: 'Chơi với máy' }).tap()
        await page.locator('[value=easy][aria-pressed=true]').waitFor()
        await page.locator('.mobile-bottom-nav a[href="/"]').tap()
        await page.getByRole('link', { name: 'Hai người' }).tap()
        await page.locator('[value=human][aria-pressed=true]').waitFor()
        await move(page, 'e2e4')
        await page.locator('[data-square="e4"] [data-piece="wP"]').first().waitFor()
        await page.locator('.mobile-bottom-nav a[href="/"]').tap()
        await page.getByRole('link', { name: 'Tiếp tục ván đấu' }).tap()
        await page.locator('[data-square="e4"] [data-piece="wP"]').first().waitFor()
        await page.locator('.bottom-player[data-color="w"]').waitFor()
        await button(page, 'Xoay bàn').tap()
        await page.locator('.bottom-player[data-color="b"] .clock.active').waitFor()
        await page.locator('.top-player[data-color="w"]').waitFor()
        await page.evaluate(() => window.scrollTo(0, 0))
      } finally {
        await capture(page, 'play-last')
        await page.close()
      }
    },
  )

  assert.deepEqual(errors, [])
})
