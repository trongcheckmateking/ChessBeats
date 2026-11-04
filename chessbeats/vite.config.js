import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// Khi phát triển, ứng dụng React (5173) gọi máy chủ Node (3001) qua proxy này nên trình duyệt chỉ thấy một nguồn gốc:
// không cần CORS và việc nâng cấp WebSocket cũng được chuyển tiếp.
export default defineConfig({
  plugins: [react()],
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes('/node_modules/')) return undefined
          if (id.includes('/@mui/') || id.includes('/@emotion/')) return 'mui-vendor'
          if (id.includes('/react/') || id.includes('/react-dom/') || id.includes('/scheduler/')) return 'react-vendor'
          if (id.includes('/react-router')) return 'router-vendor'
          if (id.includes('/chess.js/') || id.includes('/react-chessboard/')) return 'chess-vendor'
          return 'vendor'
        },
      },
    },
  },
  server: {
    proxy: {
      '/api': 'http://localhost:3001',
      '/library': 'http://localhost:3001',
      '/media': 'http://localhost:3001',
      '/socket.io': { target: 'http://localhost:3001', ws: true },
    },
  },
})
