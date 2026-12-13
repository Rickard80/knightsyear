import '../../components/common/page-cover.mjs';
import '../../components/common/dice-entry.mjs';
import '../../components/common/book-chapter.mjs';
import '../../components/common/household-editor.mjs';

// These elements receive their light DOM from the templates that use them.
const contentTags = [
  'knight-year-app', 'year-cover', 'campaign-setup', 'setup-panel',
  'chapter-mount', 'event-log', 'roll-result', 'phase-instructions', 'phase-tables', 'scroll-table',
  'disclosure-panel', 'accordion-panel',
  'table-catalog', 'table-groups', 'table-grid', 'table-details', 'table-header', 'table-steps', 'table-step',
  'knight-sheet', 'sheet-ability-group', 'knight-abilities', 'campaign-history',
  'play-view', 'phase-rail', 'phase-content', 'phase-play', 'phase-entry', 'phase-notes',
  'event-play', 'event-recap', 'discord-recap', 'discord-message', 'marriage-controls', 'phase-economy',
  'winter-reference', 'reference-step-panel',
  'sandbox-view', 'sandbox-status', 'sandbox-table',
  'table-index-view'
];

for (const tagNameStr of contentTags) {
  customElements.define(tagNameStr, class extends HTMLElement {});
}
