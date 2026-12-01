(() => {
  'use strict';
  const stack = document.querySelector('.life-photos');
  const cards = [...stack.querySelectorAll('a')];
  const photos = cards.map(card => card.querySelector('img'));
  const section = stack.closest('.interests');
  const layout = section.querySelector('.interests-layout');
  const controls = section.querySelector('.viewer-tools');
  const count = controls.querySelector('.viewer-count');
  const header = document.querySelector('.site-header');
  const narrow = matchMedia('(max-width: 760px)');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const upgrading = new WeakSet();
  let active = -1, pinned = false, restoringFocus = false;
  let hideTimer, frame = 0, topSpace = 0, scrollRemainder = 0;

  function loadDetail(card) {
    const photo = card.querySelector('img');
    if (photo.src === card.href || upgrading.has(card)) return;
    upgrading.add(card);
    const sharp = new Image();
    sharp.onload = () => {
      photo.src = sharp.src;
      upgrading.delete(card);
    };
    sharp.onerror = () => upgrading.delete(card);
    sharp.src = card.href;
  }

  function fitFrame() {
    frame = 0;
    const bounds = layout.getBoundingClientRect();
    const fan = stack.getBoundingClientRect();
    const restingTop = narrow.matches ? fan.top : bounds.top;
    const restingBottom = narrow.matches ? fan.bottom : bounds.bottom;
    const gutter = parseFloat(getComputedStyle(section).paddingTop) - (narrow.matches ? 0 : topSpace);
    const rects = photos.map(photo => photo.getBoundingClientRect());
    // On a phone the upper expansion goes between the text and the fan.
    const topInset = narrow.matches ? 4 : 18 - gutter;
    const moving = layout.getAnimations({subtree: true}).some(a => a.transitionProperty === 'transform' && a.playState === 'running');
    const settled = active < 0 && !moving;
    const top = settled ? 0 : Math.max(0, Math.ceil(restingTop - Math.min(...rects.map(r => r.top)) + topInset));
    const bottom = settled ? 0 : Math.max(0, Math.ceil(Math.max(...rects.map(r => r.bottom)) - restingBottom + (pinned ? 4 : 18 - gutter)));
    const scrollBefore = scrollY;
    const delta = top - topSpace;
    section.style.setProperty('--extra-top', top + 'px');
    section.style.setProperty('--extra-bottom', bottom + 'px');
    topSpace = top;
    if (delta) {
      // Adding space above the fan must leave the original hover target under the pointer.
      const target = scrollBefore + delta + scrollRemainder;
      window.scrollTo({top: target, behavior: 'instant'});
      scrollRemainder = Math.abs(target - scrollY) < 1 ? target - scrollY : 0;
    }
    if (moving) {
      frame = requestAnimationFrame(fitFrame);
    } else {
      for (const card of cards) card.classList.remove('is-returning');
      document.documentElement.classList.remove('photo-moving');
    }
  }

  function trackMotion() {
    document.documentElement.classList.add('photo-moving');
    if (reduced.matches) {
      cancelAnimationFrame(frame);
      fitFrame();
      return;
    }
    if (!frame) frame = requestAnimationFrame(fitFrame);
  }

  function positionLift() {
    const card = cards[active];
    const source = card.getBoundingClientRect();
    const column = stack.parentElement.getBoundingClientRect();
    const bounds = layout.getBoundingClientRect();
    const css = getComputedStyle(layout);
    const scale = parseFloat(css.getPropertyValue('--interest-zoom'));
    const current = new DOMMatrixReadOnly(css.transform === 'none' ? undefined : css.transform).a;
    const factor = scale / current;
    const ox = bounds.left + bounds.width * .75, oy = bounds.top + bounds.height * .6;
    const projectX = value => ox + (value - ox) * factor;
    const projectY = value => oy + (value - oy) * factor;
    const cx = projectX(source.left + source.width / 2);
    const cy = projectY(source.top + source.height / 2);
    const photo = photos[active];
    const ratio = Number(photo.getAttribute('width')) / Number(photo.getAttribute('height'));
    const top = header.getBoundingClientRect().bottom + 12;
    const floor = innerHeight - (pinned ? 72 : 34);
    const preferredY = Math.max((top + floor) / 2, innerHeight * .62);
    const maxHeight = 2 * Math.max(1, Math.min(preferredY - top, floor - preferredY));
    const left = projectX(column.left), right = projectX(column.right);
    const width = Math.min(right - left, maxHeight * ratio) * (2 / 3);
    const halfHeight = width / ratio / 2;
    // Leave one continuous strip of the original fan visible and reachable.
    const edge = Math.min(58, Math.max(32, source.height * factor * .34));
    const fanBottom = Math.min(innerHeight - 8, projectY(source.bottom));
    const fanTop = Math.max(top, projectY(source.top));
    const above = Math.min(preferredY, fanBottom - edge - halfHeight);
    const below = Math.max(preferredY, fanTop + edge + halfHeight);
    const useAbove = below + halfHeight > floor ||
      (above - halfHeight >= top && preferredY - above <= below - preferredY);
    const y = Math.max(top + halfHeight, Math.min(floor - halfHeight, useAbove ? above : below));
    stack.dataset.edge = useAbove ? 'bottom' : 'top';
    const x = Math.max(left + width / 2, Math.min(right - width / 2, cx));
    const zoom = width / (source.width * factor);
    card.style.setProperty('--dx', (x - cx) / scale + 'px');
    card.style.setProperty('--dy', (y - cy) / scale + 'px');
    card.style.setProperty('--magnify', String(zoom));
    card.style.setProperty('--rim', 3 / zoom + 'px');
  }

  function release() {
    if (active < 0) return;
    cards[active].classList.add('is-returning');
    cards[active].classList.remove('is-lifted');
    cards[active].setAttribute('aria-expanded', 'false');
  }

  function lift(index) {
    clearTimeout(hideTimer);
    if (index !== active) release();
    const card = cards[index];
    active = index;
    section.classList.add('is-viewing');
    positionLift();
    loadDetail(card);
    card.classList.remove('is-returning');
    card.classList.add('is-lifted');
    card.setAttribute('aria-expanded', 'true');
    count.textContent = (index + 1) + ' / ' + cards.length;
    trackMotion();
  }

  function close(restore = false) {
    clearTimeout(hideTimer);
    if (active < 0) return;
    const last = cards[active];
    release();
    active = -1;
    pinned = false;
    controls.hidden = true;
    delete stack.dataset.edge;
    section.classList.remove('is-viewing', 'is-pinned');
    if (restore) {
      restoringFocus = true;
      last.focus({preventScroll: true});
      restoringFocus = false;
    }
    trackMotion();
  }

  cards.forEach((card, index) => {
    function hover(event) {
      clearTimeout(hideTimer);
      if (!pinned && active !== index && (event.pointerType === 'mouse' || event.pointerType === 'pen')) lift(index);
    }
    card.addEventListener('pointerenter', event => {
      clearTimeout(hideTimer);
      // A moving print can change the hit target beneath a stationary pointer.
      if (active < 0) hover(event);
    });
    card.addEventListener('pointermove', hover);
    card.addEventListener('focus', () => {
      if (!restoringFocus && !pinned && card.matches(':focus-visible')) lift(index);
    });
    card.addEventListener('click', event => {
      if (event.button || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      if (pinned && active === index) { close(true); return; }
      pinned = true;
      controls.hidden = false;
      section.classList.add('is-pinned');
      lift(index);
    });
  });
  stack.addEventListener('pointerleave', () => {
    if (!pinned) hideTimer = setTimeout(close, 80);
  });
  section.addEventListener('focusout', event => {
    if (!section.contains(event.relatedTarget)) close();
  });
  document.addEventListener('pointerdown', event => {
    if (pinned && !section.contains(event.target)) close();
  });
  function step(direction) { lift((active + direction + cards.length) % cards.length); }
  controls.querySelectorAll('[data-step]').forEach(button => {
    button.addEventListener('click', () => step(Number(button.dataset.step)));
  });
  controls.querySelector('.viewer-close').addEventListener('click', () => close(true));
  document.addEventListener('keydown', event => {
    if (active < 0) return;
    if (event.key === 'Escape') close(pinned);
    if (pinned && (event.key === 'ArrowLeft' || event.key === 'ArrowRight')) {
      event.preventDefault();
      step(event.key === 'ArrowLeft' ? -1 : 1);
    }
  });
  function reflow() {
    if (active >= 0) positionLift();
    trackMotion();
  }
  window.addEventListener('resize', reflow);
  reduced.addEventListener('change', reflow);
})();
