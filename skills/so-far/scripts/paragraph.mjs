#!/usr/bin/env node
// The whole project in one paragraph, which opens in place, one layer at a time.
// Same files and same progress rules as lens.mjs.
//   paragraph.mjs <tickets.json> <story.json> [out.html] [taste.json]
import { realpathSync, writeFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { check, open, over, safeUrl, stateOn } from './lens.mjs'
import { PAGE } from './paragraph-browser.mjs'
import { data } from './paragraph-data.mjs'
import { STYLE } from './paragraph-style.mjs'
import { openTaste, plainTaste, tasteStyle, wildFiles } from './taste.mjs'
import { escHtml } from './util.mjs'
import { AFTER, BEFORE, isWild, POLICY, seal } from './wild.mjs'

export { data } from './paragraph-data.mjs'

// The empty page. paragraph-browser.mjs fills it in from D.
const HTML = title => `<main id="read">
<div id="top">
  <p id="note">AI can make mistakes.</p>
  <span id="meta-line">${title} · <span id="asof"></span></span>
</div>
<div id="p"></div>
<div id="foot">
  <div id="row">
    <p id="key"></p>
    <button id="more" class="tab" type="button" aria-controls="drawer" aria-expanded="false">More</button>
  </div>
  <p id="mine"></p>
  <div id="drawer" hidden>
    <div id="nav">
      <div id="bar"></div>
    </div>
    <div id="p-care" hidden><p id="stuck"></p><p id="risk"></p><p id="gaps"></p></div>
    <div id="p-calls" hidden></div>
    <div id="p-past" hidden>
      <p><label><b id="date"></b>.<span id="shut"></span><input id="d" type="range" min="0"></label></p>
      <div id="stops"></div>
    </div>
    <div id="p-out" hidden></div>
    <div id="p-gone" hidden></div>
  </div>
</div>
<div id="live" class="sr" aria-live="polite"></div>
</main>`

const plain = (S, L, today, taste) => {
  const title = escHtml(S.title),
    json = JSON.stringify(data(S, L, today)).replace(/</g, '\\u003c')
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="${POLICY}">
<meta name="viewport" content="width=device-width">
<title>${title}</title>
<style>@layer page{${tasteStyle(taste)}${STYLE}}</style>
</head>
<body>${BEFORE}${HTML(title)}<script>
const D=${json},CALM=${taste.motion !== 'none'};
${stateOn}
${over}
(${PAGE})()</script>${AFTER}</body></html>`
}

// A plain page is one document. A wild one is the same document in a sealed frame, with the plain page one touch away.
export function page(S, L, today, taste = {}) {
  const own = wildFiles(taste),
    clear = plainTaste(taste),
    html = plain(S, L, today, clear)
  if (!isWild(own)) return html
  if (clear !== taste) own.style.unshift(tasteStyle(taste))
  return seal(html, own, {
    title: escHtml(S.title),
    look: tasteStyle({ ...clear, fontFiles: [] }),
    links: [...new Set(L.map(t => safeUrl(t.url)).filter(Boolean))]
  })
}

if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) {
  const [a, b, out = 'paragraph.html', chosen] = process.argv.slice(2)
  if (!b) {
    console.error('paragraph.mjs <tickets.json> <story.json> [out.html] [taste.json]')
    process.exit(1)
  }
  const { list: L, story: S, day, headings } = open(a, b),
    bad = check(S, L, undefined, headings)
  if (bad.length) {
    console.error(bad.join('\n'))
    process.exit(1)
  }
  try {
    writePage(S, L, day, b, out, chosen)
    console.log(out)
  } catch (e) {
    console.error(e.message)
    process.exit(1)
  }
}

export function writePage(S, L, day, storyFile, out, chosen) {
  const taste = openTaste(storyFile, chosen)
  writeFileSync(out, page(S, L, day, taste))
  if (taste.network)
    console.error(
      `This page can use the internet${Array.isArray(taste.network) ? `: ${taste.network.join(', ')}` : ''}, because its taste says so.`
    )
  else if (Object.values(taste.imports ?? {}).some(v => /^(https?:)?\/\//.test(v)))
    console.error('Remote "imports" need "network" in taste.json. The page cannot reach them without it.')
}
