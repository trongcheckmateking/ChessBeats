import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const src = path.join(root, 'src')
const packageJson = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'))

function walk(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name)
    return entry.isDirectory() ? walk(full) : [full]
  })
}

const sourceFiles = walk(src).filter((file) => /\.(js|jsx)$/.test(file))
assert(sourceFiles.length > 0, 'Không tìm thấy source JS/JSX')

for (const file of sourceFiles) {
  const content = fs.readFileSync(file, 'utf8')
  const importRegex = /from\s+['"](\.[^'"]+)['"]/g
  for (const match of content.matchAll(importRegex)) {
    const target = path.resolve(path.dirname(file), match[1])
    const candidates = [target, `${target}.js`, `${target}.jsx`, path.join(target, 'index.js'), path.join(target, 'index.jsx')]
    assert(candidates.some((candidate) => fs.existsSync(candidate)), `Import nội bộ không tồn tại: ${match[1]} trong ${path.relative(root, file)}`)
  }
}

const play = fs.readFileSync(path.join(src, 'pages', 'PlayPage.jsx'), 'utf8')
assert(!play.includes('.inCheck('), 'Phát hiện API chess.js cũ .inCheck()')
assert(play.includes('.isCheck('), 'PlayPage phải dùng chess.js isCheck()')
assert.equal((play.match(/className="live-moves-header"/g) || []).length, 1, 'Tiêu đề Nước đi phải xuất hiện đúng 1 lần')
assert(!play.includes('PaperProps='), 'Không dùng Dialog PaperProps cũ; dùng slotProps.paper')
assert(!play.includes('className="play-action-rail"'), 'Không còn action rail bên trái')
assert(play.includes('className="play-panel-top-actions"'), 'New game/Flip board phải nằm trên panel bên phải')
assert(play.includes('className="game-controls-footer"'), 'Undo/Draw/Resign phải nằm cuối panel bên phải')
assert(!/>\s*(Save|Saved ✓)\s*</.test(play), 'Không hiển thị nút Save/Saved thủ công trên Play UI')
assert(!play.includes('disabled={!history.length || isFinished}'), 'Undo phải phản hồi thay vì bị disabled khi ván đã kết thúc')
assert(play.includes('function requestResign()'), 'Thiếu xử lý Resign')
assert(play.includes('function requestDraw()'), 'Thiếu xử lý Draw')

for (const [name, version] of Object.entries({ ...(packageJson.dependencies || {}), ...(packageJson.devDependencies || {}) })) {
  assert.notEqual(version, 'latest', `Dependency ${name} không được dùng latest`)
}

for (const route of ['HomePage.jsx', 'PlayPage.jsx', 'MusicPage.jsx', 'DashboardPage.jsx', 'HistoryPage.jsx', 'LobbyPage.jsx', 'RoomPage.jsx', 'LabPage.jsx']) {
  assert(fs.existsSync(path.join(src, 'pages', route)), `Thiếu page: ${route}`)
}

// ---- Lớp thời gian thực (WebSocket)
for (const file of ['index.js', 'room.js', 'auth.js', 'rateLimit.js']) {
  assert(fs.existsSync(path.join(root, 'server', file)), `Thiếu server/${file}`)
}
const app = fs.readFileSync(path.join(src, 'App.jsx'), 'utf8')
for (const route of ['/online', '/room/:roomId', '/lab']) assert(app.includes(`path="${route}"`), `Thiếu route ${route}`)
const main = fs.readFileSync(path.join(src, 'main.jsx'), 'utf8')
assert(main.includes('SessionProvider'), 'main.jsx phải bọc ứng dụng bằng SessionProvider')
const server = fs.readFileSync(path.join(root, 'server', 'index.js'), 'utf8')
assert(server.includes('io.use('), 'Máy chủ phải xác thực socket bằng middleware io.use()')
assert(server.includes('TokenBucket'), 'Máy chủ phải giới hạn tốc độ thông điệp')
assert(server.includes('maxHttpBufferSize'), 'Máy chủ phải giới hạn kích thước thông điệp')
assert(server.includes('/api/email/verify') && server.includes('/api/email/resend'), 'Thiếu endpoints xác minh email OTP')
assert(fs.existsSync(path.join(root, 'public', 'engine', 'stockfish-19-lite-single.js')), 'Thiếu Stockfish worker loader')
assert(fs.existsSync(path.join(root, 'public', 'engine', 'stockfish-19-lite-single.wasm')), 'Thiếu WASM khớp tên loader Stockfish 19 lite single-threaded')
assert(fs.existsSync(path.join(root, 'public', 'engine', 'Copying.txt')) && fs.existsSync(path.join(root, 'public', 'engine', 'NOTICE.md')), 'Thiếu giấy phép/thông báo Stockfish')
assert(fs.existsSync(path.join(src, 'components', 'GameAnalysis.jsx')), 'Thiếu UI phân tích nước đi sau ván')
const room = fs.readFileSync(path.join(src, 'pages', 'RoomPage.jsx'), 'utf8')
assert(!room.includes('dangerouslySetInnerHTML'), 'Không được render HTML thô trong phòng chơi (XSS)')
assert(room.includes('className="game-controls-footer"') && room.includes('className="play-board-stage"'), 'RoomPage phải dùng bố cục fit-board của Play')
assert( /<GameAnalysis\b[^>]*sanMoves=\{moves\}/.test(room), 'Ván online kết thúc phải cho phép phân tích nước đi')
for (const dep of ['socket.io', 'socket.io-client', 'express', 'jsonwebtoken', 'multer', 'chess.js']) {
  assert(packageJson.dependencies?.[dep], `Thiếu dependency ${dep}`)
}

console.log(`STATIC QA PASS — ${sourceFiles.length} source files checked.`)
