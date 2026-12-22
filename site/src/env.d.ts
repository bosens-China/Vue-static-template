/// <reference types="vite-plugin-vue-static/client" />

declare module '@vue-static-template/core/reactivity?raw' {
  const src: string
  export default src
}

declare module '@vue-static-template/core/dom?raw' {
  const src: string
  export default src
}
