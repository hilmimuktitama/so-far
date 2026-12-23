#!/usr/bin/env node
// The whole project in one paragraph. Same files and same progress rules as lens.mjs.
//   paragraph.mjs <tickets.json> <story.json> [out.html]
import { readFileSync as r, writeFileSync } from 'node:fs'
import { sentence, closed, check } from './lens.mjs'
const [a, b, out = 'paragraph.html'] = process.argv.slice(2)
if (!b) { console.error('paragraph.mjs <tickets.json> <story.json> [out.html]'); process.exit(1) }
const S = JSON.parse(r(b, 'utf8')), L = JSON.parse(r(a, 'utf8')), today = new Date().toLocaleDateString('sv')
const T = Object.fromEntries(L.map(t => [t.key, t])), shut = closed(S, T, today), bad = check(S, L)
if (bad.length) { console.error(bad.join('\n')); process.exit(1) }
const levels = d => S.sentences.map(s => sentence(s, T, S.release ?? [], d))
// One step for each day on which any sentence changed.
const every = [...new Set(L.flatMap(t => [...t.history.map(h => h[0]), t.shipped]))].filter(d => d && d <= today).sort()
const days = [...new Set([every[0], ...every.filter((d, i) => i && levels(d).join() !== levels(every[i - 1]).join()), shut, today])].filter(Boolean).sort()
const data = { start: days.indexOf(shut ?? today), shut, aside: Object.keys(S.aside ?? {}).length, frames: days.map(d => ({ d, s: levels(d) })),
  s: S.sentences.map(s => ({ t: s.text, b: s.because.map(q => q.text), k: [...new Set(s.because.flatMap(q => [...q.makes ?? [], ...q.groundwork ?? [], ...q.trouble ?? []]))].map(k => [k, T[k].title, T[k].url]) })) }
writeFileSync(out, `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${S.title.replace(/[&<]/g, c => ({ '&': '&amp;', '<': '&lt;' })[c])}</title><style>
body{font-family:system-ui,sans-serif;line-height:1.5}main{max-width:44em}#p{font-size:clamp(1.3rem,4.6vw,1.9rem);line-height:1.4;margin:0 0 1.2em}
#p span{cursor:pointer;transition:font-weight .5s,opacity .5s}#p span:hover,#p span[aria-expanded=true]{text-decoration:underline;text-decoration-thickness:2px;text-underline-offset:.2em}input{width:100%}ul{padding-left:1.2em}a{color:inherit}@media(prefers-reduced-motion:reduce){#p span{transition:none}}</style></head><body><main>
<p id="p"></p><input id="d" type="range" min="0" aria-label="Date"><p><b id="date"></b>. <span id="say"></span></p><div id="more"></div></main><script>
const D=${JSON.stringify(data).replace(/</g, '\\u003c')},$=i=>document.getElementById(i),W=[200,280,420,650,900],O=[.5,.6,.75,.9,1];let open=-1
const spans=D.s.map((s,i)=>{const e=document.createElement('span');e.textContent=s.t+'.';e.tabIndex=0;e.setAttribute('role','button');e.onclick=()=>{open=open===i?-1:i;draw()};e.onkeydown=v=>{if(v.key==='Enter'||v.key===' '){v.preventDefault();e.click()}};$('p').append(e,' ');return e})
function draw(){const f=D.frames[$('d').value];spans.forEach((e,i)=>{e.style.fontWeight=W[f.s[i]];e.style.opacity=O[f.s[i]];e.setAttribute('aria-expanded',open===i)})
$('date').textContent=new Date(f.d+'T00:00Z').toLocaleDateString('en-GB',{day:'numeric',month:'long',year:'numeric',timeZone:'UTC'})
const n=f.s.filter(x=>x===4).length;$('say').textContent=(f.d===D.shut?'The tracker says: done. ':'')+(n?n+' of '+f.s.length+' sentences are true for the people using it.':'None of it can be used yet.')+(D.aside?' '+D.aside+' more ticket'+(D.aside===1?' changes':'s change')+' none of these sentences.':'')
const m=$('more');m.replaceChildren();if(open<0)return;const s=D.s[open],p=document.createElement('p'),u=document.createElement('ul');p.textContent='Because '+s.b.join(', and ')+'. '+s.k.length+(s.k.length===1?' ticket sits':' tickets sit')+' under this sentence:';for(const[k,t,h]of s.k){const l=document.createElement('li'),a=document.createElement('a');a.href=h;a.textContent=t;l.append(a);u.append(l)}m.append(p,u)}
$('d').max=D.frames.length-1;$('d').value=D.start;$('d').oninput=draw;draw()</script></body></html>`)
console.log(out)
