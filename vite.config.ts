import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'

export default defineConfig({
  plugins: [vue()],
  // 用相对路径打包：部署到 GitHub Pages 的 /tessera-canvas/ 子路径下也能找到 js 和 css
  base: './',
})
