import { domToCanvas } from 'modern-screenshot';

type Field = HTMLInputElement | HTMLTextAreaElement;

const PLACEHOLDER_ATTRIBUTE = 'data-snapshot-placeholder';

const isStyled = (node: Node): node is HTMLElement | SVGElement => node.nodeType === Node.ELEMENT_NODE && 'style' in node;

const isField = (node: Node): node is Field => node.nodeName === 'INPUT' || node.nodeName === 'TEXTAREA';

/**
 * Paint an element, as it looks right now, into a canvas of `pixelWidth` by `pixelHeight`: the
 * element's size in the pixels of the screen. This is what becomes the texture of the sheet
 * that turns.
 *
 * @param pixelRatio How many of those pixels one CSS pixel takes.
 */
export async function snapshotElement(
  element: HTMLElement,
  pixelWidth: number,
  pixelHeight: number,
  pixelRatio: number,
): Promise<HTMLCanvasElement> {
  const { width, height } = element.getBoundingClientRect();

  // The copy is walked in document order too, so the nth field copied is the nth field here.
  const fields = Array.from(element.querySelectorAll<Field>('input, textarea'));
  let fieldIndex = 0;
  // Styles of pseudo-elements cannot be set inline: they go in a style sheet inside the copy.
  const placeholderRules: string[] = [];

  return domToCanvas(element, {
    // The copy is painted one to one, and is itself zoomed to the screen's pixels. Painting it
    // small and enlarging the picture would not do: on a screen scaled to 125% or 150% the
    // browser sets every line of text on a whole screen pixel, and a picture laid out in CSS
    // pixels and then enlarged has its lines a pixel away from where the page has them.
    // (To check this, scale the whole browser: --force-device-scale-factor. A pixel ratio that
    // Chrome only emulates, as its device mode does, lays the page out in CSS pixels instead.)
    width: pixelWidth,
    height: pixelHeight,
    scale: 1,
    style: { zoom: String(pixelRatio), width: `${width}px`, height: `${height}px` },
    backgroundColor: getComputedStyle(element).backgroundColor,
    // Photograph scrolled content where it is scrolled to, not from its top.
    features: { restoreScrollPosition: true, copyScrollbar: false },
    onCloneEachNode: (cloned) => {
      if (!isStyled(cloned)) return;

      // The copy must look like this instant: an animation would restart from its first frame.
      cloned.style.animation = 'none';
      cloned.style.transition = 'none';

      // The copy's content is already shifted to its scroll position; a scroll container
      // would only add scrollbars of its own, drawn in the browser's default style.
      const { overflow, overflowX, overflowY } = cloned.style;
      if (/auto|scroll/.test(`${overflow} ${overflowX} ${overflowY}`)) cloned.style.overflow = 'hidden';

      // The copy keeps a field's placeholder but not how the page styles it.
      if (isField(cloned)) {
        const index = fieldIndex++;
        const original = fields[index];
        if (original?.placeholder && !original.value) {
          const { color, opacity, webkitTextFillColor } = getComputedStyle(original, '::placeholder');
          cloned.setAttribute(PLACEHOLDER_ATTRIBUTE, String(index));
          // The fill colour is set too: the copy inlines the field's own, which a placeholder inherits.
          placeholderRules.push(
            `[${PLACEHOLDER_ATTRIBUTE}="${index}"]::placeholder { color: ${color}; -webkit-text-fill-color: ${webkitTextFillColor}; opacity: ${opacity}; }`,
          );
        }
      }
    },
    onCloneNode: (cloned) => {
      if (placeholderRules.length === 0) return;
      const style = document.createElement('style');
      style.textContent = placeholderRules.join('\n');
      cloned.appendChild(style);
    },
  });
}
