const FIRST_STROKE = 4.75;
const REPEAT = 16;

export function smoothstep(from: number, to: number, value: number) {
  const t = Math.min(1, Math.max(0, (value - from) / (to - from)));
  return t * t * (3 - 2 * t);
}

export function routineAt(time: number) {
  const t = (time - FIRST_STROKE) % REPEAT;
  const stroke = smoothstep(0, 0.95, t) * smoothstep(4.85, 3.95, t);
  // Two strokes. Keep the glove at the front of the head when approaching and leaving.
  const phase = (Math.min(3, Math.max(0, t - 0.95)) * 4 * Math.PI) / 3;
  const lift = Math.max(0, -Math.sin(phase));
  const press = Math.max(0, Math.sin(phase));
  const travel = 0.5 - 0.5 * Math.cos(phase);
  const curious = smoothstep(7.35, 7.85, t) * smoothstep(9.65, 8.75, t);
  return { stroke, lift, press, travel, curious };
}
