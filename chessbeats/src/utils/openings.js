const THEME_KEY = 'chessbeats-board-theme'

export const BOARD_THEMES = {
  classic: { id: 'classic', label: 'Classic Green', light: '#EEEED2', dark: '#769656' },
  wood: { id: 'wood', label: 'Warm Wood', light: '#F0D9B5', dark: '#B58863' },
  ocean: { id: 'ocean', label: 'Ocean Blue', light: '#DEE3E6', dark: '#6B8EAE' },
  mint: {id:'mint',label:'Jade',light:'#e2f2e5',dark:'#40867b'},
  slate: {id:'slate',label:'Slate',light:'#e8e8e2',dark:'#818999'},
  plum: { id: 'plum', label: 'Soft Plum', light: '#E8DFF5', dark: '#9277B5' },
}

const OPENINGS = [
  ['A00', 'Polish Opening', 'b4'],
  ['A00', 'Sokolsky Opening', 'b4 a5'],
  ['A01', 'Nimzowitsch-Larsen Attack', 'b3'],
  ['A02', "Bird's Opening", 'f4'],
  ['A02', "Bird's Opening: From Gambit", 'f4 e5'],
  ['A04', 'Réti Opening', 'Nf3'],
  ['A10', 'English Opening', 'c4'],
  ['A11', 'English Opening: Caro-Kann Formation', 'c4 c6'],
  ['A12', 'Réti Opening: Anglo-Slav Variation', 'Nf3 d5 c4 c6'],
  ['A25', 'English Opening: Symmetrical Variation', 'c4 c5 Nc3 Nc6'],
  ['A40', 'Englund Gambit', 'd4 e5'],
  ['A45', 'Indian Game', 'd4 Nf6'],
  ['A45', 'Trompowsky Attack', 'd4 Nf6 Bg5'],
  ['A46', 'London System', 'd4 Nf6 Nf3 e6 Bf4'],
  ['A50', "Queen's Indian Defense", 'd4 Nf6 c4 e6 Nf3 b6'],
  ['A56', 'Benoni Defense', 'd4 Nf6 c4 c5'],
  ['A80', 'Dutch Defense', 'd4 f5'],
  ['A80', 'Stonewall Attack', 'd4 f5 e3 Nf6 Bd3'],
  ['B00', 'Nimzowitsch Defense', 'e4 Nc6'],
  ['B00', 'Owen Defense', 'e4 b6'],
  ['B01', 'Scandinavian Defense', 'e4 d5'],
  ['B02', 'Alekhine Defense', 'e4 Nf6'],
  ['B02', 'Alekhine Defense: Two Pawns Attack', 'e4 Nf6 e5 Nd5 c4'],
  ['B06', 'Modern Defense', 'e4 g6'],
  ['B07', 'Pirc Defense', 'e4 d6 d4 Nf6 Nc3 g6'],
  ['B10', 'Caro-Kann Defense', 'e4 c6'],
  ['B12', 'Caro-Kann Defense: Advance Variation', 'e4 c6 d4 d5 e5'],
  ['B15', 'Caro-Kann Defense: Exchange Variation', 'e4 c6 d4 d5 exd5 cxd5'],
  ['B20', 'Sicilian Defense', 'e4 c5'],
  ['B22', 'Sicilian Defense: Alapin Variation', 'e4 c5 c3'],
  ['B20', 'Smith-Morra Gambit', 'e4 c5 d4 cxd4 c3'],
  ['B30', 'Sicilian Defense: Rossolimo Variation', 'e4 c5 Nf3 Nc6 Bb5'],
  ['B27', 'Hyperaccelerated Dragon', 'e4 c5 Nf3 g6'],
  ['B33', 'Sicilian Defense: Sveshnikov Variation', 'e4 c5 Nf3 Nc6 d4 cxd4 Nxd4 Nf6 Nc3 e5'],
  ['B50', 'Sicilian Defense: Open Variation', 'e4 c5 Nf3 d6 d4 cxd4 Nxd4'],
  ['B70', 'Sicilian Defense: Dragon Variation', 'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 g6'],
  ['B90', 'Sicilian Defense: Najdorf Variation', 'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6'],
  ['C00', 'French Defense', 'e4 e6'],
  ['C01', 'French Defense: Exchange Variation', 'e4 e6 d4 d5 exd5 exd5'],
  ['C02', 'French Defense: Advance Variation', 'e4 e6 d4 d5 e5'],
  ['C03', 'French Defense: Tarrasch Variation', 'e4 e6 d4 d5 Nd2'],
  ['C20', "King's Pawn Game", 'e4 e5'],
  ['C20', "King's Gambit", 'e4 e5 f4'],
  ['C23', 'Bishop Opening', 'e4 e5 Bc4'],
  ['C25', 'Vienna Game', 'e4 e5 Nc3'],
  ['C30', "King's Gambit Accepted", 'e4 e5 f4 exf4'],
  ['C40', 'Latvian Gambit', 'e4 e5 Nf3 f5'],
  ['C42', 'Petrov Defense', 'e4 e5 Nf3 Nf6'],
  ['C44', 'Scotch Game', 'e4 e5 Nf3 Nc6 d4'],
  ['C44', "Danish Gambit", 'e4 e5 Nf3 Nc6 d4 exd4 c3'],
  ['C45', 'Scotch Game', 'e4 e5 Nf3 Nc6 d4 exd4 Nxd4'],
  ['C50', 'Italian Game', 'e4 e5 Nf3 Nc6 Bc4'],
  ['C50', "Giuoco Piano", 'e4 e5 Nf3 Nc6 Bc4 Bc5'],
  ['C51', 'Evans Gambit', 'e4 e5 Nf3 Nc6 Bc4 Bc5 b4'],
  ['C54', 'Italian Game: Two Knights Defense', 'e4 e5 Nf3 Nc6 Bc4 Nf6'],
  ['C60', 'Ruy Lopez', 'e4 e5 Nf3 Nc6 Bb5'],
  ['C65', 'Ruy Lopez: Berlin Defense', 'e4 e5 Nf3 Nc6 Bb5 Nf6'],
  ['C68', 'Ruy Lopez: Exchange Variation', 'e4 e5 Nf3 Nc6 Bb5 a6 Bxc6'],
  ['D00', 'Queen Pawn Game', 'd4 d5'],
  ['D06', "Queen's Gambit", 'd4 d5 c4'],
  ['D10', 'Slav Defense', 'd4 d5 c4 c6'],
  ['D20', "Queen's Gambit Accepted", 'd4 d5 c4 dxc4'],
  ['D30', "Queen's Gambit Declined", 'd4 d5 c4 e6'],
  ['D31', "Queen's Gambit Declined: Semi-Slav", 'd4 d5 c4 e6 Nc3 c6'],
  ['D32', "Queen's Gambit Declined: Tarrasch", 'd4 d5 c4 e6 Nc3 c5'],
  ['D37', "Queen's Gambit Declined: 4.Nf3", 'd4 d5 c4 e6 Nc3 Nf6 Nf3'],
  ['E20', 'Nimzo-Indian Defense', 'd4 Nf6 c4 e6 Nc3 Bb4'],
  ['E60', "King's Indian Defense", 'd4 Nf6 c4 g6 Nc3 Bg7'],
  ['E60', "King's Indian Attack", 'Nf3 d5 g3'],
  ['E00', 'Catalan Opening', 'd4 Nf6 c4 e6 g3'],
  ['A00', 'Grob Opening', 'g4'],
]

function normalizeSan(move) {
  return String(move).replace(/[+#?!]+$/g, '').replace(/^0-0-0$/, 'O-O-O').replace(/^0-0$/, 'O-O')
}

export function detectOpening(moves) {
  if (!Array.isArray(moves) || moves.length < 2) return null
  const actual = moves.map(normalizeSan)
  let best = null
  for (const [code, name, line] of OPENINGS) {
    const expected = line.split(' ').map(normalizeSan)
    if (expected.length <= actual.length && expected.every((move, i) => actual[i] === move) && (!best || expected.length > best.length)) {
      best = { code, name, length: expected.length }
    }
  }
  if (!best) return null
  return { code: best.code, name: best.name }
}

export function readBoardTheme() {
  try {
    const id = localStorage.getItem(THEME_KEY)
    return Object.hasOwn(BOARD_THEMES, id) ? id : 'classic'
  } catch {
    return 'classic'
  }
}

export function writeBoardTheme(id) {
  if (!Object.hasOwn(BOARD_THEMES, id)) return false
  try {
    localStorage.setItem(THEME_KEY, id)
    return true
  } catch {
    return false
  }
}
