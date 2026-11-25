import { ornamentMarkup } from '../views/markup.mjs';

class PageCover extends HTMLElement {
  connectedCallback() {
    if (this.querySelector(':scope > .folio-ornament') || !this.dataset.ornaments) return;
    const [motifStr, accentStr] = this.dataset.ornaments.split(' ');
    this.insertAdjacentHTML('afterbegin', ornamentMarkup(motifStr, '', accentStr));
  }
}

customElements.define('page-cover', PageCover);
