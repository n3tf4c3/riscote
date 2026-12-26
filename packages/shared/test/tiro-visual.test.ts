import { describe, expect, it } from 'vitest';
import {
  BRUSH_REACH, BTN_ATTACK, BTN_JUMP, BTN_LEFT, BTN_RIGHT, CHARGE_TICKS, Interpolator, RULES, SOLID, ShotLaunches, TICK_DT, TILE,
  World, cellAt, createPlayer, movementParams, parseArena, stepPlayer, type Positioned,
} from '../src/index.ts';

// Correndo, a gota precisa ser vista saindo do pincel, e não de onde o boneco estava quando atirou.
const LARGURA = 60;
const vazia = '#' + '.'.repeat(LARGURA - 2) + '#';
const ARENA = parseArena('tiro-visual', 'Teste do tiro', [
  ...Array.from({ length: 9 }, () => vazia),
  '#TPPPPP' + '.'.repeat(LARGURA - 9) + 'T#',
  '#'.repeat(LARGURA),
]);
const params = movementParams('medio');
const W = params.playerWidth * TILE;
const H = params.playerHeight * TILE;
type Gota = Positioned & { slot: number; big: boolean };
interface Visto { frente: number; crua: number; x: number; real: number; t: number; dentro: boolean }

/** Cliente previsto na hora e servidor de verdade, com `atraso` ticks em cada sentido e estados a cada 2 ticks. */
function jogar(atraso: number, botoes: (t: number) => number, x0 = 5 * TILE, ticks = 150, facing = 1) {
  const world = new World(ARENA, 1, { waves: false, difficulty: 'medio' });
  const p = world.addPlayer('p0', 0);
  p.body.x = x0;
  p.body.facing = facing > 0 ? 1 : -1;
  const eu = { ...createPlayer(ARENA.playerSpawns[0]!, params), ...p.body };
  const gotas = new Interpolator<Gota>();
  const tiros = new ShotLaunches();
  const chegando: Array<{ em: number; gotas: Gota[] }> = [];
  const vistos = new Map<string, Visto[]>();
  let antes = 0;
  for (let t = 0; t < ticks; t++) {
    const now = t * TICK_DT * 1000;
    const b = botoes(t);
    stepPlayer(eu, b, ARENA, params);
    const corpo = { x: eu.x, y: eu.y, w: W, h: H };
    if (antes & BTN_ATTACK && !(b & BTN_ATTACK)) tiros.fire(0, now, eu.facing, corpo);
    antes = b;
    if (t >= atraso) world.applyInput('p0', botoes(t - atraso));
    world.step();
    if (t % 2 === 0) chegando.push({ em: t + atraso, gotas: [...world.drops.values()].map((d) => ({ id: String(d.id), slot: 0, x: d.x, y: d.y, big: d.big })) });
    while (chegando[0] && chegando[0].em <= t) gotas.push(now, chegando.shift()!.gotas);
    const cruas = gotas.sample(now);
    tiros.place(cruas, now, new Map([[0, corpo]]), (x, y) => cellAt(ARENA, Math.floor(x / TILE), Math.floor(y / TILE)) === SOLID).forEach((d, i) => {
      const meia = ((d.big ? RULES.chargeSize : RULES.dropSize) * TILE) / 2;
      const lista = vistos.get(d.id) ?? [];
      lista.push({
        frente: d.x + meia - (eu.x + W / 2), crua: cruas[i]!.x + meia - (eu.x + W / 2), x: d.x, real: cruas[i]!.x, t,
        dentro: cellAt(ARENA, Math.floor((d.x + meia) / TILE), Math.floor((d.y + meia) / TILE)) === SOLID,
      });
      vistos.set(d.id, lista);
    });
  }
  return [...vistos.values()];
}

const toque = (dir: number, solta = 40) => (t: number) => dir | (t >= solta - 3 && t < solta ? BTN_ATTACK : 0);
const PONTA = W * BRUSH_REACH;

describe('gota desenhada na ponta do pincel', () => {
  it.each([[1, BTN_RIGHT, 5], [-1, BTN_LEFT, 50]] as const)('correndo (%i), surge no pincel em qualquer atraso, sem recuar nem ser ultrapassada', (dir, botao, col) => {
    for (const atraso of [0, 1, 3, 6]) {
      const [g, ...outras] = jogar(atraso, toque(botao), col * TILE, 150, dir);
      expect(outras).toEqual([]);
      expect(g!.length).toBeGreaterThan(10);
      expect(g![0]!.frente * dir).toBeGreaterThanOrEqual(PONTA - 0.01);
      for (const [i, q] of g!.entries()) {
        expect(q.frente * dir).toBeGreaterThan(W / 2);
        if (i > 0) expect((q.x - g![i - 1]!.x) * dir).toBeGreaterThanOrEqual(-0.01);
      }
      // Com atraso, a posição crua nasce mesmo antes do pincel: é o defeito que isto corrige.
      expect(g![0]!.crua * dir).toBeLessThan(PONTA);
      if (atraso >= 3) expect(g![0]!.crua * dir).toBeLessThan(W / 2);
    }
  });

  it('a tinta concentrada também sai do pincel e termina na posição de verdade', () => {
    const [g] = jogar(3, (t) => (t < CHARGE_TICKS ? 0 : BTN_RIGHT) | (t < CHARGE_TICKS + 20 ? BTN_ATTACK : 0), 5 * TILE, CHARGE_TICKS + 110);
    expect(g![0]!.frente).toBeGreaterThanOrEqual(PONTA - 0.01);
    expect(g!.every((q) => q.frente > W / 2)).toBe(true);
    expect(g!.at(-1)!.x).toBeCloseTo(g!.at(-1)!.real, 3);
  });

  it('não entra na parede', () => {
    for (const col of [44, 46, 48, 50, 51, 52]) for (const g of jogar(6, toque(BTN_RIGHT, 20), col * TILE)) expect(g.some((q) => q.dentro)).toBe(false);
  });

  it('virar ou pular depois do tiro não puxa a gota para trás', () => {
    for (const depois of [BTN_LEFT, BTN_RIGHT | BTN_JUMP]) {
      const [g] = jogar(4, (t) => (t < 41 ? toque(BTN_RIGHT)(t) : depois), 10 * TILE);
      g!.forEach((q, i) => { if (i > 0) expect(q.x).toBeGreaterThanOrEqual(g![i - 1]!.x - 0.01); });
    }
  });

  it('atirando para um lado e logo para o outro, cada gota sai para o lado em que voa', () => {
    const erradas: string[] = [];
    for (const atraso of [0, 1, 3, 6, 9]) for (let vira = 21; vira <= 44; vira++) for (let solta = vira + 1; solta <= vira + 40; solta++) {
      const botoes = (t: number) => (t < vira ? BTN_RIGHT : BTN_LEFT) | (t === 19 || t === solta - 1 ? BTN_ATTACK : 0);
      for (const g of jogar(atraso, botoes, 25 * TILE, 110)) {
        const voo = Math.sign(g.at(-1)!.real - g[0]!.real);
        if (voo && g.some((q) => (q.x - q.real) * voo < -0.01)) erradas.push(`atraso ${atraso}, vira ${vira}, solta ${solta}, voo ${voo}`);
      }
    }
    expect(erradas).toEqual([]);
  });

  it('gota de quem não joga nesta tela fica onde o servidor mandou', () => {
    const d = { id: '7', slot: 2, x: 100, y: 50 };
    expect(new ShotLaunches().place([d], 0, new Map(), () => false)).toEqual([d]);
  });
});
