// Draw the image a shared link shows, from the site's own fonts, colours and
// headline, so it can be regenerated whenever the page changes.
//
// Run: npm run share-image

import { readFileSync, writeFileSync } from 'node:fs'
import { chromium } from '@playwright/test'

const OUT = 'demo/public/og.png'
const font = (file) =>
  `url(data:font/woff2;base64,${readFileSync(`demo/public/fonts/${file}`).toString('base64')})`
const mark = readFileSync('demo/public/favicon.svg', 'utf8')

const cube = (x) => `
  <g transform="translate(${x} 0)">
    <path d="M0 -62 54 -31 0 0 -54 -31Z" fill="#d8ff53"/>
    <path d="M-54 -31 0 0V62L-54 31Z" fill="#86a12f"/>
    <path d="M54 -31 0 0V62L54 31Z" fill="#b4d545"/>
    <path d="M0 62V104H${-x}V130" fill="none" stroke="#4a514a" stroke-width="2"/>
  </g>`

const html = `<!doctype html><meta charset="utf-8"><style>
  @font-face{font-family:Archivo;src:${font('archivo-var.woff2')};font-weight:400 800}
  @font-face{font-family:Atkinson;src:${font('atkinson-next-var.woff2')};font-weight:300 800}
  @font-face{font-family:Commit;src:${font('commit-mono-600.woff2')};font-weight:600}
  *{box-sizing:border-box;margin:0}
  body{width:1200px;height:630px;padding:64px 72px;display:grid;grid-template:auto 1fr auto/1fr 400px;
    column-gap:56px;color:#f3f5ee;background:#0b0d0c;font-family:Atkinson}
  .brand{display:flex;align-items:center;gap:14px;font:600 26px Commit;letter-spacing:-.03em}
  .brand svg{width:40px;height:40px}.brand b,em{color:#d8ff53;font-style:normal}
  h1{align-self:center;font:600 76px/1 Archivo;letter-spacing:-.03em}em{font-weight:800}
  .art{align-self:center;width:400px}
  .art text{font:600 22px Atkinson;fill:#10150a;text-anchor:middle}
  footer{grid-column:1/-1;display:flex;justify-content:space-between;padding-top:24px;
    border-top:1px solid #2a2f2b;font-size:26px;color:#c3cac2}
</style>
<div class="brand">${mark}<span>dispose<b>guard</b></span></div><span></span>
<h1>Stop 3D websites filling up <em>graphics memory.</em></h1>
<svg class="art" viewBox="-200 -70 400 270">${[-136, 0, 136].map(cube).join('')}
  <rect x="-116" y="130" width="232" height="56" fill="#d8ff53"/><text x="0" y="166">One shared model</text></svg>
<footer><span>Try it in your browser</span><span>Built by Oskaras Margevicius</span></footer>`

const browser = await chromium.launch()
const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 })
await page.setContent(html)
await page.evaluate(() => document.fonts.ready)
const png = await page.screenshot()
writeFileSync(OUT, png)
console.log(`${OUT} ${png.length} bytes`)
await browser.close()
