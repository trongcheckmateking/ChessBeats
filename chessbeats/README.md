# ChessBeats — Cờ vua và âm nhạc thời gian thực

ChessBeats là đồ án về **WebSockets and Real-Time Communication**. Người chơi tạo hoặc tham gia phòng để chơi cờ, nhắn tin và đồng bộ nhạc. Dự án còn có luyện tập với máy, nhận diện khai cuộc, xem lại ván và phân tích bằng Stockfish.

## 1. Công nghệ và chức năng

| Thành phần | Công nghệ |
| --- | --- |
| Giao diện | React, Vite, Material UI, CSS |
| Máy chủ | Node.js, Express |
| Giao tiếp thời gian thực | Socket.IO, hỗ trợ kết nối WebSocket |
| Kiểm tra luật cờ | chess.js |
| Lưu trữ | SQLite tích hợp trong Node.js |
| Phân tích cờ | Stockfish WebAssembly chạy trong Web Worker |
| Email | Nodemailer, nhà cung cấp SMTP |

Các chức năng chính:

- Đăng ký, đăng nhập bằng tài khoản/mật khẩu; hỗ trợ email xác minh và khôi phục mật khẩu khi đã cấu hình SMTP.
- Tạo/tham gia phòng online, đồng bộ nước đi, đồng hồ, chat, nhạc và trạng thái kết nối.
- Máy chủ kiểm tra nước đi và quản lý trạng thái ván cờ.
- Hỗ trợ kết nối lại, lưu trạng thái phòng và lịch sử ván theo tài khoản.
- Luyện tập với máy hoặc chơi hai người trên cùng thiết bị.
- Nhận diện khai cuộc; xem lại và phân tích ván, hiển thị đánh giá nước đi.
- Kho nhạc mẫu, giao diện sáng/tối và chuyển ngôn ngữ.

Stockfish chạy trên thiết bị người dùng, không phải API phân tích bên ngoài. Đánh giá nước đi phụ thuộc giới hạn độ sâu/thời gian tính toán. Dự án chưa cung cấp đăng nhập Google OAuth hoặc xác minh SMS.

## 2. Yêu cầu môi trường

- Node.js **từ 22.13.0 trở lên** và npm.
- VS Code hoặc trình soạn thảo tương đương.
- Trình duyệt hiện đại có JavaScript, WebAssembly và âm thanh.
- Internet khi cài thư viện hoặc gửi email thật.

Không cần XAMPP, MySQL hoặc cài SQLite riêng để chạy ứng dụng.

Kiểm tra môi trường trong terminal:

```powershell
node -v
npm -v
```

## 3. Cài đặt và chạy trên VS Code

### Bước 1: Mở đúng thư mục

Giải nén source, mở thư mục `chessbeats` trong VS Code. Terminal phải đứng tại thư mục có **`package.json` và `package-lock.json`**, không phải thư mục chứa báo cáo.

### Bước 2: Cài thư viện

```powershell
npm ci
```

Lệnh này tạo lại `node_modules`. Không cần gửi kèm thư mục đó trong bài nộp.

### Bước 3: Chuẩn bị cấu hình

Nếu chưa có `.env`, sao chép file mẫu:

```powershell
Copy-Item .env.example .env
```

Nếu đã có `.env`, sửa file hiện tại; không ghi đè cấu hình riêng. Không có SMTP vẫn có thể thử phần chơi cờ local với xác minh email được tắt trong cấu hình phát triển; chức năng gửi email thật cần cấu hình ở mục 5.

### Bước 4: Khởi động

```powershell
npm run dev
```

Lệnh này chạy cả giao diện và máy chủ. Giữ terminal hoạt động trong lúc sử dụng web.

| Dịch vụ | Địa chỉ mặc định |
| --- | --- |
| Giao diện để người dùng mở | http://localhost:5173 |
| Máy chủ Node.js | http://localhost:3001 |

Nếu Vite báo cổng khác, dùng đúng địa chỉ in trong terminal và cập nhật `PUBLIC_URL` khi thử email. Nhấn `Ctrl+C` để dừng dự án.

## 4. Chạy bản build

```powershell
npm run build
npm start
```

Mở http://localhost:3001. Trước khi thử gửi link khôi phục ở chế độ này, đặt trong `.env`:

```dotenv
PUBLIC_URL=http://localhost:3001
```

`npm run build` tạo `dist`; `npm start` chạy máy chủ phục vụ bản build. Khi thay đổi source frontend, cần build lại.

## 5. Cấu hình Gmail gửi email thật

### Phân biệt tài khoản gửi và người nhận

- **Email gửi:** Gmail do người quản lý web cấu hình một lần trong `.env`.
- **Email nhận:** email gắn với tài khoản ChessBeats của người chơi.
- Người chơi không cần cung cấp mật khẩu Gmail cho ChessBeats. Mật khẩu ChessBeats độc lập với mật khẩu Gmail.

Trên tài khoản Gmail dùng để gửi thư, bật Xác minh 2 bước rồi tạo **Mật khẩu ứng dụng (App Password)** tại:

https://myaccount.google.com/apppasswords

Google có thể không cung cấp tùy chọn này với một số tài khoản do tổ chức quản lý hoặc chính sách bảo vệ tài khoản. Khi đó cần dùng phương thức/nhà cung cấp SMTP phù hợp.

Điền các giá trị của riêng bạn vào `.env`:

```dotenv
PORT=3001
NODE_ENV=development
DATA_DIR=server/data
PUBLIC_URL=http://localhost:5173
EMAIL_VERIFICATION_REQUIRED=false
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_SECURE=false
SMTP_USER=your-sender@gmail.com
SMTP_PASS=your-new-google-app-password
MAIL_FROM="ChessBeats <your-sender@gmail.com>"
```

Lưu ý:

- `SMTP_USER` là Gmail đã tạo App Password; địa chỉ trong `MAIL_FROM` nên trùng Gmail này.
- `SMTP_PASS` là App Password, không phải mật khẩu Gmail thường. Khi nhập App Password, bỏ khoảng trắng phân nhóm.
- Cổng 587 sử dụng STARTTLS; `SMTP_SECURE=false` không có nghĩa gửi mật khẩu dạng rõ. Nếu dùng cổng 465 thì đặt `SMTP_SECURE=true`.
- `PUBLIC_URL` là địa chỉ trang web, không phải địa chỉ máy chủ SMTP. Với hosting, dùng URL HTTPS thực tế ở gốc domain.
- Sau khi sửa `.env`, dừng và chạy lại server.
- Không chia sẻ `.env`, không chụp App Password trong ảnh/video và không đưa thông tin bí mật vào source frontend.

Kiểm tra kết nối/đăng nhập SMTP:

```powershell
npm run email:check
```

Lệnh này **chưa xác nhận thư đã vào hộp thư đến**. Cần thử luồng gửi thật trên giao diện.

### Thử quên mật khẩu

1. Đăng ký tài khoản có email bạn sở hữu, hoặc bổ sung email trong trang Tài khoản.
2. Đăng xuất, chọn **Quên mật khẩu** tại màn hình đăng nhập.
3. Nhập email đã gắn với tài khoản, yêu cầu gửi link và kiểm tra cả Inbox/Spam.
4. Mở link, nhập và xác nhận mật khẩu mới, sau đó đăng nhập lại.

Link khôi phục dùng một lần, có hạn 30 phút. Chờ ít nhất 60 giây giữa các yêu cầu gửi; hệ thống có giới hạn chống gửi liên tục. Thông báo gửi trên giao diện không tiết lộ email có tồn tại trong hệ thống hay không.

**Khôi phục mật khẩu gửi link qua email.** OTP 6 số là luồng xác minh email khi đăng ký, khác với link khôi phục. Có thể đặt `EMAIL_VERIFICATION_REQUIRED=true` để thử yêu cầu xác minh email khi đăng ký; SMTP phải hoạt động.

Nếu mở link `localhost` trên điện thoại, địa chỉ đó trỏ tới điện thoại chứ không phải máy tính chạy dự án. Khi demo local, mở link trên cùng máy. Muốn người khác sử dụng qua Internet, cần triển khai HTTPS và đặt `PUBLIC_URL` tương ứng.

Hướng dẫn chính thức: https://support.google.com/accounts/answer/185833 và https://nodemailer.com/smtp/.

## 6. Thử chơi hai người và phần thời gian thực

1. Giữ `npm run dev` đang chạy.
2. Mở web trong hai trình duyệt, hoặc một cửa sổ thường và một cửa sổ ẩn danh.
3. Dùng hai tài khoản khác nhau; một người tạo phòng, người còn lại tham gia.
4. Thử nước đi, đồng hồ, chat, đổi/phát nhạc và kết thúc ván ở cả hai cửa sổ.
5. Tải lại một cửa sổ rồi kiểm tra kết nối lại; thử rời/kết nối lại và thông báo đối thủ mất kết nối.
6. Mở lịch sử ván và kiểm tra chức năng xem lại/phân tích sau khi kết thúc.

Hai tab cùng phiên trình duyệt có thể dùng chung thông tin đăng nhập. Hai cửa sổ trên một máy chỉ kiểm tra được tình huống local; không thay thế kiểm tra trên hai thiết bị, hai mạng Internet khác nhau.

Trình duyệt có thể chặn tự phát âm thanh. Nhấn phát nhạc hoặc tương tác với trang trước; kiểm tra âm lượng và quyền âm thanh của tab.

## 7. Cơ sở dữ liệu và dữ liệu sử dụng

Dự án dùng **SQLite**. Server tự tạo và nâng cấp các bảng khi khởi động; thông thường không cần import thủ công.

- Database mặc định: `server/data/accounts.sqlite`.
- Thư mục dữ liệu có thể đổi bằng `DATA_DIR`.
- SQL cấu trúc được kèm trong `database/schema.sql` của bản source đã dọn. File này dùng cho SQLite, không import vào MySQL/phpMyAdmin.
- Không kèm tài khoản mẫu cố định; tạo tài khoản qua giao diện đăng ký.
- Nhạc mẫu nằm trong `server/library`; file người dùng tải lên nằm trong `server/uploads`.

Khi dùng hoặc cập nhật server thật, cần sao lưu và giữ nguyên thư mục dữ liệu, file upload và các khóa bí mật. Xóa `server/data` sẽ làm mất tài khoản, lịch sử và trạng thái đã lưu ở database đó. Không xóa thư mục này trên bản đang sử dụng chỉ để giảm dung lượng.

Khi triển khai, đặt `JWT_SECRET` và `EMAIL_OTP_SECRET` riêng, đủ mạnh và ổn định trong cấu hình môi trường; bảo toàn dữ liệu qua các lần cập nhật. Bản triển khai hiện tại phù hợp một tiến trình Node với lưu trữ bền vững; không tự nhân nhiều server dùng chung SQLite.

## 8. Cấu trúc source

| Đường dẫn | Vai trò |
| --- | --- |
| `src/` | Giao diện, trang chơi, chat, âm thanh, xem lại và phân tích |
| `server/` | API, đăng nhập, kiểm tra luật cờ, phòng Socket.IO, email và lưu trữ |
| `public/engine/` | Stockfish JS/WASM và thông tin giấy phép |
| `server/library/` | Các bản nhạc mẫu |
| `scripts/` | Công cụ kiểm tra SMTP và tạo nhạc mẫu |
| `tests/` | Mã kiểm thử tự động |
| `database/schema.sql` | Cấu trúc SQLite trong bản source đã dọn |
| `.env.example` | Cấu hình mẫu, không chứa mật khẩu thật |
| `package.json`, `package-lock.json` | Lệnh chạy và phiên bản thư viện |

Giữ `public/engine/Copying.txt` và `public/engine/NOTICE.md` khi phân phối Stockfish.

## 9. Các lệnh kiểm thử

Chạy tại thư mục có `package.json`, sau khi đã cài thư viện:

| Lệnh | Mục đích |
| --- | --- |
| `npm run qa` | Kiểm tra tĩnh, test core và build frontend |
| `npm run test:password-reset` | Kiểm thử logic khôi phục mật khẩu |
| `npm run test:email-auth` | Kiểm thử xác minh email |
| `npm run test:durability` | Kiểm thử dữ liệu bền vững và các luồng liên quan |
| `npm run email:check` | Kiểm tra kết nối/đăng nhập SMTP theo `.env` |
| `npm run test:e2e` | Kiểm thử tích hợp; cần một development server chạy riêng |

Các test email tự động dùng SMTP giả lập và dữ liệu tạm, không chứng minh Gmail thật đã nhận thư. Test tự động cũng không thay thế việc kiểm tra hình ảnh, kéo thả, âm thanh và mạng thực tế. Chỉ ghi số liệu kiểm thử đã đo được vào báo cáo.

## 10. Một số lỗi thường gặp

| Hiện tượng | Cách xử lý |
| --- | --- |
| `ENOENT ... package.json` | Terminal đang ở sai thư mục; chuyển vào `chessbeats` có `package.json` |
| `npm ci` báo thiếu lockfile | Kiểm tra đã giải nén đủ `package-lock.json` và đang đứng đúng thư mục |
| `.env not found` | Tạo `.env` cùng cấp `package.json` từ file mẫu, sau đó cấu hình và restart |
| `Missing script` | Kiểm tra đúng tên lệnh trong `package.json`, ví dụ `npm run email:check` |
| Cổng đang được dùng | Dừng server cũ bằng `Ctrl+C`, kiểm tra cổng Vite/Node; cập nhật cấu hình nếu đổi cổng |
| `ECONNREFUSED` hoặc lỗi proxy Socket.IO | Kiểm tra backend cổng 3001 đang chạy; lỗi có thể xuất hiện tạm lúc backend restart |
| Không phát được nhạc | Nhấn phát trên giao diện, kiểm tra âm lượng/quyền âm thanh và tài nguyên nhạc |
| SMTP báo `EAUTH` | Kiểm tra Gmail gửi và App Password; không dùng mật khẩu Gmail thường |
| SMTP kiểm tra được nhưng không thấy thư | Kiểm tra email đã gắn tài khoản, Spam, giới hạn gửi và log backend |
| Link khôi phục mở sai cổng/máy | Sửa `PUBLIC_URL`, restart rồi yêu cầu link mới |

Không đăng log có token, mật khẩu, khóa hoặc toàn bộ `.env` khi nhờ hỗ trợ.
