// Tiny synthesized sound effects (Web Audio) - no audio files needed.
let ctx = null
let muted = localStorage.getItem('chessbeats_sfx_muted') === '1'

export const isMuted = () => muted
export function setMuted(value) {
  muted = value
  localStorage.setItem('chessbeats_sfx_muted', value ? '1' : '0')
}

function tone({ freq, dur = 0.08, type = 'sine', gain = 0.12, slideTo, delay = 0 }) {
  if (muted) return
  try {
    ctx ||= new (window.AudioContext || window.webkitAudioContext)()
    if (ctx.state === 'suspended') ctx.resume()
    const t = ctx.currentTime + delay
    const osc = ctx.createOscillator()
    const g = ctx.createGain()
    osc.type = type
    osc.frequency.setValueAtTime(freq, t)
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur)
    g.gain.setValueAtTime(gain, t)
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
    osc.connect(g).connect(ctx.destination)
    osc.start(t)
    osc.stop(t + dur + 0.02)
  } catch { /* audio not available */ }
}

export function playSfx(kind) {
  switch (kind) {
    case 'move': tone({ freq: 220, slideTo: 110, dur: 0.07, type: 'triangle', gain: 0.2 }); break
    case 'capture': tone({ freq: 180, slideTo: 70, dur: 0.12, type: 'square', gain: 0.1 }); tone({ freq: 320, slideTo: 120, dur: 0.06, type: 'triangle', gain: 0.18 }); break
    case 'check': tone({ freq: 660, dur: 0.09, gain: 0.1 }); tone({ freq: 880, dur: 0.12, gain: 0.1, delay: 0.09 }); break
    case 'end': [523, 659, 784, 1046].forEach((f, i) => tone({ freq: f, dur: 0.22, gain: 0.1, delay: i * 0.11 })); break
    case 'react': tone({ freq: 700, slideTo: 1100, dur: 0.1, gain: 0.06 }); break
    default: break
  }
}
