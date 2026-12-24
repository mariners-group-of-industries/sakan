(() => {
  'use strict';

  /* Photo comparison: drag, click or use the arrow keys. */
  function initCompare(root) {
    const stage = root.matches('.wg-stage') ? root : root.querySelector('.wg-stage');
    const range = root.querySelector('.wg-range');
    const { front, back } = root.dataset;
    let drag = null;

    function setSplit(value) {
      const split = Math.max(+range.min, Math.min(+range.max, value));
      const shown = Math.round(split);
      range.value = shown;
      range.setAttribute('aria-valuetext', `${shown}% ${front}, ${100 - shown}% ${back}`);
      root.classList.add('is-touched');
      root.style.setProperty('--split', split + '%');
    }
    const percentAt = x => {
      const rect = stage.getBoundingClientRect();
      return (x - rect.left) / rect.width * 100;
    };
    function endDrag(event) {
      if (!drag || event.pointerId !== drag.id) return;
      if (event.type === 'pointerup' && !drag.moved) setSplit(percentAt(event.clientX));
      drag = null;
      root.classList.remove('is-dragging');
    }

    range.addEventListener('input', () => setSplit(+range.value));
    stage.addEventListener('pointerdown', event => {
      if (event.button !== 0 || !event.isPrimary) return;
      const current = parseFloat(getComputedStyle(root).getPropertyValue('--split')) || 50;
      drag = { id: event.pointerId, x: event.clientX, offset: current - percentAt(event.clientX), moved: false };
    });
    stage.addEventListener('pointermove', event => {
      if (!drag || event.pointerId !== drag.id) return;
      if (!drag.moved) {
        if (Math.abs(event.clientX - drag.x) < 4) return;
        drag.moved = true;
        stage.setPointerCapture(drag.id);
        root.classList.add('is-dragging');
      }
      setSplit(percentAt(event.clientX) + drag.offset);
    });
    stage.addEventListener('pointerup', endDrag);
    stage.addEventListener('pointercancel', endDrag);
    stage.addEventListener('pointerleave', event => { if (drag && !drag.moved) endDrag(event); });
    for (const button of root.querySelectorAll('[data-split]')) {
      button.addEventListener('click', () => setSplit(+button.dataset.split));
    }

    /* The divider sweeps into place once the photo is well inside the screen. */
    if ('IntersectionObserver' in window) {
      new IntersectionObserver((entries, observer) => {
        if (!entries.some(entry => entry.isIntersecting)) return;
        root.classList.add('is-seen');
        observer.disconnect();
      }, { threshold: 0.4 }).observe(stage);
    } else {
      root.classList.add('is-seen');
    }
  }
  document.querySelectorAll('.wg-compare').forEach(initCompare);

  const viewer = document.getElementById('wg-viewer');
  const heading = document.getElementById('wg-view-title');
  const hint = document.getElementById('wg-hint');
  const enlarged = document.getElementById('wg-enlarged');
  const full = document.getElementById('wg-full');

  function positionZoom(event) {
    const rect = enlarged.getBoundingClientRect();
    const x = (event.clientX - rect.left) / rect.width;
    const y = (event.clientY - rect.top) / rect.height;
    enlarged.style.setProperty('--cx', Math.max(0, Math.min(1, x)) * 100 + '%');
    enlarged.style.setProperty('--cy', Math.max(0, Math.min(1, y)) * 100 + '%');
  }
  enlarged.addEventListener('click', event => {
    if (event.detail) positionZoom(event);
    else enlarged.removeAttribute('style');
    enlarged.setAttribute('aria-pressed', String(enlarged.getAttribute('aria-pressed') !== 'true'));
  });
  enlarged.addEventListener('pointermove', event => {
    if (enlarged.getAttribute('aria-pressed') === 'true') positionZoom(event);
  });

  for (const button of document.querySelectorAll('[data-zoom]')) {
    button.addEventListener('click', () => {
      const photo = button.querySelector('img');
      full.src = photo.currentSrc || photo.src;
      full.alt = photo.alt;
      heading.textContent = button.dataset.zoom;
      hint.textContent = button.closest('article').querySelector('p')?.textContent || '';
      enlarged.setAttribute('aria-pressed', 'false');
      viewer.showModal();
    });
  }
})();
