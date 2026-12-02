import { domToCanvas } from 'modern-screenshot';

type Field = HTMLInputElement | HTMLTextAreaElement;

const PLACEHOLDER_ATTRIBUTE = 'data-snapshot-placeholder';

const isStyled = (node: Node): node is HTMLElement | SVGElement => node.nodeType === Node.ELEMENT_NODE && 'style' in node;

const isField = (node: Node): node is Field => node.nodeName === 'INPUT' || node.nodeName === 'TEXTAREA';

const URL_IN_CSS = /url\((["']?)([^"')]+)\1\)/g;

const fontRulesOf = (rules: CSSRuleList, found: CSSFontFaceRule[] = []): CSSFontFaceRule[] => {
  for (const rule of Array.from(rules)) {
    if (rule instanceof CSSFontFaceRule) found.push(rule);
    else if ('cssRules' in rule) fontRulesOf(rule.cssRules as CSSRuleList, found);
  }
  return found;
};

/** What tells one face of a font from another, written the same way whoever reports it. */
const faceKey = (family: string, weight: string, style: string, range: string) =>
  [family.replace(/["']/g, ''), weight, style, range].join('|').replace(/\s+/g, '').toLowerCase();

const asDataUrl = async (url: string): Promise<string> => {
  const blob = await (await fetch(url)).blob();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
};

/** A font file is read once: it is the same for every photograph. */
const fontFiles = new Map<string, Promise<string>>();
let fontCss: { key: string; cssText: Promise<string | null> } | null = null;

/**
 * The page's `@font-face` rules with the font files written into them, for the copy: it is drawn
 * as a picture, and a picture cannot fetch anything.
 *
 * Only the faces the page has loaded go in, which are the ones it is drawn with. A font comes
 * as a file for each script it covers; left to itself the snapshot library fetches every one of
 * them, Cyrillic and Greek included, each time it photographs the page.
 *
 * Resolves to null if this could not be worked out, and the library is then left to itself.
 */
export function embeddedFonts(): Promise<string | null> {
  const loaded = new Set(
    Array.from(document.fonts)
      .filter((face) => face.status === 'loaded')
      .map((face) => faceKey(face.family, face.weight, face.style, face.unicodeRange)),
  );
  const key = Array.from(loaded).sort().join(';');
  if (fontCss?.key === key) return fontCss.cssText;

  const build = async (): Promise<string | null> => {
    const rules = Array.from(document.styleSheets).flatMap((sheet) => {
      try {
        return fontRulesOf(sheet.cssRules);
      } catch {
        // A style sheet from another origin keeps its rules to itself.
        return [];
      }
    });
    const drawn = rules.filter((rule) => {
      const value = (name: string) => rule.style.getPropertyValue(name);
      const range = value('unicode-range') || 'U+0-10FFFF';
      return loaded.has(faceKey(value('font-family'), value('font-weight') || 'normal', value('font-style') || 'normal', range));
    });
    // Loaded faces that no rule answers to: this way of telling them apart does not work here.
    if (drawn.length < loaded.size) return null;

    const embedded = await Promise.all(
      drawn.map(async (rule) => {
        const base = rule.parentStyleSheet?.href ?? document.baseURI;
        const urls = Array.from(rule.cssText.matchAll(URL_IN_CSS), (match) => match[2]).filter(
          (url): url is string => typeof url === 'string' && !url.startsWith('data:'),
        );
        let cssText = rule.cssText;
        for (const url of urls) {
          const absolute = new URL(url, base).href;
          let file = fontFiles.get(absolute);
          if (!file) fontFiles.set(absolute, (file = asDataUrl(absolute)));
          cssText = cssText.split(url).join(await file);
        }
        return cssText;
      }),
    );
    return embedded.join('\n');
  };

  const cssText = build().catch((error: unknown) => {
    console.warn('Page turn: could not embed the fonts by hand.', error);
    return null;
  });
  fontCss = { key, cssText };
  return cssText;
}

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

  // The copy must be set in the page's own fonts, or its lines fall elsewhere than the page's.
  const fonts = await embeddedFonts();

  return domToCanvas(element, {
    font: fonts === null ? undefined : fonts === '' ? false : { cssText: fonts },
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
