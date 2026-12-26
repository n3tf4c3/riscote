import './capa.css';
import { GROUND, LEDGES, STAGE_H, STAGE_W, logoSvg, palcoSvg, pincelSvg } from './art/capa';
import { carregarPecas, pintarRiscote } from './art/boneco';
import { RISCOTE_K } from './art/riscote';
import { INK, BOIL } from './art/svg';
import { artSize, boilKey, commonSpecs, rasterSvg, tracaKey, type ArtSpec } from './art/textures';
import { GIZ_JOGAVEL } from './art/giz';
import { el } from './dom';
import { PLAYER_COLORS } from './draw';
import { Movimento } from './movimento';

// Capa: a tela antes de entrar numa sala. Só enfeite; nenhuma regra do jogo passa por aqui.
// A cena reaproveita os desenhos do jogo e roda num ciclo fixo: o riscote vermelho encharca a traça
// até ela virar bola e chuta; os outros pulam, correm e piscam nas plataformas.

/** Unidades do palco por pixel do mundo: os desenhos ficam ~3× maiores que no jogo. */
const SCALE = 3.6;
const CYCLE = 10.5;
const SHOTS = [3.2, 4.2, 5.2, 6.2];
const SHOT_FLIGHT = 0.45;
const SHOOTER_X = 150;
const TRACA_X = 470;
/** Altura do pincel do riscote atirando acima dos pés, em unidades do palco. */
const HAND = 48;

interface Look {
  key: string;
  x: number;
  y: number;
  flip?: boolean;
  rot?: number;
  opacity?: number;
  scale?: number;
}

/** Riscote no palco: onde está e o que acabou de fazer; o gesto sai do mesmo motor do jogo (movimento.ts). */
interface Riscote {
  slot: number;
  x: number;
  y: number;
  flip?: boolean;
  noAr?: boolean;
  /** Segundos do ciclo desde o último tiro e o último chute. */
  tiro?: number;
  chute?: number;
  /** Carga do tiro (0 a 1): o preparo antes de cada disparo. */
  carga?: number;
}

type Actor = (t: number) => Look | Riscote | null;

const lerp = (a: number, b: number, p: number) => a + (b - a) * Math.min(1, Math.max(0, p));

/** Riscote que atira na traça, corre para chutar a bola e volta. */
const shooter: Actor = (t) => {
  const c = t % CYCLE;
  const base = { slot: 0, y: GROUND, chute: c - 7.38 };
  if (c >= 6.8 && c < 7.9) return { ...base, x: lerp(SHOOTER_X, 390, (c - 6.8) / 0.6) };
  if (c >= 7.9 && c < 8.9) return { ...base, x: lerp(390, SHOOTER_X, c - 7.9), flip: true };
  const ultimo = SHOTS.filter((s) => c >= s).at(-1);
  const proximo = SHOTS.find((s) => c < s);
  return {
    ...base,
    x: SHOOTER_X,
    ...(ultimo === undefined ? {} : { tiro: c - ultimo }),
    carga: proximo !== undefined && proximo - c < 0.35 ? 0.4 * (1 - (proximo - c) / 0.35) + 0.05 : 0,
  };
};

const hitsAt = (c: number) => SHOTS.filter((s) => c >= s + SHOT_FLIGHT).length;

const traca: Actor = (t) => {
  const c = t % CYCLE;
  if (c >= 6.7) return null;
  if (c < 3) return { key: tracaKey(Math.floor(c * 9)), x: lerp(STAGE_W + 80, TRACA_X, c / 3), y: GROUND, flip: true };
  // Encharcada, anda cada vez mais devagar.
  return { key: tracaKey(Math.floor(c * (4 - hitsAt(c)))), x: TRACA_X, y: GROUND, flip: true };
};

const tracaSoak: Actor = (t) => {
  const c = t % CYCLE;
  const hits = hitsAt(c);
  if (c >= 6.7 || hits === 0) return null;
  return { key: 'traca-tinta', x: TRACA_X, y: GROUND, flip: true, opacity: hits * 0.24 };
};

const gota: Actor = (t) => {
  const c = t % CYCLE;
  const shot = SHOTS.find((s) => c >= s && c < s + SHOT_FLIGHT);
  if (shot === undefined) return null;
  const p = (c - shot) / SHOT_FLIGHT;
  return { key: 'gota', x: lerp(SHOOTER_X + 58, TRACA_X - 70, p), y: GROUND - HAND + 6 * p * p, scale: 0.6 };
};

const splash: Actor = (t) => {
  const c = t % CYCLE;
  const shot = SHOTS.findIndex((s) => c >= s + SHOT_FLIGHT && c < s + SHOT_FLIGHT + 0.3);
  if (shot >= 0) {
    const p = (c - SHOTS[shot]! - SHOT_FLIGHT) / 0.3;
    return { key: `respingo-azul-${shot % 2}`, x: TRACA_X - 66, y: GROUND - HAND + 8, opacity: 1 - p, scale: 0.7 + 0.5 * p };
  }
  if (c >= 6.7 && c < 7.1) {
    const p = (c - 6.7) / 0.4;
    return { key: 'respingo-azul-1', x: TRACA_X, y: GROUND - 45, opacity: 1 - p, scale: 1.2 + p };
  }
  return null;
};

const bola: Actor = (t) => {
  const c = t % CYCLE;
  if (c < 6.7 || c >= 9.4) return null;
  if (c < 7.5) return { key: 'bola', x: TRACA_X, y: GROUND - 45, rot: 6 * Math.sin(c * 20) };
  const x = lerp(TRACA_X, STAGE_W + 120, (c - 7.5) / 1.9);
  return { key: 'bola', x, y: GROUND - 45, rot: ((x - TRACA_X) / 40) * (180 / Math.PI) };
};

/** Pulinho no lugar. */
function hopper(slot: number, x: number, y: number, period: number, offset: number): Actor {
  return (t) => {
    const p = ((t + offset) % period) / 0.8;
    return p >= 1 ? { slot, x, y } : { slot, x, y: y - 280 * p * (1 - p), noAr: true };
  };
}

/** Vai e volta na plataforma, com uma pausa em cada ponta. */
function pacer(slot: number, x0: number, x1: number, y: number): Actor {
  const run = 1.4;
  const rest = 1.1;
  return (t) => {
    const c = t % (2 * (run + rest));
    const going = c < run + rest;
    const k = Math.min(1, (going ? c : c - run - rest) / run);
    return { slot, x: going ? lerp(x0, x1, k) : lerp(x1, x0, k), y, flip: k < 1 ? !going : going };
  };
}

const standing = (slot: number, x: number, y: number, flip: boolean): Actor => () => ({ slot, x, y, flip });

const saltador: Actor = (t) => {
  const c = t % 1.5;
  const x = 520;
  const y = LEDGES.meio.y;
  if (c >= 0.7) return { key: 'saltador', x, y, flip: true };
  const p = c / 0.7;
  return { key: 'saltador-ar', x, y: y - 180 * p * (1 - p), flip: true };
};

const pote: Actor = (t) => ({ key: 'item-1', x: 432, y: LEDGES.meio.y - 4 - 4 * Math.abs(Math.sin(t * 2.2)) });

const borrao: Actor = (t) => ({
  key: 'borrao',
  x: 890 + 14 * Math.sin(t * 0.6),
  y: 48 + 8 * Math.sin(t * 1.1),
  opacity: 0.92,
});

const ACTORS: Actor[] = [
  borrao,
  saltador,
  pote,
  standing(2, 120, LEDGES.esquerda.y, false),
  hopper(3, 250, LEDGES.esquerda.y, 1.9, 0),
  pacer(1, 800, 920, LEDGES.direita.y),
  standing(4, 720, LEDGES.direita.y, true),
  traca,
  tracaSoak,
  shooter,
  bola,
  gota,
  splash,
];

/** Os quadros usados pela cena, para carregar antes de começar. */
function usedKeys(): string[] {
  const base = ['traca-tinta', 'gota', 'bola', 'saltador', 'saltador-ar', 'item-1', 'borrao', 'respingo-azul-0', 'respingo-azul-1'];
  for (let f = 0; f < 3; f++) base.push(tracaKey(f));
  return base;
}

let running = false;
let frame = 0;
let render: ((t: number) => void) | null = null;
/** Todos os bonecos do palco já rasterizados (ou desistidos). */
let ready: Promise<unknown> = Promise.resolve();

/** Monta a capa uma vez: logotipo, palco e bonecos; o pincel dos botões vai para o CSS. */
function mount(): void {
  el('logo-arte').innerHTML = logoSvg();
  const root = document.documentElement.style;
  const bg = (svg: string) => `url("data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg.replace('<svg ', '<svg preserveAspectRatio="none" '))}")`;
  root.setProperty('--pincel-tinta', bg(pincelSvg(INK)));
  root.setProperty('--pincel-azul', bg(pincelSvg('#2f6fd6')));

  const stage = el('palco');
  const floor = new Image();
  floor.className = 'palco-fundo';
  floor.alt = '';
  floor.src = svgUrl(palcoSvg());
  stage.append(floor);
  // O palco ganha o giz das arenas: rasterizado uma vez no tamanho da tela e trocado quando fica pronto.
  const fw = Math.round(stage.clientWidth * devicePixelRatio);
  if (fw > 0) {
    void rasterSvg(palcoSvg(), fw, Math.round((fw * STAGE_H) / STAGE_W), GIZ_JOGAVEL)
      .then((c) => c.toBlob((b) => b && (floor.src = URL.createObjectURL(b))))
      .catch(() => undefined);
  }

  // Os bonecos vão num canvas só, a partir de bitmaps feitos uma vez (na fila de rasterização do jogo).
  // Trocar o src de imagens SVG com filtro a cada quadro refazia o desenho e deixava a capa a ~10 qps no celular.
  const canvas = document.createElement('canvas');
  canvas.className = 'palco-atores';
  stage.append(canvas);
  const ctx = canvas.getContext('2d');
  // Pixels do aparelho por unidade do palco, medidos ao montar; acima de 2 a diferença não aparece.
  const unit = Math.min(2, (stage.clientWidth * devicePixelRatio) / STAGE_W) || 1;
  const specs = new Map<string, ArtSpec>(commonSpecs(PLAYER_COLORS).map((s) => [s.key, s]));
  const art = (key: string, v: number) => specs.get(boilKey(key, v)) ?? specs.get(key);
  const bitmaps = new Map<string, HTMLCanvasElement>();
  const jobs: Promise<unknown>[] = [];
  // A variação 0 de todos primeiro: a cena aparece inteira antes de a linha viva completar.
  for (let v = 0; v < BOIL; v++) for (const key of usedKeys()) {
    const spec = art(key, v);
    if (!spec || bitmaps.has(spec.key) || (v > 0 && spec.key === key)) continue;
    const size = artSize(spec);
    jobs.push(
      rasterSvg(spec.svg, Math.ceil(size.w * SCALE * unit), Math.ceil(size.h * SCALE * unit))
        .then((c) => bitmaps.set(spec.key, c))
        .catch(() => undefined),
    );
  }
  let pecas: Awaited<ReturnType<typeof carregarPecas>> | null = null;
  jobs.push(
    carregarPecas(PLAYER_COLORS, RISCOTE_K * SCALE * unit)
      .then((p) => (pecas = p))
      .catch(() => undefined),
  );
  ready = Promise.all(jobs);

  // Cada riscote do palco anda pelo motor do jogo, com a velocidade medida entre um quadro e outro.
  const vivos = new Map<number, { mov: Movimento; x: number; y: number; t: number }>();
  const pintar = (c: CanvasRenderingContext2D, r: Riscote, t: number, px: number, above: number) => {
    let v = vivos.get(r.slot);
    if (!v) vivos.set(r.slot, (v = { mov: new Movimento(r.slot), x: r.x, y: r.y, t }));
    const dt = t - v.t;
    const vel = (d: number) => (dt > 0 && dt < 0.25 ? d / SCALE / dt : 0);
    const now = t * 1000;
    const quadro = v.mov.passo({
      now, x: r.x / SCALE, vx: vel(r.x - v.x), vy: vel(r.y - v.y), onGround: !r.noAr, down: false, facing: r.flip ? -1 : 1,
      shotAt: r.tiro === undefined ? -Infinity : now - r.tiro * 1000,
      kickAt: r.chute === undefined || r.chute < 0 ? -Infinity : now - r.chute * 1000,
      shotBig: false, charge: r.carga ?? 0, cheerUntil: -Infinity,
    });
    v.x = r.x;
    v.y = r.y;
    v.t = t;
    if (!pecas) return;
    const k = RISCOTE_K * SCALE * px;
    c.save();
    c.translate(r.x * px, (r.y + above) * px);
    c.scale((r.flip ? -k : k) * quadro.sx, k * quadro.sy);
    pintarRiscote(c, pecas, r.slot, PLAYER_COLORS[r.slot]!, quadro.postura, quadro.detalhes);
    c.restore();
  };

  render = (t) => {
    if (!ctx) return;
    const w = Math.round(canvas.clientWidth * devicePixelRatio);
    const h = Math.round(canvas.clientHeight * devicePixelRatio);
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    ctx.clearRect(0, 0, w, h);
    const px = w / STAGE_W;
    // O canvas começa 40% acima do palco, onde os pulos e o borrão passam.
    const above = 0.4 * STAGE_H;
    // Linha viva: a mesma troca de variação do jogo, ~9 por segundo.
    const v = Math.floor(t * 9) % BOIL;
    for (const actor of ACTORS) {
      const look = actor(t);
      if (look && 'slot' in look) {
        pintar(ctx, look, t, px, above);
        continue;
      }
      const spec = look && art(look.key, v);
      // Variação ainda a caminho: vale a 0.
      const bitmap = look && spec && (bitmaps.get(spec.key) ?? bitmaps.get(look.key));
      if (!look || !spec || !bitmap) continue;
      const size = artSize(spec);
      const s = look.scale ?? 1;
      const aw = size.w * SCALE * s;
      const ah = size.h * SCALE * s;
      const ox = look.flip ? 1 - spec.ox : spec.ox;
      ctx.save();
      ctx.globalAlpha = look.opacity ?? 1;
      ctx.translate((look.x - ox * aw + aw / 2) * px, (look.y - spec.oy * ah + ah / 2 + above) * px);
      // Mesma ordem do CSS de antes (scaleX e depois rotate, em torno do centro).
      if (look.flip) ctx.scale(-1, 1);
      if (look.rot) ctx.rotate((look.rot * Math.PI) / 180);
      ctx.drawImage(bitmap, (-aw / 2) * px, (-ah / 2) * px, aw * px, ah * px);
      ctx.restore();
    }
  };
}

/** Endereço curto (blob) para o SVG do fundo do palco. */
function svgUrl(svg: string): string {
  return URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
}

const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

function loop(now: number): void {
  if (!running) return;
  render?.(now / 1000);
  frame = requestAnimationFrame(loop);
}

/** Liga a capa (fora de sala) ou desliga (dentro da partida); desligada, a animação para. */
export function setCover(on: boolean): void {
  document.body.classList.toggle('inicio', on);
  if (on && !render) mount();
  if (on === running) return;
  running = on;
  if (!on) {
    cancelAnimationFrame(frame);
    return;
  }
  if (reducedMotion()) {
    // Sem animação: um quadro parado no meio da ação, quando os bonecos estiverem prontos.
    running = false;
    void ready.then(() => render?.(5.5));
    return;
  }
  frame = requestAnimationFrame(loop);
}
