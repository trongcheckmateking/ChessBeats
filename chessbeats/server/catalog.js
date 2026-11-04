import path from 'node:path'
import { fileURLToPath } from 'node:url'
const directory = path.join(path.dirname(fileURLToPath(import.meta.url)), 'library')
export const catalog = [
 ['quiet-gambit','Quiet Gambit','Êm dịu · 72 BPM'],
 ['night-knight','Night Knight','Đêm muộn · 80 BPM'],
 ['soft-rook','Soft Rook','Chậm rãi · 64 BPM'],
 ['morning-pawn','Morning Pawn','Nhẹ nhàng · 88 BPM'],
].map(([id,title,mood]) => ({ id, title, mood, artist:'ChessBeats Originals', duration:32, url:`/library/${id}.wav`, filePath:path.join(directory,`${id}.wav`) }))
export const publicCatalog = () => catalog.map(({filePath,...track}) => track)
