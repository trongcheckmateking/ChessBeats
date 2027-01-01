# ChessBeats

Chơi cờ cùng bạn bè trong phòng trực tuyến, trò chuyện và nghe nhạc đồng bộ. Sau ván đấu, bạn có thể xem lại từng nước đi và phân tích bằng Stockfish ngay trong trình duyệt.

[Hướng dẫn cài đặt](chessbeats/README.md) · [Kiến trúc hệ thống](chessbeats/ARCHITECTURE.md) · [Mã nguồn](chessbeats/)

## Học và phân tích

- **[Thế cờ hôm nay](chessbeats/README.md#trang-chủ-và-mục-tiêu-hằng-ngày)** có ba mức độ, gợi ý từng bước và lối tắt sang phân tích. Theo dõi mục tiêu trong bảy ngày gần nhất ngay trên trang chủ.
- **Học cờ** có 36 bài tiếng Việt từ luật cơ bản đến tàn cuộc nâng cao, kèm hướng dẫn cho giáo viên và 1.200 thế thực hành.
- **Phân tích** dùng Stockfish 19 Lite trên thiết bị để chấm nước, xem biến, tập sửa sai và tải PGN có chú thích. Có thể mở từ lịch sử hoặc sau khi ván kết thúc.
- **Sổ ôn** lưu thế từ ván đã phân tích và hẹn luyện lại. Giáo viên có thể chọn tối đa 12 thế để [giao bài hoặc in phiếu A4](chessbeats/README.md#sổ-ôn-và-phiếu-bài-tập).

[Xem cách dùng trong lớp, chuyển tiến độ từ MyChess và đọc điểm phân tích](chessbeats/README.md#học-cờ-và-phân-tích-sâu)

## Chạy trên máy cá nhân

Cài Node.js từ phiên bản 22.13.0 và npm. Mở terminal tại thư mục gốc của repo rồi chạy các lệnh sau.

```sh
cd chessbeats
npm ci
npm run dev
```

Mở [giao diện chơi cờ](http://localhost:5173) hoặc dùng địa chỉ Vite hiển thị trong terminal. Máy chủ Node.js mặc định chạy ở cổng 3001.

Để thử tính năng xác minh email và khôi phục mật khẩu, tạo `.env` từ [tệp cấu hình mẫu](chessbeats/.env.example) nếu chưa có. Xem phần cấu hình SMTP trong [hướng dẫn chi tiết](chessbeats/README.md).

## Kiểm tra trước khi đóng gói

Trong thư mục `chessbeats`, chạy `npm run check` để kiểm tra mã nguồn, chạy các bài kiểm thử chính và tạo bản build bằng Vite.
