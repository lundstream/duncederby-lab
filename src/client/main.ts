import 'virtual:profile/tokens.css'
import '@fontsource/jersey-10/latin-400.css'
import '../profile/css/base.css'
import '../profile/css/ui.css'
import './app.css'
import { judgeCanvas } from './kit/pixels.ts'

const app = document.getElementById('app')
if (app) {
  app.className = 'page stack'
  const h1 = document.createElement('h1')
  h1.textContent = 'Dunce Derby Lab'
  app.append(h1, judgeCanvas(3))
}
