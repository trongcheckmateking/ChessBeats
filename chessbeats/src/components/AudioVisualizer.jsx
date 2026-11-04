import { useEffect, useRef } from 'react'

export default function AudioVisualizer({ analyserRef, playing }) {
  const canvasRef = useRef(null)

  useEffect(() => {
    const canvas = canvasRef.current
    const ctx = canvas?.getContext('2d')
    if (!ctx) return undefined
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')
    const data = new Uint8Array(64)
    const bars = 32
    let frame = 0
    let lastDraw = -Infinity
    let width = 0
    let height = 0
    let gradient

    const paint = (time = 0) => {
      ctx.clearRect(0, 0, width, height)
      if (!width || !height) return
      const analyser = analyserRef.current
      if (playing && analyser) analyser.getByteFrequencyData(data)
      ctx.fillStyle = gradient
      const barWidth = Math.max(1, (width - 3 * (bars - 1)) / bars)
      for (let i = 0; i < bars; i++) {
        const value = playing && analyser
          ? Math.min(1, data[Math.floor(Math.pow(i / bars, 1.7) * 36)] / 255 * 1.25 + 0.04)
          : 0.06 + (playing ? 0.12 : 0.02) * (1 + Math.sin(time / 420 + i * 0.7))
        const barHeight = Math.max(3, value * height)
        ctx.beginPath()
        ctx.roundRect(i * (barWidth + 3), height - barHeight, barWidth, barHeight, 3)
        ctx.fill()
      }
    }
    const animate = time => {
      if (time - lastDraw >= 1000 / 30) {
        paint(time)
        lastDraw = time
      }
      frame = requestAnimationFrame(animate)
    }
    const restart = () => {
      cancelAnimationFrame(frame)
      paint()
      // Dừng vẽ liên tục khi tạm dừng nhạc hoặc tab bị ẩn.
      if (playing && !document.hidden && !reducedMotion.matches) frame = requestAnimationFrame(animate)
    }
    const resize = () => {
      width = canvas.clientWidth
      height = canvas.clientHeight
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      canvas.width = Math.round(width * dpr)
      canvas.height = Math.round(height * dpr)
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      gradient = ctx.createLinearGradient(0, 0, 0, height || 1)
      gradient.addColorStop(0, '#c5e88f')
      gradient.addColorStop(1, '#4f7a2d')
      paint()
    }
    const observer = new ResizeObserver(resize)
    observer.observe(canvas)
    resize()
    restart()
    document.addEventListener('visibilitychange', restart)
    reducedMotion.addEventListener('change', restart)
    return () => {
      cancelAnimationFrame(frame)
      observer.disconnect()
      document.removeEventListener('visibilitychange', restart)
      reducedMotion.removeEventListener('change', restart)
    }
  }, [analyserRef, playing])

  return <canvas ref={canvasRef} className="visualizer" aria-hidden="true" />
}
