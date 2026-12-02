import { type CrewMask, GLYPHS, RIG, loadMask, randomFrom } from '@/components/crew/crew-model';

const SOURCE = 'https://github.com/zepedroc/new-portfolio';

/** How wide the crew is drawn, in characters: narrow enough for a console docked to the side. */
const COLUMNS = 52;
/** How many times taller than wide a character of the console is, near enough. */
const CHARACTER_ASPECT = 2.1;
/** A character's box is sampled this many times each way to tell how much of it a figure covers. */
const SAMPLES = 4;

/** The glyphs of the crew that every monospace font has, at the width of its other characters. */
const PLAIN_GLYPHS = Array.from(GLYPHS).filter((glyph) => glyph.charCodeAt(0) < 128);

/** A stretch of a line that is all figure or all glass. */
interface Run {
  text: string;
  glass: boolean;
}

/**
 * The astronaut and the dog as lines of characters, from the mask the home page builds them from:
 * a glyph where a figure fills the character's box, dots along its edge, and the visor's glass
 * apart, to be given a colour of its own.
 */
function portrait({ pixels, columns, rows }: CrewMask): Run[][] {
  const cellWidth = columns / COLUMNS;
  const cellHeight = cellWidth * CHARACTER_ASPECT;
  const lineCount = Math.round(rows / cellHeight);

  const inside = (x: number, y: number) =>
    x >= 0 && y >= 0 && x < columns && y < rows && (pixels[(y * columns + x) * 4] ?? 0) > 127;
  // The mask shows the helmet as a ring around an empty visor: the glass is the hole in it.
  const scaleX = columns / RIG.columns;
  const scaleY = rows / RIG.rows;
  const visorX = (RIG.visor.centre[0] + 0.5) * scaleX;
  const visorY = (RIG.visor.centre[1] + 0.5) * scaleY;
  const onGlass = (x: number, y: number) =>
    !inside(x, y) && Math.hypot(x + 0.5 - visorX, y + 0.5 - visorY) < RIG.visor.radius * scaleX;

  // The same seed as the cloud: the first day of the first job.
  const random = randomFrom(20180201);
  const lines: Run[][] = [];

  for (let line = 0; line < lineCount; line++) {
    const runs: Run[] = [];
    for (let column = 0; column < COLUMNS; column++) {
      let figure = 0;
      let glass = 0;
      for (let sy = 0; sy < SAMPLES; sy++) {
        for (let sx = 0; sx < SAMPLES; sx++) {
          const x = Math.floor((column + (sx + 0.5) / SAMPLES) * cellWidth);
          const y = Math.floor((line + (sy + 0.5) / SAMPLES) * cellHeight);
          if (inside(x, y)) figure++;
          else if (onGlass(x, y)) glass++;
        }
      }
      const covered = figure / (SAMPLES * SAMPLES);
      const glyph = PLAIN_GLYPHS[Math.floor(random() * PLAIN_GLYPHS.length)] ?? '#';
      const isGlass = covered < 0.55 && glass / (SAMPLES * SAMPLES) >= 0.5;
      const character = covered >= 0.55 ? glyph : isGlass ? '~' : covered >= 0.25 ? ':' : covered > 0 ? '.' : ' ';

      const last = runs[runs.length - 1];
      if (last && last.glass === isGlass) last.text += character;
      else runs.push({ text: character, glass: isGlass });
    }
    lines.push(runs);
  }

  // Nothing but sky above or below the two is left out.
  const blank = (runs: Run[]) => runs.every((run) => run.text.trim() === '');
  while (lines[0] && blank(lines[0])) lines.shift();
  while (lines.length > 0 && blank(lines[lines.length - 1] ?? [])) lines.pop();
  return lines;
}

/**
 * Say hello in the browser's console to whoever opens it: the crew of the home page in
 * characters, an entry of the log, and where the source and the contact page are.
 *
 * No background is set and the text keeps the console's own colour, so that it reads in a light
 * console as in a dark one; the accent does in both.
 */
export async function greet(): Promise<void> {
  const mask = await loadMask();
  if (!mask) return;

  const accent = getComputedStyle(document.documentElement).getPropertyValue('--turn-accent').trim();
  // Unbroken: a line of the crew that wrapped in a narrow console would take the picture apart.
  const art = 'font-family: monospace; font-size: 12px; line-height: 1.2; white-space: pre;';
  const styles = {
    figure: `${art} color: hsl(${accent});`,
    glass: `${art} color: hsl(${accent} / 0.4);`,
    label: `font-family: monospace; font-size: 11px; line-height: 3; letter-spacing: 0.22em; color: hsl(${accent});`,
    title: 'font-family: system-ui, sans-serif; font-size: 22px; font-weight: 200; line-height: 1.4;',
    // An empty style is the console's own.
    plain: '',
  };

  // A message is a format, where each %c takes the next style, and the styles after it.
  let format = '';
  const used: string[] = [];
  const write = (text: string, style: string) => {
    format += `%c${text.replaceAll('%', '%%')}`;
    used.push(style);
  };

  for (const runs of portrait(mask)) {
    for (const run of runs) write(run.text, run.glass ? styles.glass : styles.figure);
    write('\n', styles.figure);
  }
  write('MISSION LOG · ENTRY 00\n', styles.label);
  write('You found the service hatch.\n', styles.title);
  write(`\nSource   ${SOURCE}\nContact  ${window.location.origin}/contact`, styles.plain);

  console.log(format, ...used);
}
