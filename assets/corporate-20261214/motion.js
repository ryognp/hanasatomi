const select = selector => document.querySelector(selector)
const reduced = matchMedia('(prefers-reduced-motion: reduce)')
const pause = select('#pause')
const menu = select('#menu')
const dialog = select('dialog')
const slides = select('.slides')
const heroWindow = select('.window')
const photos = [...slides.children]
let stopped = false
let index = 0
let timer
let frame
let heroVisible = false
let heroCopyStarted = false
let heroPhotoReady = false
let firstHeroPhoto = true
let heroRequest = 0
let heroEffect
let firstHeroEffect
const paperEase = 'cubic-bezier(.38,.12,.28,1)'
const photoOpening = {duration:3200, from:'inset(0 44%)', to:'inset(0 0%)'}
const quiet = () => stopped || reduced.matches
const syncProductWindow = prepareProductWindow()
photos[0].classList.add('hero-awaiting')

for (const band of document.querySelectorAll('.band')) {
  const word = band.querySelector('.band-word')
  for (let i = 1; i < 12; i++) band.append(word.cloneNode(true))
}

function schedule() {
  syncProductWindow()
  clearTimeout(timer)
  if (heroVisible && heroPhotoReady && heroCopyStarted && !quiet() && !document.hidden && !dialog.open) {
    timer = setTimeout(() => change(1, true), 14000)
  }
}

function prepareProductWindow() {
  const section = select('.product-window')
  // The archived four-way comparison uses the original product entrances.
  if (!section || quiet()) return () => {}
  const plate = section.querySelector('.root-photos')
  const main = plate.querySelector('img')
  const heading = section.querySelector('h2')
  const timing = {duration:photoOpening.duration, easing:paperEase, fill:'both'}
  const animations = [
    main.animate([{clipPath:photoOpening.from}, {clipPath:photoOpening.to}], timing),
    heading.animate([{right:'1%', top:'0px'}, {right:'13%', top:'calc(var(--photo-height) * .04)'}], timing)
  ]
  for (const animation of animations) {
    animation.pause()
    animation.currentTime = 0
  }
  const enteredAtSection = location.hash && location.hash !== '#top'
  const restoredFromHistory = performance.getEntriesByType('navigation')[0]?.type === 'back_forward'
  const productCue = photoOpening.duration - 300
  let cueTimer
  let started = false
  let inView = false
  let decoding = false
  let ready = false
  let done = false
  const observer = new IntersectionObserver(([entry]) => {
    inView = entry.isIntersecting && entry.intersectionRatio >= .2
    if (inView && !decoding) {
      decoding = true
      main.decode().catch(() => {}).then(() => {
        ready = true
        sync()
      })
    }
    sync()
  }, {threshold:[0,.2]})
  function finish() {
    if (done) return
    done = true
    observer.disconnect()
    for (const animation of animations) animation.cancel()
  }
  function sync() {
    if (done) return
    clearTimeout(cueTimer)
    if (quiet()) { finish(); return }
    const run = inView && ready && !document.hidden && !dialog.open
    if (run && !started) {
      if (!enteredAtSection && !(restoredFromHistory && scrollY > 0)) {
        const hero = heroWindow.getBoundingClientRect()
        const heroOnScreen = hero.top < innerHeight && hero.bottom > select('header').getBoundingClientRect().bottom
        if (firstHeroPhoto && heroOnScreen) return
        if (firstHeroEffect) {
          // Wake at the cue even when the reader stops scrolling with both photos in view.
          const remaining = productCue - (firstHeroEffect.currentTime ?? 0)
          if (remaining > 0) {
            cueTimer = setTimeout(sync, remaining)
            return
          }
        }
      }
      // Both elements use this frame's clock so play() cannot defer the short overlap.
      for (const animation of animations) animation.startTime = document.timeline.currentTime
      started = true
    }
    for (const animation of animations) {
      if (run && animation.playState === 'paused') animation.play()
      if (!run && animation.playState === 'running') animation.pause()
    }
  }
  animations[0].onfinish = finish
  observer.observe(plate)
  return sync
}
async function presentHeroPhoto() {
  const request = ++heroRequest
  if (!heroVisible) return
  const photo = photos[index]
  try { await photo.decode() } catch { /* Keep the slider usable if an image fails. */ }
  if (request !== heroRequest || !heroVisible) return
  photos[0].classList.remove('hero-awaiting')
  if (!quiet() && photo.naturalWidth) {
    heroEffect = animateEntry(photo, [
      {clipPath:firstHeroPhoto ? photoOpening.from : 'inset(0 3%)', transform:firstHeroPhoto ? 'scale(1.065)' : 'scale(1.025)'},
      {clipPath:photoOpening.to, transform:'scale(1)'}
    ], firstHeroPhoto ? photoOpening.duration : 1900)
    if (firstHeroPhoto) {
      firstHeroEffect = heroEffect
      const releaseProduct = () => { firstHeroEffect = null; syncProductWindow() }
      heroEffect.finished.then(releaseProduct, releaseProduct)
    }
  }
  firstHeroPhoto = false
  heroPhotoReady = true
  schedule()
}
function change(step, automatic = false) {
  index = (index + step + photos.length) % photos.length
  slides.classList.toggle('automatic', automatic)
  slides.style.transform = 'translateX(' + (-100 * index) + '%)'
  photos.forEach((photo, i) => photo.setAttribute('aria-hidden', i !== index))
  select('#count').textContent = '0' + (index + 1) + ' / 03'
  if (step) {
    heroEffect?.cancel()
    firstHeroPhoto = false
    heroPhotoReady = false
    photos[0].classList.remove('hero-awaiting')
    presentHeroPhoto()
  }
  schedule()
}
new IntersectionObserver(([entry]) => {
  heroVisible = entry.isIntersecting
  if (heroVisible && !heroPhotoReady) presentHeroPhoto()
  schedule()
}).observe(heroWindow)
select('#prev').onclick = () => change(-1)
select('#next').onclick = () => change(1)
let swipeStart
heroWindow.onpointerdown = event => {
  if (!event.isPrimary || event.button !== 0 || event.target.closest('button')) return
  swipeStart = {id:event.pointerId, x:event.clientX, y:event.clientY}
  heroWindow.setPointerCapture(event.pointerId)
}
slides.ondragstart = event => event.preventDefault()
heroWindow.onpointerup = event => {
  if (swipeStart?.id !== event.pointerId) return
  const dx = event.clientX - swipeStart.x
  const dy = event.clientY - swipeStart.y
  swipeStart = null
  if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy)) change(dx < 0 ? 1 : -1)
}
heroWindow.onpointercancel = () => { swipeStart = null }
menu.onclick = () => {
  dialog.showModal()
  menu.setAttribute('aria-expanded', 'true')
  schedule()
}
dialog.onclose = () => {
  menu.setAttribute('aria-expanded', 'false')
  schedule()
}
dialog.onclick = event => {
  if (event.target === dialog && event.clientX < dialog.getBoundingClientRect().left) dialog.close()
}

const dishes = select('#dishes')
const scrollItems = [...document.querySelectorAll('[data-scroll], [data-scroll-children] > *')]
const unit = value => Math.min(1, Math.max(0, value))

function updateScroll() {
  syncProductWindow()
  const still = quiet()
  const viewport = innerHeight
  const pageEnd = document.documentElement.scrollHeight - scrollY
  const progress = scrollItems.map(item => {
    if (still) return 1
    const box = item.getBoundingClientRect()
    const media = item.matches('img, figure')
    // Finish within the lower part of the viewport, even on the last screen.
    const distance = Math.min(viewport * (media ? .36 : .25), pageEnd - box.top)
    return unit((viewport - box.top) / Math.max(1, distance))
  })
  scrollItems.forEach((item, index) => {
    const value = progress[index]
    if (value === 1) {
      if (item.style.getPropertyValue('--reveal')) {
        item.style.removeProperty('--reveal')
        item.classList.remove('scroll-revealing')
      }
    } else {
      const eased = (value * value * (3 - 2 * value)).toFixed(3)
      if (item.style.getPropertyValue('--reveal') !== eased) {
        item.style.setProperty('--reveal', eased)
        item.classList.add('scroll-revealing')
      }
    }
  })
  updateSequences()
}
let scrollFrame = 0
function scheduleScroll() {
  if (scrollFrame) return
  scrollFrame = requestAnimationFrame(() => {
    scrollFrame = 0
    updateScroll()
  })
}
addEventListener('scroll', scheduleScroll, {passive:true})
addEventListener('resize', scheduleScroll)
addEventListener('pageshow', scheduleScroll)
new ResizeObserver(scheduleScroll).observe(document.body)

const activeEntrances = new Set()

function animateEntry(element, frames, duration, delay = 0, options = {}) {
  const animation = element.animate(frames, {duration, delay, easing:paperEase, fill:'backwards', ...options})
  activeEntrances.add(animation)
  animation.onfinish = animation.oncancel = () => activeEntrances.delete(animation)
  return animation
}

function revealLine(line, from, duration, delay) {
  animateEntry(line, [{clipPath:from}, {clipPath:'inset(-15% -12% -15% -12%)'}], duration, delay)
}

const entrances = {
  root(el) {
    animateEntry(el, [
      {clipPath:'polygon(0 0, 0 0, -12% 100%, 0 100%)'},
      {clipPath:'polygon(0 0, 112% 0, 100% 100%, 0 100%)'}
    ], 2800)
  },
  rootDetail(el) {
    animateEntry(el, [{opacity:0, translate:'0 16px'}, {opacity:1, translate:'0 0'}], 2200)
  },
  portrait(el) {
    animateEntry(el, [
      {clipPath:'inset(17% 0 58%)', opacity:.24},
      {clipPath:'inset(0% 0 0%)', opacity:1}
    ], 3000)
  },
  cooking(el) {
    animateEntry(el, [
      {opacity:0, clipPath:'inset(5% 3%)'},
      {opacity:1, clipPath:'inset(0% 0%)'}
    ], 2600)
  },
  reading(el) {
    animateEntry(el, [{opacity:0, translate:'0 .45em'}, {opacity:1, translate:'0 0'}], 1650, Number(el.dataset.delay || 0))
  },
  harvest(el) {
    animateEntry(el, [{clipPath:'inset(0 0 100%)'}, {clipPath:'inset(0 0 0%)'}], 3000, 180)
  },
  harvestTitle(el) {
    animateEntry(el, [{clipPath:'inset(-.1em -.1em 100%)'}, {clipPath:'inset(-.1em -.1em -.1em)'}], 1650)
  },
  dish(el) {
    animateEntry(el, [{opacity:0, transform:'scale(1.055)'}, {opacity:1, transform:'scale(1)'}], 2500, 150)
  },
  caption(el) {
    animateEntry(el, [{opacity:.48, translate:'0 6px'}, {opacity:1, translate:'0 0'}], 1450)
  },
  headerPlace(el) {
    revealLine(el, 'inset(-15% 102% -15% -12%)', 2600, 160)
  },
  name(el) {
    animateEntry(el.querySelector('.name-rule'), [{transform:'scaleX(0)'}, {transform:'scaleX(1)'}], 2000)
    el.querySelectorAll('.name-letters span').forEach((letter, i) => {
      animateEntry(letter, [{transform:'translateY(.48em)',opacity:0}, {transform:'none',opacity:1}], 2100, 220 + i * 260)
    })
  },
  copy(el) {
    Array.from(el.children).forEach((line, i) => {
      revealLine(line, 'inset(-15% -12% 105% -12%)', 1900, 1080 + i * 900)
    })
  },
  place(el) {
    Array.from(el.children).forEach((line, i) => {
      revealLine(line, 'inset(-15% 104% -15% -12%)', 2350, i * 750)
    })
  },
  originHeading(el) { entrances.reading(el) },
  originBody(el) { entrances.reading(el) },
  map(el) {
    const city = el.querySelector('.kitaibaraki-area')
    animateEntry(el.querySelector('.prefecture-line'), [{strokeDashoffset:'1'}, {strokeDashoffset:'0'}], 3600, 0, {easing:'ease-in-out'})
    animateEntry(el.querySelector('.district-pen'), [{strokeDashoffset:'160'}, {strokeDashoffset:'0'}], 2500, 2300)
    animateEntry(city, [{opacity:0}, {opacity:1}], 740, 320)
    animateEntry(city, [
      {fillOpacity:.44, filter:'drop-shadow(0 0 0px #e3c889)'},
      {fillOpacity:.92, filter:'drop-shadow(0 0 3px #e3c889)'},
      {fillOpacity:.44, filter:'drop-shadow(0 0 0px #e3c889)'}
    ], 3100, 1060, {iterations:2, easing:'ease-in-out'})
  },
  workers(el) {
    animateEntry(el, [
      {clipPath:'polygon(0 0, 0 0, -12% 100%, 0 100%)'},
      {clipPath:'polygon(0 0, 112% 0, 100% 100%, 0 100%)'}
    ], 2450)
  },
  field(el) {
    animateEntry(el, [
      {clipPath:'inset(95% 0 0)', transform:'translateY(12px)', opacity:0},
      {clipPath:'inset(0)', transform:'none', opacity:1}
    ], 2250)
  }
}

// Each sequence has its own clock. Only content in the reading area can take a turn.
const stackedField = matchMedia('(max-width:560px)')
const productSteps = select('[data-entrance="root"]') ? ['root', 'rootDetail'] : []
const originSteps = ['place', 'map', 'originHeading', 'originBody']
const sequenceElements = new Map([...productSteps, ...originSteps, 'workers', 'field'].map(name =>
  [name, select('[data-entrance="' + name + '"]')]))
const productClock = {next:0}
const originClock = {next:0}
const gapAfter = {root:1350, place:1650, map:1200, originHeading:800, originBody:900, workers:850, field:850}
const decoding = new WeakSet()
const playing = new Map()
let sequenceTimer

function updateSequences() {
  clearTimeout(sequenceTimer)
  const headerBottom = select('header').getBoundingClientRect().bottom
  const viewportBottom = innerHeight
  const now = performance.now()
  let wake = Infinity
  for (const [element, animations] of playing) {
    const rect = element.getBoundingClientRect()
    const visible = !document.hidden && rect.bottom > headerBottom && rect.top < viewportBottom
    for (const animation of animations) {
      if (animation.playState === 'running' && !visible) animation.pause()
      if (animation.playState === 'paused' && visible) animation.play()
    }
    if (!animations.some(a => activeEntrances.has(a))) playing.delete(element)
  }
  if (document.hidden) return

  function advance(names, clock) {
    for (const name of names) {
      const el = sequenceElements.get(name)
      if (!el.classList.contains('entrance-pending')) continue
      const rect = el.getBoundingClientRect()
      const visibleHeight = Math.min(rect.bottom, viewportBottom) - Math.max(rect.top, headerBottom)
      if (visibleHeight <= 0) continue
      if (quiet()) {
        el.classList.remove('entrance-pending')
        continue
      }
      if (rect.top > viewportBottom * .83 || visibleHeight < .27 * Math.min(rect.height, viewportBottom - headerBottom)) continue
      if (clock.next > now) {
        wake = Math.min(wake, clock.next - now)
        break
      }
      if (el instanceof HTMLImageElement && !el.complete) {
        if (!decoding.has(el)) {
          decoding.add(el)
          el.loading = 'eager'
          el.decode().then(scheduleScroll, scheduleScroll)
        }
        break
      }
      el.classList.remove('entrance-pending')
      entrances[name](el)
      playing.set(el, el.getAnimations({subtree:true}).filter(a => activeEntrances.has(a)))
      clock.next = now + (gapAfter[name] || 0)
    }
  }
  advance(productSteps, productClock)
  advance([...originSteps, ...(stackedField.matches ? ['field', 'workers'] : ['workers', 'field'])], originClock)
  if (Number.isFinite(wake)) sequenceTimer = setTimeout(scheduleScroll, wake)
}

const entranceObserver = new IntersectionObserver(entries => {
  for (const entry of entries) {
    // Wait until both faces have entered, or a recipe card has moved past its narrow peek.
    const threshold = {portrait:.45, dish:.28}[entry.target.dataset.entrance] ?? .12
    if (!entry.isIntersecting || entry.intersectionRatio < threshold) continue
    const element = entry.target
    entranceObserver.unobserve(element)
    const enter = () => {
      element.classList.remove('entrance-pending')
      if (!quiet()) entrances[element.dataset.entrance](element)
      if (element.dataset.entrance === 'copy') {
        heroCopyStarted = true
        schedule()
      }
    }
    const photo = element instanceof HTMLImageElement ? element : element.querySelector('img')
    if (photo && !photo.complete) {
      photo.loading = 'eager'
      photo.decode().then(enter, enter)
    } else enter()
  }
}, {threshold:[.12,.28,.45]})

for (const element of document.querySelectorAll('[data-entrance]')) {
  element.classList.add('entrance-pending')
  if (!sequenceElements.has(element.dataset.entrance)) entranceObserver.observe(element)
}

function motion() {
  document.body.classList.toggle('still', quiet())
  if (quiet()) {
    for (const animation of activeEntrances) animation.cancel()
    activeEntrances.clear()
  }
  pause.hidden = reduced.matches
  pause.textContent = stopped ? '▷' : 'Ⅱ'
  pause.setAttribute('aria-label', stopped ? '自動の動きを再開' : '自動の動きを停止')
  updateScroll()
  schedule()
}
pause.onclick = () => { stopped = !stopped; motion() }
reduced.onchange = motion
document.addEventListener('visibilitychange', () => { schedule(); updateSequences() })
function stopMenuScroll() {
  cancelAnimationFrame(frame)
  frame = null
}
for (const event of ['wheel','touchstart','keydown']) {
  addEventListener(event, stopMenuScroll, {passive:true})
}
// Keep the reading position of entries created by the in-page menu, including manual scrolling.
function rememberReadingPosition() {
  if (!frame && Number.isFinite(history.state?.readingY) && history.state.readingY !== scrollY) {
    history.replaceState({...history.state, readingY:scrollY}, '')
  }
}
document.addEventListener('scrollend', rememberReadingPosition)
addEventListener('popstate', event => {
  stopMenuScroll()
  if (Number.isFinite(event.state?.readingY)) {
    const y = event.state.readingY
    frame = requestAnimationFrame(() => {
      frame = null
      scrollTo({top:y, behavior:'instant'})
    })
  }
})
for (const link of document.querySelectorAll('a[href^="#"]')) {
  link.onclick = event => {
    if (event.metaKey || event.ctrlKey || event.shiftKey) return
    event.preventDefault()
    if (dialog.open) dialog.close()
    stopMenuScroll()
    const target = select(link.hash)
    const from = scrollY
    const to = Math.max(0, from + target.getBoundingClientRect().top - 80)
    if (location.hash !== link.hash) {
      history.replaceState({...history.state, readingY:from}, '')
      history.pushState({readingY:to}, '', link.hash)
    }
    const begin = performance.now()
    function move(now) {
      const t = quiet() ? 1 : Math.min(1, Math.max(0, (now - begin) / 1500))
      scrollTo({top:from + (to - from) * (1 - Math.cos(Math.PI * t)) / 2, behavior:'instant'})
      if (t < 1) frame = requestAnimationFrame(move)
      else {
        frame = null
        target.tabIndex = -1
        target.focus({preventScroll:true})
        rememberReadingPosition()
      }
    }
    frame = requestAnimationFrame(move)
  }
}
change(0)
motion()

const previousDish = select('#dish-prev')
const nextDish = select('#dish-next')

function syncDishButtons() {
  previousDish.disabled = dishes.scrollLeft <= 1
  nextDish.disabled = dishes.scrollWidth - dishes.clientWidth - dishes.scrollLeft <= 1
}

function moveDish(direction) {
  const stops = [...dishes.children].map(card => card.offsetLeft)
  const left = dishes.scrollLeft
  const destination = direction > 0
    ? stops.find(stop => stop > left + 1) ?? dishes.scrollWidth
    : stops.reverse().find(stop => stop < left - 1) ?? 0
  dishes.scrollTo({left: destination, behavior: quiet() ? 'instant' : 'smooth'})
}
previousDish.onclick = () => moveDish(-1)
nextDish.onclick = () => moveDish(1)
dishes.addEventListener('scroll', syncDishButtons, {passive:true})
dishes.addEventListener('keydown', event => {
  if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
  event.preventDefault()
  moveDish(event.key === 'ArrowRight' ? 1 : -1)
})
new ResizeObserver(syncDishButtons).observe(dishes)
syncDishButtons()
