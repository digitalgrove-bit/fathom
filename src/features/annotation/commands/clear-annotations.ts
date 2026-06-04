/**
 * Clear annotations command — removes all <mark class="cr-term"> elements,
 * restoring the original text content.
 */

/**
 * Remove all cr-term marks from the page, unwrapping their text content.
 * Page looks exactly as before annotation.
 */
export function clearAnnotations(): number {
  const marks = document.querySelectorAll('mark.cr-term');
  let removed = 0;

  for (const mark of marks) {
    const parent = mark.parentNode;
    if (!parent) continue;

    // Replace the <mark> with its text content
    const textNode = document.createTextNode(mark.textContent ?? '');
    parent.replaceChild(textNode, mark);

    // Normalize to merge adjacent text nodes
    parent.normalize();
    removed++;
  }

  return removed;
}
