import { ornamentMarkup } from '../views/markup.mjs';

class PageCover extends HTMLElement {
  #spin;

  connectedCallback() {
    if (!this.querySelector(':scope > .folio-ornament') && this.dataset.ornaments) {
      const [motifStr, accentStr] = this.dataset.ornaments.split(' ');
      this.insertAdjacentHTML('afterbegin', ornamentMarkup(motifStr, '', accentStr));
    }
    if (this.closest('#reference-detail')) {
      this.addEventListener('click', this.#spinOrnament);
      this.addEventListener('dblclick', this.#spinOrnament);
    }
  }

  disconnectedCallback() {
    this.removeEventListener('click', this.#spinOrnament);
    this.removeEventListener('dblclick', this.#spinOrnament);
    this.#spin?.cancel();
  }

  #spinOrnament = (eventObj) => {
    const ornament = eventObj.target.closest('.folio-ornament');
    if (!ornament || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    if (eventObj.type === 'click' && (eventObj.detail !== 1 || this.#spin?.playState !== 'running')) return;

    const currentRotation = getComputedStyle(ornament).rotate;
    const start = parseFloat(currentRotation.split(' ').at(-1)) || 0;
    const end = (Math.ceil(start / 360) + 5) * 360;
    this.#spin?.cancel();
    this.#spin = ornament.animate([{ rotate: 'y ' + start + 'deg' }, { rotate: 'y ' + end + 'deg' }], {
      duration: 4000,
      easing: 'cubic-bezier(0.12, 0.7, 0.2, 1)'
    });
  };
}

customElements.define('page-cover', PageCover);
