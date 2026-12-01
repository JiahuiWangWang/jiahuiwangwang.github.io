(() => {
  'use strict';
  const stage = document.querySelector('.photo-stage');
  const toggle = document.getElementById('photo-toggle');
  toggle.hidden = false;
  toggle.addEventListener('click', () => {
    const full = stage.classList.toggle('full-colour');
    toggle.setAttribute('aria-pressed', String(full));
  });

  // Keep an explicitly chosen chapter selected even when the last two share a scroll limit.
  const chapters = [...document.querySelectorAll('nav a[href^="#"]')].map(link => ({
    link, section: document.querySelector(link.hash)
  }));
  let preferred = location.hash;
  let scrollFrame = 0;
  function markChapter() {
    scrollFrame = 0;
    let current = chapters.find(item => item.link.hash === preferred);
    if (!current) {
      const atEnd = window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 2;
      current = atEnd ? chapters[chapters.length - 1] : chapters[0];
      if (!atEnd) {
        for (const item of chapters) {
          if (item.section.getBoundingClientRect().top <= window.innerHeight * 0.34) current = item;
        }
      }
    }
    for (const item of chapters) {
      if (item === current) item.link.setAttribute('aria-current', 'location');
      else item.link.removeAttribute('aria-current');
    }
  }
  function scheduleMark() {
    if (!scrollFrame) scrollFrame = requestAnimationFrame(markChapter);
  }
  function resumeTracking() { preferred = ''; scheduleMark(); }
  window.addEventListener('hashchange', () => { preferred = location.hash; scheduleMark(); });
  document.addEventListener('click', event => {
    const link = event.target.closest('a[href^="#"]');
    if (link) { preferred = link.hash; scheduleMark(); }
  });
  window.addEventListener('wheel', resumeTracking, {passive: true});
  window.addEventListener('touchmove', resumeTracking, {passive: true});
  window.addEventListener('keydown', event => {
    if (['PageDown','PageUp','ArrowDown','ArrowUp','Home','End',' '].includes(event.key)) resumeTracking();
  });
  window.addEventListener('scroll', scheduleMark, {passive: true});
  window.addEventListener('resize', scheduleMark);
  markChapter();

  if (!window.gsap) return;
  const media = gsap.matchMedia();
  media.add('(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)', () => {
    const controller = new AbortController();
    const options = {signal: controller.signal};
    const disposers = [...document.querySelectorAll('[data-wave]')].map(block => makeWave(block, options));
    const lens = {radius: 0};
    const sizeLens = gsap.quickTo(lens, 'radius', {
      duration: 0.21, ease: 'power3.out',
      onUpdate: () => stage.style.setProperty('--lens', lens.radius + 'px')
    });
    function positionLens(event) {
      const rect = stage.getBoundingClientRect();
      stage.style.setProperty('--px', (event.clientX - rect.left) + 'px');
      stage.style.setProperty('--py', (event.clientY - rect.top) + 'px');
    }
    stage.addEventListener('pointerenter', event => {
      if (event.pointerType === 'touch') return;
      positionLens(event);
      sizeLens(Math.max(46, Math.min(94, stage.clientWidth * 0.16)));
    }, options);
    stage.addEventListener('pointermove', event => {
      if (event.pointerType !== 'touch') positionLens(event);
    }, options);
    stage.addEventListener('pointerleave', () => sizeLens(0), options);
    return () => {
      controller.abort();
      disposers.forEach(dispose => dispose());
      stage.style.removeProperty('--lens');
    };
  });

  media.add('(prefers-reduced-motion: no-preference)', () => {
    if (!('IntersectionObserver' in window)) return;
    const observer = new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        observer.unobserve(entry.target);
        gsap.fromTo(entry.target, {y: 12, opacity: 0.83}, {
          y: 0, opacity: 1, duration: 0.30, ease: 'power2.out', clearProps: 'transform,opacity'
        });
      }
    }, {threshold: 0.09});
    const blocks = [...document.querySelectorAll('.work,.interests-copy')];
    blocks.forEach(block => {
      if (block.getBoundingClientRect().top >= window.innerHeight) observer.observe(block);
    });
    return () => {
      observer.disconnect();
      gsap.killTweensOf(blocks);
      blocks.forEach(block => { block.style.removeProperty('transform'); block.style.removeProperty('opacity'); });
    };
  });

  function makeWave(block, options) {
    const original = [...block.childNodes];
    const label = block.textContent.trim();
    const oldLabel = block.getAttribute('aria-label');
    const partOfName = block.classList.contains('name-line');
    if (partOfName) block.setAttribute('aria-hidden', 'true');
    else block.setAttribute('aria-label', label);
    const letters = [];
    const fragment = document.createDocumentFragment();
    const tween = {duration: 0.19, ease: 'power3.out'};
    for (const [i, word] of label.split(/\s+/).entries()) {
      if (i) fragment.append(' ');
      const group = document.createElement('span');
      group.className = 'wave-word';
      group.setAttribute('aria-hidden', 'true');
      for (const char of word) {
        const slot = document.createElement('span');
        const glyph = document.createElement('span');
        slot.className = 'wave-slot';
        glyph.className = 'wave-glyph';
        glyph.textContent = char;
        slot.append(glyph);
        group.append(slot);
        letters.push({slot, x: gsap.quickTo(glyph, 'x', tween), y: gsap.quickTo(glyph, 'y', tween),
          scaleX: gsap.quickTo(glyph, 'scaleX', tween), scaleY: gsap.quickTo(glyph, 'scaleY', tween)});
      }
      fragment.append(group);
    }
    block.replaceChildren(fragment);
    let lines = [], fontSize = 0, frame = 0, point = null;
    function measure() {
      const parent = block.getBoundingClientRect();
      fontSize = parseFloat(getComputedStyle(block).fontSize);
      lines = [];
      letters.forEach(letter => {
        const rect = letter.slot.getBoundingClientRect();
        const y = rect.top - parent.top + rect.height / 2;
        if (!lines.length || Math.abs(lines[lines.length - 1][0].y - y) > 2) lines.push([]);
        lines[lines.length - 1].push({letter, y, x: rect.left - parent.left + rect.width / 2, width: rect.width});
      });
    }
    function paint() {
      frame = 0;
      if (!point) return;
      const rect = block.getBoundingClientRect();
      const pointerX = point.x - rect.left, pointerY = point.y - rect.top;
      lines.forEach(line => {
        // Distribute the extra width across the line so enlarged neighbours never stack.
        let extraWidth = 0;
        for (const item of line) {
          const dx = (item.x - pointerX) / (fontSize * 1.15), dy = (item.y - pointerY) / fontSize;
          item.strength = Math.pow(Math.max(0, 1 - Math.hypot(dx, dy)), 1.3);
          item.extra = (item.width * 0.14 + fontSize * 0.055) * item.strength;
          extraWidth += item.extra;
        }
        let offset = -extraWidth / 2;
        for (const {letter, strength, extra} of line) {
          letter.x(offset + extra / 2);
          letter.y(-fontSize * 0.085 * strength);
          letter.scaleX(1 + 0.14 * strength);
          letter.scaleY(1 + 0.31 * strength);
          offset += extra;
        }
      });
    }
    function schedule(event) {
      if (event.pointerType === 'touch') return;
      point = {x: event.clientX, y: event.clientY};
      if (!frame) frame = requestAnimationFrame(paint);
    }
    function rest() {
      point = null;
      cancelAnimationFrame(frame); frame = 0;
      letters.forEach(letter => { letter.x(0); letter.y(0); letter.scaleX(1); letter.scaleY(1); });
    }
    block.addEventListener('pointerenter', event => { measure(); schedule(event); }, options);
    block.addEventListener('pointermove', schedule, options);
    block.addEventListener('pointerleave', rest, options);
    const observer = new ResizeObserver(() => { if (point) { measure(); paint(); } });
    observer.observe(block);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
      block.replaceChildren(...original);
      if (partOfName) block.removeAttribute('aria-hidden');
      else if (oldLabel === null) block.removeAttribute('aria-label');
      else block.setAttribute('aria-label', oldLabel);
    };
  }
})();
