// monta folha.png empilhando as camadas como o componente faria
const fs = require('fs'), path = require('path')
module.exports = async (browser, dir) => {
  const img = n => { const f = path.join(dir, 'webp', n + '.webp'); return fs.existsSync(f) ? `<img src="data:image/webp;base64,${fs.readFileSync(f).toString('base64')}">` : '' }
  const meta = JSON.parse(fs.readFileSync(path.join(dir, 'meta.json')))
  const STAGES = ['peao','cachecol','oculos','chapeu','capa','dama']
  const MOODS = ['feliz','pensando','errou','vitoria','sono','piscando']
  const pip = (mood, stage = 0, w = 150) => {
    const busy = stage > 2 && (mood === 'vitoria' || mood === 'sono')
    const s = STAGES[stage]
    const layers = ['sombra', stage === 4 ? 'fase-capa-atras' : '', 'base', 'olhos-' + mood, 'rosto-' + mood, stage && stage !== 4 && !busy ? 'fase-' + s : ''].filter(Boolean)
    return `<span class="p" style="width:${w}px;height:${w*156/120}px">${layers.map(img).join('')}</span>`
  }
  const aula = (cls) => {
    const arm = (x, deg) => `<img class="arm" style="left:${(x + meta.arm.x)/120*100}%;top:${(80 + meta.arm.y + 24)/156*100}%;width:${meta.arm.w/120*100}%;height:auto;transform-origin:${-meta.arm.x/meta.arm.w*100}% 50%;transform:rotate(${deg}deg)" ${img('aula-braco').slice(5)}`
    return `<span class="p" style="width:150px;height:195px">${img('sombra')}${img('aula-corpo')}${img('aula-cabeca')}${img('aula-olhos')}${cls.boca}${img('aula-gola')}${cls.coroa ? img('aula-coroa') : ''}${cls.braco != null ? arm(cls.x, cls.braco) : ''}</span>`
  }
  const boca = ry => `<svg viewBox="0 -24 120 156"><ellipse cx="${meta.mouth[0]}" cy="${meta.mouth[1]}" rx="4.6" ry="${ry}" fill="#241a2b"/></svg>`
  const cell = (html, label) => `<figure>${html}<figcaption>${label}</figcaption></figure>`
  const icone = w => `<img width="${w}" height="${w}" src="data:image/png;base64,${fs.readFileSync(path.join(dir, 'icones', 'pawnly-512.png')).toString('base64')}">`
  const block = cls => `<section class="${cls}">
    <h2>Expressões</h2><div class="row">${MOODS.map(m => cell(pip(m), m)).join('')}</div>
    <h2>Fases</h2><div class="row">${STAGES.map((s, i) => cell(pip('feliz', i), s)).join('')}</div>
    <h2>Aula</h2><div class="row">${cell(aula({ boca: boca(1.2) }), 'parado')}${cell(aula({ boca: boca(4.5) }), 'falando')}${cell(aula({ boca: boca(1.2), x: 44, braco: 205 }), 'aponta')}${cell(aula({ boca: boca(2.5), x: 76, braco: -50 }), 'aceno')}${cell(aula({ boca: boca(4), coroa: 1 }), 'festa')}</div>
    <h2>Ícone</h2><div class="row end">${[192,96,48,32].map(icone).join('')}</div>
    <h2>Tamanhos: 32, 48, 64, 96 px</h2><div class="row end">${[32,48,64,96].map(w => cell(pip('feliz', 0, w), w)).join('')}${MOODS.map(m => cell(pip(m, 0, 32), '32')).join('')}${STAGES.map((s,i) => cell(pip('feliz', i, 32), '32')).join('')}</div></section>`
  const page = await browser.newPage({ viewport: { width: 1100, height: 800 } })
  await page.setContent(`<!doctype html><meta charset=utf-8><style>body{margin:0;font:600 13px system-ui}section{padding:20px 30px}
    .light{background:#f7f1e5;color:#241a2b}.night{background:#17111c;color:#f6eee0}h2{margin:6px 0 0;font-size:16px}
    .row{display:flex;flex-wrap:wrap;gap:14px}.end{align-items:flex-end;gap:8px}figure{margin:0;text-align:center}
    .p{display:block;position:relative;margin:auto}.p>img,.p>svg{position:absolute;inset:0;width:100%;height:100%}.p>img.arm{inset:auto}</style>${block('light')}${block('night')}`)
  await page.screenshot({ path: path.join(dir, 'folha.png'), fullPage: true })
  await page.close()
}
