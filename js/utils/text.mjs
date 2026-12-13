// Pass a function when the text should only be built if the condition is true.
export function includeMarkupIf(condition, textOrFactory) {
  if (!condition) return '';
  return typeof textOrFactory === 'function' ? textOrFactory() : textOrFactory;
}
