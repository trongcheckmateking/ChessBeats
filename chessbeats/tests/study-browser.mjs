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
      await button(page, 'Chấm cả ván').tap()
      const progress = page.getByLabel('Đang chấm ván')
      await page.locator('progress[aria-label="Đang chấm ván"]:not([value="0"])').waitFor()
      await button(page, 'Dừng').tap()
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

  assert.deepEqual(errors, [])
})
