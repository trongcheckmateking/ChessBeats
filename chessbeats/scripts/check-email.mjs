// Chỉ kiểm tra kết nối/xác thực SMTP, không gửi thư và không in mật khẩu.
import { createResetMailer, resetPublicUrl } from '../server/passwordReset.js'
let mailer
try {
  const url = resetPublicUrl()
  mailer = createResetMailer()
  await mailer.verify()
  console.log('SMTP: kết nối và xác thực thành công.')
  console.log(`Link khôi phục sẽ mở tại: ${url.origin}/reset-password`)
  console.log('Tiếp theo: dùng Quên mật khẩu trên web để kiểm tra thư đến thực tế.')
} catch (error) {
  console.error('Kiểm tra email thất bại:', error.code || (error.message.startsWith('PUBLIC_URL') || error.message.startsWith('Hãy cấu hình') || error.message.startsWith('Email khôi phục') ? error.message : 'Kiểm tra SMTP và kết nối mạng.'))
  process.exitCode = 1
} finally { mailer?.close() }
