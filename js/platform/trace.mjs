import { isDebugMode } from './location.mjs';

export function trace(eventStr, detailsObj = {}) {
  if (isDebugMode()) {
    console.log('[Pendragon] ' + JSON.stringify({
        time: new Date().toISOString(), event: eventStr, ...detailsObj
      }));
  }
}
