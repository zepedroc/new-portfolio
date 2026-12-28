import { domToCanvas } from 'modern-screenshot';

type Field = HTMLInputElement | HTMLTextAreaElement;

const PLACEHOLDER_ATTRIBUTE = 'data-snapshot-placeholder';

const AUTO_MARGIN_ATTRIBUTE = 'data-snapshot-auto-margin';
// A margin goes by two names, and the copy is given both: whichever comes later in its style wins.
const MARGINS = [
  'margin-top',
  'margin-right',
  'margin-bottom',
  'margin-left',
  'margin-block-start',
  'margin-block-end',
  'margin-inline-start',
  'margin-inline-end',
];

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
 * Note, on every element inside `element` with a margin set to `auto`, which of its margins are,
 * for the copy to be given `auto` on those the browser gets wrong.
 *
 * The copy takes each style from what the browser says it came to, in pixels. For an automatic
 * margin Chrome sometimes says 0: once something inside a centred box has been laid out again
 * (the page was scrolled, a canvas was sized), and for a second or so after. A page photographed
 * then would have that box against the left edge.
 *
 * @returns What takes the notes off again.
 */
function noteAutoMargins(element: HTMLElement): () => void {
  // Where the browser cannot tell `auto` from what it came to, the copy is left as it is.
  if (typeof element.computedStyleMap !== 'function') return () => {};
  const noted: Element[] = [];
  for (const candidate of Array.from(element.querySelectorAll('*'))) {
    const styles = candidate.computedStyleMap();
    const automatic = MARGINS.filter((margin) => styles.get(margin)?.toString() === 'auto');
    if (automatic.length === 0) continue;
    candidate.setAttribute(AUTO_MARGIN_ATTRIBUTE, automatic.join(' '));
    noted.push(candidate);
  }
  return () => {
    for (const candidate of noted.splice(0)) candidate.removeAttribute(AUTO_MARGIN_ATTRIBUTE);
  };
}

/** Marks the picture that lies under a clip, for the copy to show the clip's frame in it. */
const CLIP_STILL = 'img[data-clip-still]';
const CLIP_FRAME_ATTRIBUTE = 'data-snapshot-clip-frame';

interface ClipFrame {
  src: string;
  /** How the page is showing the clip just now: in greys, or not. */
  filter: string;
}

/**
 * A clip does not go in the copy: the snapshot library would load it again from the start. The
 * copy has the still under the clip instead (see `Footage`). For a clip that has been played,
 * that still is to show the frame the clip is on, which is noted here.
 *
 * Leaving clips out of the copy is not all: before it copies anything, the library waits for
 * every clip on the page that has an address to have a frame, and one that is not to be fetched
 * until it is played never has. That is why `Footage` gives a clip its address only when played.
 *
 * @returns The frames, by the number noted on each still, and what takes the notes off again.
 */
function noteClipFrames(element: HTMLElement): { frames: ClipFrame[]; forget: () => void } {
  const frames: ClipFrame[] = [];
  const noted: Element[] = [];
  for (const clip of Array.from(element.querySelectorAll('video'))) {
    const still = clip.parentElement?.querySelector(CLIP_STILL);
    // A clip that has shown nothing yet is its still already.
    if (!still || clip.readyState < HTMLMediaElement.HAVE_CURRENT_DATA || clip.videoWidth === 0) continue;
    try {
      const canvas = document.createElement('canvas');
      canvas.width = clip.videoWidth;
      canvas.height = clip.videoHeight;
      canvas.getContext('2d')?.drawImage(clip, 0, 0);
      const src = canvas.toDataURL('image/jpeg', 0.92);
      still.setAttribute(CLIP_FRAME_ATTRIBUTE, String(frames.length));
      frames.push({ src, filter: getComputedStyle(clip).filter });
      noted.push(still);
    } catch {
      // A clip from another site cannot be read: its still stands in for it.
    }
  }
  return {
    frames,
    forget: () => {
      for (const still of noted.splice(0)) still.removeAttribute(CLIP_FRAME_ATTRIBUTE);
    },
  };
}

/**
 * What stands in the copy for a text area that is scrolled down. A picture cannot scroll one, and
 * the snapshot library shifts what is inside an element, which a text area's text is not: the
 * stand-in is a plain box that looks the same, with the text shifted in it.
 */
function scrolledCopy(original: HTMLTextAreaElement): HTMLElement {
  const box = document.createElement('div');
  const styles = getComputedStyle(original);
  for (const property of Array.from(styles)) box.style.setProperty(property, styles.getPropertyValue(property));
  box.style.animation = 'none';
  box.style.transition = 'none';
  box.style.overflow = 'hidden';
  // The text goes on into the padding of a text area as it is scrolled, so the padding is the text's.
  box.style.padding = '0';

  const text = document.createElement('div');
  text.style.boxSizing = 'border-box';
  // The width inside the borders and beside the scrollbar: the lines break where the page's do.
  text.style.width = `${original.clientWidth}px`;
  text.style.padding = styles.padding;
  text.style.marginTop = `${-original.scrollTop}px`;
  // As a share of the letters' size, as the page has it. The pixels the browser says it came to are
  // rounded, and on a screen scaled to 150% the lines further down would fall a pixel off.
  const share = parseFloat(styles.lineHeight) / parseFloat(styles.fontSize);
  if (Number.isFinite(share)) text.style.lineHeight = share.toFixed(4);
  text.style.whiteSpace = 'pre-wrap';
  text.style.overflowWrap = 'break-word';
  text.textContent = original.value;
  box.appendChild(text);
  return box;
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
  const scrolledTexts: Array<{ original: HTMLTextAreaElement; cloned: HTMLElement | SVGElement }> = [];

  // The copy must be set in the page's own fonts, or its lines fall elsewhere than the page's.
  const fonts = await embeddedFonts();

  // The notes are on the page only while it is being copied.
  const forgetAutoMargins = noteAutoMargins(element);
  const clips = noteClipFrames(element);
  const forgetNotes = () => {
    forgetAutoMargins();
    clips.forget();
  };

  return domToCanvas(element, {
    filter: (node) => node.nodeName !== 'VIDEO',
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

      const automatic = cloned.getAttribute(AUTO_MARGIN_ATTRIBUTE);
      if (automatic) {
        // Only a margin that came out as 0 is handed back to the browser to work out. One that
        // came out in pixels is right, and is kept: on a screen scaled to 150% a margin worked
        // out again can fall a screen pixel away from where the page has it.
        for (const margin of automatic.split(' ')) {
          if (/^(0px)?$/.test(cloned.style.getPropertyValue(margin))) cloned.style.setProperty(margin, 'auto');
        }
        cloned.removeAttribute(AUTO_MARGIN_ATTRIBUTE);
      }

      // The still under a clip that has been played shows the frame the clip is on.
      const frame = clips.frames[Number(cloned.getAttribute(CLIP_FRAME_ATTRIBUTE) ?? -1)];
      if (frame && cloned.nodeName === 'IMG') {
        (cloned as HTMLImageElement).src = frame.src;
        cloned.style.filter = frame.filter;
        cloned.removeAttribute(CLIP_FRAME_ATTRIBUTE);
      }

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
        if (original instanceof HTMLTextAreaElement && original.scrollTop > 0) scrolledTexts.push({ original, cloned });
      }
    },
    onCloneNode: (cloned) => {
      forgetNotes();
      for (const text of scrolledTexts) text.cloned.replaceWith(scrolledCopy(text.original));
      if (placeholderRules.length === 0) return;
      const style = document.createElement('style');
      style.textContent = placeholderRules.join('\n');
      cloned.appendChild(style);
    },
  }).finally(forgetNotes);
}
