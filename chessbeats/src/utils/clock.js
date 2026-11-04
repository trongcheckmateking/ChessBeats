import { t as translate } from "../i18n/locale.js";
// mm:ss từ số mili giây còn lại
export function formatClock(ms) {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const m = Math.floor(total / 60).toString().padStart(2, '0');
  const s = (total % 60).toString().padStart(2, '0');
  return `${m}:${s}`;
}
export const REASON_LABELS = {
  server_restart: translate('Kết thúc sau khi máy chủ khởi động lại'),
  checkmate: translate('Chiếu bí'),
  stalemate: translate('Hết nước đi hợp lệ (stalemate)'),
  'insufficient material': translate('Không đủ quân để chiếu bí'),
  'threefold repetition': translate('Lặp lại thế cờ ba lần'),
  'fifty-move rule': translate('Luật 50 nước'),
  timeout: translate('Hết thời gian'),
  resignation: translate('Xin thua'),
  agreement: translate('Hai bên đồng ý hòa'),
  abandoned: translate('Đối thủ bỏ cuộc (mất kết nối quá 60 giây)')
};
