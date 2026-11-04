# Kiến trúc và cấu trúc dữ liệu ChessBeats

## Chủ đề đề tài

Đề tài là **ứng dụng WebSocket cho chơi cờ và nghe nhạc đồng bộ theo thời gian thực**. React hiển thị giao diện; Express phục vụ HTTP; Socket.IO dùng WebSocket (có polling dự phòng) để chuyển lệnh và cập nhật trạng thái giữa các trình duyệt. Máy chủ là nguồn dữ liệu chuẩn: trình duyệt gửi ý định, máy chủ xác thực người chơi và kiểm tra luật cờ rồi mới phát kết quả cho phòng.

```mermaid
flowchart LR
  A[Trình duyệt A] -->|Socket.IO: lệnh| S[Express + Socket.IO]
  B[Trình duyệt B] <-->|Socket.IO: trạng thái phòng| S
  A <-->|Socket.IO: trạng thái phòng| S
  S --> R[Room: luật cờ, đồng hồ, chat, nhạc]
  R --> D[SQLite: tài khoản, ván, snapshot]
  A -->|HTTP Range: âm thanh| S
```

## OOP và trách nhiệm của module

- `server/room.js` chứa lớp `Room`, một đối tượng cho mỗi phòng. Lớp quản lý thành viên/ghế, lượt cờ, đồng hồ, kết quả, khôi phục phòng, chat và trạng thái nhạc. Các phương thức như `tryMove`, `resign`, `finish`, `setMusic` giữ quy tắc cùng dữ liệu gần nhau.
- `server/index.js` là lớp biên giao tiếp: HTTP routes, xác thực Socket.IO, kiểm tra quyền, giới hạn tốc độ, gọi `Room` và phát các sự kiện. Không tin nước đi hoặc quyền do client tự khai.
- `server/accounts.js` phụ trách kết nối SQLite và tài khoản; `server/persistence.js` là repository cho snapshot phòng và lịch sử ván. Truy vấn SQLite dùng prepared statements.
- React pages/components chịu trách nhiệm hiển thị. `src/hooks/useRoom.js` đăng ký/hủy listener Socket.IO và cung cấp các lệnh cho màn hình phòng.
- OOP được dùng cho đối tượng có vòng đời và trạng thái như `Room`; repository dùng hàm rõ đầu vào/đầu ra vì tác vụ lưu/đọc không cần đối tượng sống lâu. Cách này tránh tạo class chỉ để bọc một câu SQL.

## Cấu trúc dữ liệu và chi phí chính

| Cấu trúc | Vị trí | Mục đích và chi phí kỳ vọng |
|---|---|---|
| `Map<roomId, Room>` | `server/index.js` | Tra cứu phòng trung bình O(1). |
| `Map<userId, member>` và `Set<socketId>` | `Room` | Tìm thành viên/kiểm tra socket trung bình O(1); nhiều tab có thể dùng cùng tài khoản. |
| `Set<userId>` | `Room.rematchVotes` | Không ghi nhận hai phiếu rematch từ cùng tài khoản; tra cứu trung bình O(1). |
| Mảng SAN | `Room.sans` | Ghi nối nước đi O(1), dùng để dựng replay/PGN. |
| `Map<positionKey, count>` | `Room.seen` | Cập nhật số lần lặp thế cờ trung bình O(1), kiểm tra luật lặp ba lần. |
| Bảng tra giá trị quân và duyệt 64 ô | `src/utils/chessAi.js` | Đánh giá bàn cờ O(64); bot minimax nông độ sâu 1 hoặc 2 có chi phí tăng theo số nước hợp lệ, xấp xỉ O(b^d). Đây là bot demo chạy trên trình duyệt, không phải engine mạnh. |
| Danh sách khai cuộc + SAN | `src/utils/openings.js` | So các tiền tố nước đi với 71 dòng khai cuộc/biến thể ECO trong bộ nhớ; không cần request mạng hay dịch vụ ngoài. |

`Map`/`Set` có thời gian tra cứu trung bình O(1) trong JavaScript, không phải cam kết worst-case tuyệt đối.

## Lược đồ SQLite

Tệp `server/data/accounts.sqlite` giữ dữ liệu khi khởi động lại. Có thể đổi thư mục bằng biến `DATA_DIR`.

| Bảng | Nội dung |
|---|---|
| `users` | `id`, username chuẩn hóa duy nhất, tên hiển thị, salt/hash mật khẩu, email tùy chọn, `auth_version` để thu hồi token. Mật khẩu không lưu dạng thô; dùng scrypt với salt riêng. |
| `rooms` | Snapshot JSON của phòng đang hoạt động: trạng thái ván, ghế, chat, đồng hồ và playlist. Phòng được phục hồi sau restart trong thời hạn khôi phục. |
| `games` | Một bản ghi JSON cho kết quả cuối, danh sách SAN và PGN. Lịch sử ván có độ dài biến đổi nên payload được giữ dạng JSON. |
| `game_players` | Liên kết mỗi ván với tài khoản và màu quân; `hidden` ẩn riêng lịch sử ở tài khoản đó. Bảng có khóa chính `(game_id, user_id)`, ràng buộc màu/trạng thái và index theo người chơi. Schema mới khai báo khóa ngoại tới `games` và `users`. |
| `email_verifications` | Challenge email một lần, chỉ lưu HMAC của mã, hash challenge id, hạn dùng, số lần nhập sai và thời điểm gửi lại. Mã có hạn 10 phút; giới hạn 5 lần thử và cooldown 60 giây. |

Ghi ván và liên kết người chơi nằm trong một transaction để tránh có bản ghi ván thiếu liên kết khi lỗi giữa chừng. Các truy vấn lịch sử giới hạn tối đa 500 ván. `rooms.state`/`games.data` là snapshot JSON, còn danh tính, liên kết người chơi và quyền ẩn được lưu thành cột/bảng quan hệ để truy vấn bằng SQL.

## Thời gian thực và các giới hạn đã biết

- Trình duyệt mở kết nối, gửi token trong Socket.IO auth; middleware xác thực trước khi nhận sự kiện. Lệnh phòng được kiểm tra đăng nhập, tư cách thành viên, lượt cờ, dữ liệu và giới hạn tốc độ.
- Nước đi được kiểm bằng `chess.js` phía máy chủ. Phòng nhận `game:move`; khi ván kết thúc, cả phòng nhận `game:over` với kết quả và lý do. Client dùng cả snapshot `room:state` và sự kiện này để hiển thị kết quả cho cả người thắng/thua.
- Chat, phản ứng, đồng hồ, playlist và điều khiển phát chung dùng sự kiện phòng. Tệp âm thanh đi qua HTTP Range để trình duyệt tua/phát; nghe riêng chỉ điều khiển audio local, không thay trạng thái nhạc chung.
- Registration production dùng SMTP OTP; client chỉ nhận challenge id, server xác minh mã và cấp JWT sau khi đánh dấu `email_verified_at`. Cấu hình SMTP và `EMAIL_OTP_SECRET` phải nằm ở môi trường server; client không giữ OTP.
- Stockfish 19 lite single-threaded được phục vụ từ `public/engine/` và chạy trong Web Worker. Adapter UCI chỉ nhận FEN hợp lệ, giới hạn depth, hỗ trợ dừng và dọn worker. Phân tích sau ván duyệt từng SAN và so đánh giá ở hai vị trí liền nhau để gắn nhãn nước; nhãn phụ thuộc độ sâu/thiết bị và không phải lời giải thích chiến lược.
- Một tiến trình Node/SQLite là thiết kế hiện tại. Nhiều bản server cần adapter pub/sub và cơ sở dữ liệu dùng chung trước khi scale ngang. Bản kiểm tra tải chạy cùng máy không dự báo được độ trễ Internet hay tải hosting.
- Xác minh email OTP có trong code; cần cấu hình SMTP thật và thử hộp thư trước khi public. Chưa tích hợp SMS OTP hoặc Google OAuth. Host HTTPS/WebSocket công khai và hai mạng Internet chưa được kiểm chứng trong lần rà này.
