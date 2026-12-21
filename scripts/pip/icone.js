// ícones do app (mesmos nomes de apps/web/public/icons): o Pip sobre o ébano
const fs = require('fs'), path = require('path')
module.exports = async (browser, dir) => {
  const src = n => 'data:image/webp;base64,' + fs.readFileSync(path.join(dir, 'webp', n + '.webp')).toString('base64')
  const page = await browser.newPage()
  fs.mkdirSync(path.join(dir, 'icones'), { recursive: true })
  for (const [name, size, maskable] of [['pawnly-192', 192], ['pawnly-512', 512], ['pawnly-maskable-512', 512, true]]) {
    const url = await page.evaluate(async ({ srcs, size, maskable }) => {
      const imgs = await Promise.all(srcs.map(s => new Promise(ok => { const i = new Image(); i.onload = () => ok(i); i.src = s })))
      const c = document.createElement('canvas'); c.width = c.height = size
      const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'
      x.fillStyle = '#241a2b'; x.beginPath(); x.roundRect(0, 0, size, size, maskable ? 0 : size * .22); x.fill()
      const h = size * (maskable ? .84 : 1.04), w = h * 120 / 156
      for (const i of imgs) x.drawImage(i, (size - w) / 2, (size - h) / 2 - h * .02, w, h)
      return c.toDataURL('image/png')
    }, { srcs: ['base', 'olhos-feliz', 'rosto-feliz'].map(src), size, maskable })
    fs.writeFileSync(path.join(dir, 'icones', name + '.png'), Buffer.from(url.split(',')[1], 'base64'))
  }
  await page.close()
}
