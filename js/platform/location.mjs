export function isDebugMode() {
  return location.hostname === 'localhost' || location.hostname === '127.0.0.1' || localStorage.getItem('debug');
}
