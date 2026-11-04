import { useSyncExternalStore } from 'react'
import { translations } from './translations.js'
const reverse=Object.fromEntries(Object.entries(translations).map(([vi,en])=>[en,vi]))
Object.assign(reverse,{Home:'Trang chủ',Online:'Trực tuyến',Play:'Luyện tập',Music:'Nhạc',History:'Lịch sử',Dashboard:'Thống kê',Lab:'Thử nghiệm','Light mode':'Chế độ sáng','Dark mode':'Chế độ tối'})
let language='vi'
try {if(typeof localStorage!=='undefined' && localStorage.getItem('chessbeats_language')==='en') language='en'}catch{}
const listeners=new Set()
export function setLanguage(value){language=value==='en'?'en':'vi';try{localStorage.setItem('chessbeats_language',language)}catch{};if(typeof document!=='undefined')document.documentElement.lang=language;listeners.forEach(fn=>fn())}
export const useLanguage=()=>useSyncExternalStore(fn=>{listeners.add(fn);return()=>listeners.delete(fn)},()=>language,()=> 'vi')
export function t(value){
 if(typeof value!=='string')return value
 if(language==='vi')return reverse[value] || value
 if(translations[value])return translations[value]
 let result=value
 const rules=[
  [/^Phòng (.+) · ChessBeats$/,'Room $1 · ChessBeats'],
  [/^Chọn biệt danh để vào phòng (.+)\.$/,'Sign in to join room $1.'],
  [/^Đang tìm đối thủ \((\d+) phút\)….*$/,'Finding an opponent ($1 min)…'],
  [/^Đang tải (\d+)%$/,'Uploading $1%'],
  [/^Quân (.+)$/,'$1 pieces'],
  [/^Review · nước (\d+)$/,'Review · move $1'],
  [/^Đã nạp (\d+) dòng lời đồng bộ\.$/,'Loaded $1 synchronized lyric lines.'],
  [/^Đã bỏ qua (\d+) file trùng trong playlist\.$/,'Skipped $1 duplicate files.'],
  [/^Lệch vị trí phát so với phòng: (\d+) ms$/,'Playhead difference from room: $1 ms'],
  [/^Độ trễ là thời gian khứ hồi tới máy chủ\. Đã kết nối lại thành công (\d+) lần trong phiên này\.$/,'Ping is the server round-trip time. Reconnected $1 times in this session.'],
  [/^Gửi biểu cảm (.+)$/,'Send reaction $1'],[/^Xóa (.+)$/,'Remove $1'],
  [/^(.+) đã vào phòng \((.+)\)\.$/,'$1 joined the room ($2).'],
  [/^(.+) đã trực tuyến trở lại\.$/,'$1 is back online.'],
  [/^(.+) đã rời phòng\.$/,'$1 left the room.'],
 ]
 for(const [pattern,replacement] of rules)if(pattern.test(result))return result.replace(pattern,replacement)
 return result
}
