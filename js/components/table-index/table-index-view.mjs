import { tables } from '../../domain/tables.mjs';
import { tableCatalog } from '../common/table-catalog.mjs';
import { referenceDetails } from '../common/table-details.mjs';

export function referenceView(idStr = '', { showPaging = false } = {}) {
  const hasTable = Object.hasOwn(tables, idStr) && !tables[idStr].retired;
  const contentMarkup = hasTable ? referenceDetails(tables[idStr], showPaging) : tableCatalog();
  return `<table-index-view>${contentMarkup}</table-index-view>`;
}
