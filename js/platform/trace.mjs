export function trace(eventStr, detailsObj = {}) {
  console.log('[Pendragon] ' + JSON.stringify({
    time: new Date().toISOString(), event: eventStr, ...detailsObj
  }));
}
