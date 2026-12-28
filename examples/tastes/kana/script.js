// What does not work yet is written in Japanese characters. Touch it, and each letter turns over in 3D until you can read it.
// What works is in English. Touch it, and its letters leap out of the page.
const KANA = 'ｱｲｳｴｵｶｷｸｹｺｻｼｽｾｿﾀﾁﾂﾃﾄﾅﾆﾇﾈﾉﾊﾋﾌﾍﾎﾏﾐﾑﾒﾓﾔﾕﾖﾗﾘﾙﾚﾛﾜﾝ',
  SMALL = 'ｧｨｩｪｫｬｭｮｯ' // small ones stand in for narrow letters
const card = (l, i) => {
  const c = l.textContent,
    front = document.createElement('i'),
    back = document.createElement('i')
  front.className = 'front'
  back.className = 'back'
  front.textContent = c
  const from = /[iljtfrI]/.test(c) ? SMALL : KANA
  back.textContent = /\p{L}/u.test(c) ? from[(c.charCodeAt(0) * 7 + i * 3) % from.length] : c
  if (from === SMALL) ((back.style.fontSize = '.75em'), (back.style.alignItems = 'end'))
  l.replaceChildren(front, back)
}
let open = null
sofar.on('day', e => {
  for (const s of e.sentences) {
    if (s.scene) continue
    // The words change on the day a promise starts or stops holding. They come back as plain text.
    if (!s.el.querySelector('.letter')) sofar.split(s.el).forEach(card)
    s.el.classList.toggle('hidden', !s.works && s.el !== open)
  }
})
const deep = (el, ms) => {
  el.classList.add('deep')
  setTimeout(() => el.classList.remove('deep'), ms)
}
sofar.on('open', e => {
  if (e.depth > 1) return
  const before = open
  open = e.el
  if (before && before !== open && !sofar.sentences.find(s => s.el === before).works) before.classList.add('hidden')
  const letters = [...e.el.querySelectorAll('.letter')]
  deep(e.el, 1100 + letters.length * 9)
  if (!e.works) return e.el.classList.remove('hidden')
  letters.forEach((l, i) =>
    l.animate(
      [
        { transform: 'perspective(500px)' },
        {
          transform: `perspective(500px) translateZ(150px) rotateX(${i % 2 ? 200 : -200}deg) rotateZ(${((i * 37) % 50) - 25}deg)`,
          offset: 0.45
        },
        { transform: 'perspective(500px) rotateX(360deg)' }
      ],
      { duration: 1000, delay: i * 9, easing: 'cubic-bezier(.3, .8, .3, 1)' }
    )
  )
})
sofar.on('close', e => {
  if (e.depth === 1) {
    open = null
    if (!e.works) {
      deep(e.el, 1300)
      e.el.classList.add('hidden')
    }
  }
})
