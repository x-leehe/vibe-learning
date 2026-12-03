import { createConfig } from './rspack.config'

// vibe-learning：由本机 serve.mjs 同源托管，API 地址留空 → 运行时用 window.location.origin
export default createConfig({ apiOrigin: '' })
