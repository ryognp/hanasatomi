(() => {
  const body = document.body;
  const menu = document.getElementById('menu');
  const panel = document.getElementById('navigation');
  const close = document.getElementById('close');
  const fallback = () => { location.hash = 'site-nav' };
  menu.addEventListener('click', () => {
    if (!panel.showModal) return fallback();
    menu.setAttribute('aria-expanded','true');
    panel.showModal();
    close.focus({preventScroll:true});
  });
  close.onclick = () => panel.close();
  panel.addEventListener('click', event => {
    if (event.target.closest('a') || (event.target === panel && event.clientX < panel.getBoundingClientRect().left)) panel.close();
  });
  panel.addEventListener('close', () => {
    menu.setAttribute('aria-expanded','false');
    menu.focus({preventScroll:true});
  });
  window.addEventListener('pageshow', () => { if (panel.open) panel.close() });
  const pause = document.getElementById('pause');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const policy = body.classList.contains('privacy');
  let stopped = false, watch;
  const clear = () => {
    watch?.disconnect();
    body.classList.remove('moving');
    document.querySelectorAll('.arrive,.pending').forEach(el => el.classList.remove('arrive','pending'));
  };
  function motion() {
    clear();
    pause.hidden = reduced.matches || policy || !('IntersectionObserver' in window);
    pause.textContent = stopped ? '▶' : 'Ⅱ';
    pause.setAttribute('aria-label',stopped ? '自動の動きを再開' : '自動の動きを停止');
    if (pause.hidden || stopped) return;
    body.classList.add('moving');
    watch = new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        const el = entry.target;
        watch.unobserve(el);
        el.classList.remove('pending');
        if (el.getBoundingClientRect().top > -40 && !el.closest(':target') && !el.matches(':focus-within')) el.classList.add('arrive');
        el.dataset.seen = 'true';
      }
    }, {rootMargin:'0px 0px -4% 0px'});
    document.querySelectorAll('[data-rise]:not([data-seen]),[data-photo]:not([data-seen])').forEach(el=>{el.classList.add('pending'); watch.observe(el)});
  }
  // Once reached by keyboard, keep the group readable even as focus moves on.
  body.addEventListener('focusin', event => {
    const el = event.target.closest('[data-rise]');
    if (!el) return;
    watch?.unobserve(el);
    el.dataset.seen = 'true';
    el.classList.remove('pending','arrive');
  });
  pause.onclick = () => { stopped = !stopped; motion() };
  reduced.addEventListener?.('change',motion);
  motion();
  const articles = Array.from(document.querySelectorAll('.policy article section'));
  const toc = Array.from(document.querySelectorAll('.contents a'));
  function mark(){
    const active = articles.filter(el=>el.getBoundingClientRect().top<=innerHeight*.36).pop();
    toc.forEach(a=>{
      if (active && a.hash === '#'+active.id) a.setAttribute('aria-current','location');
      else a.removeAttribute('aria-current');
    });
  }
  if (toc.length) {
    addEventListener('scroll',mark,{passive:true});
    addEventListener('resize',mark);
    mark();
  }
  // Keep the native link until the dialog and all page handlers are ready.
  const shortcut = document.querySelector('header .fallback');
  if (shortcut && typeof panel.showModal === 'function' && typeof panel.close === 'function') {
    const focused = document.activeElement === shortcut;
    menu.hidden = false;
    shortcut.remove();
    if (focused) menu.focus({preventScroll:true});
  }
})();
