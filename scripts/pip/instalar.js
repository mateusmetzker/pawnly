// Leva a arte gerada (webp/ e icones/) para a web, o app e os ícones.
// node instalar.js [pasta de origem]   (padrão: esta; precisa do Playwright com Chromium)
const fs = require('fs')
const path = require('path')
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright')

const source = path.resolve(process.argv[2] || __dirname)
const root = path.resolve(__dirname, '..', '..')
const web = path.join(root, 'apps/web')
const res = path.join(root, 'apps/mobile/android/app/src/main/res')
const EBANO = '#241a2b'

for (const target of [path.join(web, 'src/ui/Pip/img'), path.join(root, 'apps/mobile/assets/pip')]) {
  fs.mkdirSync(target, { recursive: true })
  for (const name of fs.readdirSync(path.join(source, 'webp'))) {
    fs.copyFileSync(path.join(source, 'webp', name), path.join(target, name))
  }
}
for (const name of fs.readdirSync(path.join(source, 'icones'))) {
  fs.copyFileSync(path.join(source, 'icones', name), path.join(web, 'public/icons', name))
}

const uri = (file, type) => `data:${type};base64,${fs.readFileSync(file).toString('base64')}`

;(async () => {
  const browser = await chromium.launch()
  const page = await browser.newPage()
  const layers = ['base', 'olhos-feliz', 'rosto-feliz'].map((n) => uri(path.join(source, 'webp', `${n}.webp`), 'image/webp'))
  const icon = uri(path.join(source, 'icones/pawnly-192.png'), 'image/png')
  const full = uri(path.join(source, 'icones/pawnly-maskable-512.png'), 'image/png')
  // `height` é a altura do quadro do Pip em relação ao lado; sem ela, redimensiona a imagem pronta.
  const draw = (srcs, size, height) =>
    page.evaluate(
      async ({ srcs, size, height }) => {
        const images = await Promise.all(
          srcs.map((src) => new Promise((ok) => { const i = new Image(); i.onload = () => ok(i); i.src = src })),
        )
        const canvas = document.createElement('canvas')
        canvas.width = canvas.height = size
        const context = canvas.getContext('2d')
        context.imageSmoothingQuality = 'high'
        const h = height ? size * height : size
        const w = height ? (h * 120) / 156 : size
        for (const i of images) context.drawImage(i, (size - w) / 2, (size - h) / 2 - (height ? h * 0.02 : 0), w, h)
        return canvas.toDataURL('image/png').split(',')[1]
      },
      { srcs, size, height },
    )
  const save = (file, data) => {
    fs.mkdirSync(path.dirname(file), { recursive: true })
    fs.writeFileSync(file, Buffer.from(data, 'base64'))
  }

  for (const [density, size] of [['mdpi', 48], ['hdpi', 72], ['xhdpi', 96], ['xxhdpi', 144], ['xxxhdpi', 192]]) {
    save(path.join(res, `mipmap-${density}/ic_launcher.png`), await draw([icon], size))
    // Ícone adaptativo: 108dp, com o Pip dentro da área segura.
    save(path.join(res, `mipmap-${density}/ic_launcher_foreground.png`), await draw(layers, (size * 108) / 48, 0.64))
  }
  save(path.join(web, 'public/apple-touch-icon.png'), await draw([full], 180))
  const small = await draw([icon], 64)
  fs.writeFileSync(
    path.join(web, 'public/favicon.svg'),
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><image href="data:image/png;base64,${small}" width="64" height="64"/></svg>\n`,
  )
  // ICO com um PNG de 32 px dentro.
  const png = Buffer.from(await draw([icon], 32), 'base64')
  const head = Buffer.alloc(22)
  head.writeUInt16LE(1, 2)
  head.writeUInt16LE(1, 4)
  head.writeUInt8(32, 6)
  head.writeUInt8(32, 7)
  head.writeUInt16LE(1, 10)
  head.writeUInt16LE(32, 12)
  head.writeUInt32LE(png.length, 14)
  head.writeUInt32LE(22, 18)
  fs.writeFileSync(path.join(web, 'public/favicon.ico'), Buffer.concat([head, png]))

  fs.mkdirSync(path.join(res, 'mipmap-anydpi-v26'), { recursive: true })
  fs.writeFileSync(
    path.join(res, 'mipmap-anydpi-v26/ic_launcher.xml'),
    `<?xml version="1.0" encoding="utf-8"?>
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background android:drawable="@color/ic_launcher_background"/>
    <foreground android:drawable="@mipmap/ic_launcher_foreground"/>
</adaptive-icon>
`,
  )
  fs.writeFileSync(
    path.join(res, 'values/ic_launcher.xml'),
    `<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">${EBANO}</color>\n</resources>\n`,
  )
  await browser.close()
})()
