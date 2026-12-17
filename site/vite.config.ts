import { defineConfig } from 'vite'
import UnoCSS from 'unocss/vite'
import { vueStatic } from 'vite-plugin-vue-static'

export default defineConfig({
  plugins: [UnoCSS(), vueStatic()],
})
