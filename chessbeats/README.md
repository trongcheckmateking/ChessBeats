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

### Trang chủ và mục tiêu hằng ngày

Mở **Thế cờ hôm nay** để giải ngay trên bàn. Mỗi ngày có một thế ở mỗi mức. **Cơ bản** dành cho thế có điểm bài tập dưới 1.000, **Trung cấp** từ 1.000 đến 1.599 và **Nâng cao** từ 1.600 trở lên. Đây là điểm trong bộ dữ liệu Lichess đã lưu. Các chủ đề luân phiên theo ngày trên thiết bị. Chọn **Gợi ý** để tìm quân cần đi rồi **Mũi tên** để xem đích đến. Sau khi giải có thể xem lại bằng Stockfish hoặc làm lại.

- Trong **Nhịp luyện tập**, chạm **Mục tiêu hôm nay** để chọn 1, 3 hoặc 5 lượt. Mỗi bài hoàn tất và mỗi thế giải đúng tính một lần mỗi ngày. Tự giải đúng trong **Sổ ôn** cộng tối đa một lượt mỗi ngày. Chuỗi tăng khi có ít nhất một lượt trong ngày, kể cả khi chưa đạt mục tiêu. Biểu đồ hiển thị bảy ngày gần nhất.
- XP tính theo số bài và thế đã hoàn tất lần đầu. Làm lại vào hôm sau vẫn tính vào mục tiêu ngày mới. Lịch luyện lưu trên trình duyệt theo hồ sơ, tối đa 366 ngày. Tệp chuyển tiến độ chỉ chứa kết quả học và giải thế.
- **Học tiếp** mở bài đầu tiên chưa hoàn thành. **Giải thế cờ** ưu tiên các thế từng đi sai. Trong **Học cờ**, tìm bài hoặc chủ đề bằng tiếng Việt có dấu hoặc không dấu, ví dụ `don doi`. Chọn độ khó để lọc cả danh sách và các thế tiếp theo. Mỗi hình bàn cờ là thế sẽ mở khi chọn chủ đề đó.
- **Chơi trực tuyến** mở sảnh. **Chơi với máy** bắt đầu ở mức dễ và có thể đổi mức trong màn chơi. **Hai người** dùng chung một thiết bị. Khi còn ván cục bộ đang chơi, trang chủ ưu tiên **Tiếp tục ván đấu** trong cùng thẻ trình duyệt.
- Biểu tượng bảng màu mở **Bàn cờ và quân cờ**. Sáu màu bàn và ba phối màu quân được lưu theo trình duyệt, áp dụng riêng ở mỗi thiết bị khi chơi, học, phân tích và xem lại.

### Học cờ và phân tích sâu

**Học cờ** ở `/learn` có 6 chương. Học viên chạm ô, đi quân theo từng bước, xem nước đáp và trả lời câu hỏi cuối bài. Các bài về khai cuộc, trung cuộc và tàn cuộc có sơ đồ, mũi tên và phần **Ghi chú giảng dạy**. Dùng **Giải thế** ở `/learn/puzzles` để luyện 30 chủ đề, mỗi chủ đề có 40 thế. Khi đi sai, thế cờ được đưa vào danh sách ôn cho tới khi giải đúng.

**Chuyển tiến độ từ MyChess v7** bằng cách xuất tệp JSON tiến độ ở bản cũ. Mở **Học cờ → Tiến độ trên thiết bị → Nhập tệp JSON**. ChessBeats chỉ gộp số bài đã học, thế đã giải và thế cần ôn. Mỗi bài hoàn thành được tính một lần, 20 XP cho bài học và 5 XP cho thế cờ. Dữ liệu nằm trong trình duyệt, tách theo tài khoản và hồ sơ khách. Dùng **Tải tiến độ** trước khi đổi thiết bị hoặc xóa dữ liệu trình duyệt.

**Phân tích sâu** ở `/analysis` mở được từ lịch sử, màn xem lại và ván đã kết thúc. Trang này dùng các quân cờ và bản Stockfish đi kèm ChessBeats. Nút phân tích trong phòng online chỉ hiện sau khi ván kết thúc. Từ hộp kết quả, một lượt trong lịch sử hoặc màn hoàn thành bài tập, chọn **Phân tích sâu** để máy chấm thế đang xem trước rồi chấm phần còn lại. Khi có kết quả đã lưu đủ cho ván này, ứng dụng mở lại ngay.

1. Chọn **Mở ván** để dán PGN, FEN, tải tệp, chọn ván mẫu hoặc tìm biến khai cuộc theo tên tiếng Anh hay mã ECO. Giới hạn mỗi ván là 600 lượt đi và tệp nhập là 100 KB.
2. Chọn **Chấm cả ván** hoặc **Chấm nước này**. Với FEN, chọn **Phân tích thế**. Bốn mức đặt độ sâu tối đa 10, 14, 18 và 20, với ngân sách thời gian lần lượt 0,5, 1,8, 6,5 và 16 giây mỗi thế. Máy có thể dừng sớm hơn. Kết quả hiển thị độ sâu thực tế và tối đa ba biến.
3. Trong **Biên bản**, chạm một nước của Trắng hoặc Đen. Chọn **Xem nước hay** rồi dùng hai phím mũi tên để đi từng bước. **Thử sửa** đưa bàn về trước nước sai.
4. Vào **Tổng quan**, chọn bên cần ôn rồi bấm **Luyện … lỗi**. Bàn cờ quay về phía người cần đi, bắt đầu từ lỗi làm giảm cơ hội thắng nhiều nhất. Tìm nước tốt hơn, chọn **Lỗi tiếp theo** và cuối cùng **Về tổng quan** để trở lại lượt đã xem. Có thể chạm từng lỗi riêng lẻ.
5. Để minh họa cho lớp, chọn **Đòn đánh vào f7**, quan sát nước 3…Nf6 rồi thử 3…g6. Ván Opera cho thấy nước thí hậu 16.Qb8+ và cách chiếu hết sau khi đối thủ nhận hậu.

**Dừng và tiếp tục chấm.** Chọn **Dừng** rồi **Tiếp tục chấm** ở cùng mức để bỏ qua các thế đã tính. Nếu trình duyệt cho phép, ChessBeats lưu kết quả của ván gần nhất cho mỗi tài khoản hoặc hồ sơ khách trong thẻ đang mở. Để khôi phục một ván nhập, mở lại đúng biên bản trong thẻ đó. Bộ nhớ tạm này dùng thế xuất phát và chuỗi nước đi, không lưu tên người chơi hoặc lời bình PGN. Chọn **Tổng quan → Tải PGN có chú thích** trước khi đóng thẻ hoặc chấm ván khác để giữ nhận xét cho lớp.

Các nhãn và điểm chính xác là ước tính riêng của ChessBeats. Chế độ nhanh ngay dưới bàn chơi dùng sai lệch điểm quân. Phân tích sâu quy đổi điểm máy thành cơ hội thắng ước tính, ưu tiên so sánh các nước ở cùng một thế. Mốc giảm 5, 10 và 20 điểm phần trăm tương ứng với chưa chính xác, sai lầm và sai lầm nghiêm trọng. Các trường hợp chiếu hết, bỏ lỡ, khai cuộc và nước bắt buộc được xét riêng. Nhãn **Thiên tài** đòi hỏi một nước thí quân nổi bật có biến nhận quân được xác nhận. Nước bắt buộc không tính vào độ chính xác chung.

Nội dung bài học, lời giải và hai ván mẫu được chuyển từ MyChess v7. Dữ liệu bài tập lấy từ [Lichess Open Database](https://database.lichess.org/#puzzles). Danh mục 3.865 biến khai cuộc lấy từ [lichess-org/chess-openings](https://github.com/lichess-org/chess-openings). Cả hai nguồn dữ liệu dùng CC0. Dữ liệu tĩnh trong `src/study/data` được nạp cùng từng trang. Tệp máy cờ và thông tin giấy phép nằm trong `public/engine`.

### Sổ ôn và phiếu bài tập

Mở **Học cờ → Sổ ôn** ở `/learn/review`. Khi sổ còn trống, **Thử ván mẫu** đưa bạn tới thế phòng thủ ô f7. Trong **Phân tích**, chọn một nước đã chấm rồi bấm **Lưu vào Sổ ôn** để giữ thế trước nước đi. Muốn lấy nhiều lỗi cùng lúc, vào **Tổng quan**, lọc theo bên rồi chọn **Lưu … lỗi**. Với thế FEN, phân tích thế trước khi lưu.

- **Ôn ngay** mở lần lượt các thế đến hạn. Học viên tìm nước đầu tiên. Chọn từng nước trong biến mẫu sau khi giải để xem các nước đáp. Có thể quay lại phân tích để kiểm tra bằng Stockfish.
- **Lịch ôn** tính theo ngày trên thiết bị. Mỗi lần tự giải đúng khi đến hạn sẽ hẹn sau 1, 3, 7, 14 rồi 30 ngày. Đi sai, xin gợi ý hoặc để sau đưa thế về lịch hôm nay. Luyện đúng sớm không làm tăng mức. Kết quả cuối buổi tách số thế tự giải và số cần luyện lại.
- **Giao bài** cho phép chọn từ 1 đến 12 thế, đặt tên phiếu và tải bài tập JSON. Bản in A4 đặt tối đa 6 bàn cờ trên mỗi trang, hướng bên đến lượt đi về phía học viên. Chọn **In kèm trang đáp án** khi cần bản dành cho giáo viên.
- **Nhập bài tập** nhận tệp JSON ChessBeats đến 64 KB. Chọn **Làm bài vừa nhập** để luyện đúng thứ tự trong tệp. Bài trùng giữ nguyên lịch ôn. Tệp chỉ chứa tiêu đề, thế xuất phát và các biến đáp án. Ứng dụng kiểm tra nước đi hợp lệ khi nhập, còn chất lượng lời giải tùy thuộc người soạn. Dùng phiếu in không kèm đáp án nếu cần kiểm tra trên lớp.

Sổ lưu tối đa 150 thế trong trình duyệt theo tài khoản hoặc hồ sơ khách. Tệp bài tập có đáp án nên phù hợp để tự luyện. Lịch ôn nằm riêng trên thiết bị và không đi kèm tệp tiến độ MyChess hay tệp bài tập.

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
| `npm run test:study-browser` | Build ứng dụng rồi dùng Chromium để thử mục tiêu ngày, đổi giao diện bàn, lọc bài, khôi phục ván, học, giải thế, phân tích, sửa lỗi, dừng và tiếp tục chấm, tải PGN, mở lại từ lịch sử và giao bài giữa hai phiên trình duyệt |

Chạy `npx playwright install chromium` một lần trước bài kiểm thử trình duyệt hoặc đặt `CHROMIUM_EXECUTABLE` tới Chromium có sẵn. Bài thử tự mở máy chủ nội bộ, dùng Stockfish thật và mô phỏng chạm với các chiều rộng 320, 360, 390 px cùng màn hình máy tính 1.366 px. Đặt biến `SCREENSHOT_DIR` khi cần ảnh kiểm tra bố cục. Vẫn cần kiểm tra hiệu năng trên điện thoại thật.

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
