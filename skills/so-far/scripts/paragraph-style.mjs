// The only stylesheet, apart from the frame in wild.mjs.
// Every choice of taste arrives as a variable from taste.mjs. What is written out here is not up to taste.
// No text-wrap:pretty on #p or .one: a layer opens inside them and splits their text, and pretty would then wrap again the lines being read.
export const STYLE = `
html {
  scrollbar-gutter: stable;
}
body {
  font-family: var(--font);
  background: var(--paper);
  color: var(--ink);
  line-height: 1.6;
  margin: 0;
  -webkit-font-smoothing: antialiased;
}
main {
  max-width: var(--width);
  margin: 0 auto;
  padding: clamp(3.5rem, 18vh, 10rem) 1.25rem 4rem;
}
#top {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 0.4rem 1rem;
  flex-wrap: wrap;
  margin: 0 0 1.6rem;
}
#note {
  margin: 0;
  font-size: 0.75rem;
  opacity: var(--note);
}
#note:hover {
  opacity: 0.75;
}
#p {
  font-size: calc(var(--size) / 1.65 * clamp(1.35rem, 1.1rem + 1.15vw, 1.65rem));
  line-height: var(--line);
  letter-spacing: var(--tracking);
}
.ask {
  cursor: pointer;
  border-radius: 3px;
  font-weight: var(--light);
  color: color-mix(in srgb, currentColor var(--not-yet), transparent);
  transition:
    opacity 0.26s ease-out,
    text-decoration-color 0.1s;
  text-decoration: underline transparent 1px;
  text-underline-offset: 0.24em;
}
.ask.on {
  font-weight: var(--bold);
  color: inherit;
}
em {
  font-weight: var(--light);
  color: color-mix(in srgb, currentColor var(--not-yet), transparent);
  transition: opacity 0.26s ease-out;
}
.join {
  font-weight: var(--light);
  color: color-mix(in srgb, currentColor var(--not-yet), transparent);
  transition: opacity 0.26s ease-out;
}
.quiet {
  opacity: 0.42;
}
@media (hover: hover) {
  .ask:hover {
    text-decoration-color: color-mix(in srgb, currentColor 45%, transparent);
  }
  .quiet:hover {
    opacity: 0.85;
    transition-duration: 0.14s, 0.1s;
  }
}
.stop,
.ask.stop {
  color: var(--stop);
}
.care,
.ask.care {
  color: var(--care);
}
.ask.stop {
  text-decoration: underline dashed 1px color-mix(in srgb, currentColor 45%, transparent);
}
.ask.care {
  text-decoration: underline dotted 1px color-mix(in srgb, currentColor 45%, transparent);
}
.tag {
  font-weight: 500;
}
.ask:focus-visible,
.tab:focus-visible {
  outline: 2px solid color-mix(in srgb, currentColor 55%, transparent);
  outline-offset: 3px;
  opacity: 1;
}
.one,
.two,
.three {
  letter-spacing: 0;
}
.two,
.three {
  text-wrap: pretty;
}
.one {
  font-size: 1.125rem;
  line-height: 1.65;
  padding: 0.7rem 0 1.1rem 1.35rem;
}
.two {
  font-size: 1rem;
  line-height: 1.65;
  padding: 0.45rem 0 0.8rem 1.35rem;
}
.two p,
.three p {
  margin: 0 0 0.5rem;
}
.three {
  font-size: 0.9rem;
  line-height: 1.55;
  padding: 0.5rem 0 0.2rem;
}
.three .label,
#drawer .label {
  opacity: 0.65;
  margin: 0.7rem 0 0.2rem;
  font-size: 0.85rem;
}
.three a {
  text-decoration-color: color-mix(in srgb, currentColor 20%, transparent);
}
.three a:hover,
.three a:focus-visible {
  text-decoration-color: currentColor;
}
.three ul,
#drawer ul {
  list-style: none;
  margin: 0;
  padding: 0;
}
.three li,
#drawer li {
  margin: 0.3rem 0;
}
.three small {
  opacity: 0.7;
  font-size: 1em;
}
.work,
.go {
  font-weight: 400;
  text-decoration-color: color-mix(in srgb, currentColor 25%, transparent);
}
.aside {
  opacity: 0.75;
  font-size: 0.95em;
  margin: 0.6rem 0 0;
}
a {
  color: inherit;
  text-decoration: underline 1px color-mix(in srgb, currentColor 35%, transparent);
  text-underline-offset: 0.22em;
}
a:hover {
  text-decoration-color: currentColor;
}
#foot {
  margin-top: 2.2rem;
  transition: opacity 0.26s ease-out;
}
#foot.back:not(:hover):not(:focus-within) {
  opacity: 0.3;
}
#row {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 1rem;
  flex-wrap: wrap;
}
#key {
  margin: 0;
  font-size: 0.85rem;
  color: color-mix(in srgb, currentColor calc(var(--key) * 100%), transparent);
}
#key b {
  font-weight: var(--bold);
}
#key i {
  font-style: normal;
  font-weight: var(--light);
}
#key .sample {
  cursor: auto;
}
#more {
  opacity: 0.48;
}
#more:hover,
#more:focus-visible,
#more.active {
  opacity: 0.9;
}
#drawer {
  margin-top: 1.15rem;
  padding-top: 1rem;
  border-top: 1px solid color-mix(in srgb, currentColor 10%, transparent);
  font-size: 0.88rem;
}
#nav {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 0.75rem;
  flex-wrap: wrap;
  margin-bottom: 0.75rem;
}
#bar {
  display: flex;
  flex-wrap: wrap;
  gap: 0.25rem 0.9rem;
}
#meta-line {
  font-size: 0.75rem;
  opacity: var(--note);
}
.tab {
  background: none;
  border: 0;
  padding: 0;
  font: inherit;
  font-size: 0.82rem;
  color: inherit;
  cursor: pointer;
  opacity: 0.55;
  text-decoration: underline transparent 1px;
  text-underline-offset: 0.24em;
  transition: text-decoration-color 0.1s;
}
.tab:hover,
.tab.active {
  opacity: 1;
  text-decoration-color: color-mix(in srgb, currentColor 45%, transparent);
}
.tab[hidden] {
  display: none;
}
#drawer p {
  margin: 0.35rem 0;
}
#drawer p:empty {
  display: none;
}
#mine {
  margin: 0.6rem 0 0;
  font-size: 0.88rem;
}
#mine:empty {
  display: none;
}
.doubt {
  text-decoration-color: color-mix(in srgb, currentColor 45%, transparent);
}
.doubted {
  color: var(--stop);
}
#stops {
  display: flex;
  flex-wrap: wrap;
  gap: 0.3rem 0.85rem;
  margin-top: 0.45rem;
}
input {
  width: 100%;
  margin-top: 0.4rem;
  accent-color: currentColor;
}
.sr {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
}
@media (max-width: 30rem) {
  .one,
  .two {
    padding-left: 0.9rem;
  }
}
#back,
#front {
  position: fixed;
  inset: 0;
  width: 100%;
  height: 100%;
  pointer-events: none;
}
#back {
  z-index: -1;
}
#front {
  z-index: 2;
}
.word {
  display: inline-block;
  white-space: nowrap;
}
.letter {
  display: inline-block;
  position: relative;
}
.wild #note {
  visibility: hidden;
}
.wild #read {
  position: relative;
  z-index: 0;
}
.wild body {
  overflow-x: clip;
}
.wild #read::before {
  content: "";
  position: absolute;
  z-index: -1;
  inset: calc(clamp(3.5rem, 18vh, 10rem) - 3rem) max(-2rem, (100% - 100vw)/2) 1rem;
  border-radius: 2rem;
  filter: blur(0.6rem);
  background: color-mix(in srgb, var(--paper) var(--veil), transparent);
}
@media (prefers-reduced-motion: reduce) {
  * {
    transition: none !important;
  }
}
@media print {
  body {
    background: #fff;
    color: #000;
  }
  main {
    padding: 1.5rem 0;
  }
  #more,
  #bar,
  #p-calls,
  #p-past,
  #p-out,
  #back,
  #front {
    display: none !important;
  }
  #p-care,
  #p-gone {
    display: block !important;
  }
  #p-care:empty,
  #p-gone:empty {
    display: none !important;
  }
  #drawer {
    display: block !important;
    border: 0;
    margin-top: 0.75rem;
    padding: 0;
  }
  #nav {
    margin: 0;
  }
  #meta-line {
    opacity: 0.75;
  }
  #foot {
    opacity: 1 !important;
  }
}
`
