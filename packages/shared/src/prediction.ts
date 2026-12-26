import { stepDowned, stepPlayer, type PlayerState } from './physics.ts';
import type { Arena } from './arena.ts';
import { TICK_DT, TILE, type MovementParams } from './params.ts';
import type { InputMessage, NetPlayer } from './protocol.ts';
import { RULES } from './world.ts';

/** Campos de simulação vindos da rede (schema usa acessores: copiar campo a campo). */
export function copyNetPlayer(n: NetPlayer, into: PlayerState): void {
  into.x = n.x;
  into.y = n.y;
  into.vx = n.vx;
  into.vy = n.vy;
  into.onGround = n.onGround;
  into.onOneWay = n.onOneWay;
  into.coyote = n.coyote;
  into.jumpBuffer = n.jumpBuffer;
  into.jumpHeld = n.jumpHeld;
  into.facing = n.facing > 0 ? 1 : -1;
  into.prevButtons = n.prevButtons;
}

/**
 * Previsão do próprio jogador: aplica cada comando na hora e, a cada estado autoritativo,
 * parte dele e reaplica os comandos que o servidor ainda não confirmou.
 */
export class Predictor {
  readonly state: PlayerState;
  /** Reconciliações que mudaram a posição prevista. */
  corrections = 0;
  /** Derrubado no servidor: os comandos seguem sendo enviados, mas o boneco só cai até pousar. */
  frozen = false;
  private seq = 0;
  private pending: InputMessage[] = [];
  private readonly arena: Arena;
  /** Parâmetros por nível de agilidade; o servidor informa o nível em cada estado. */
  private readonly paramsFor: (speedLevel: number) => MovementParams;
  private params: MovementParams;
  private speedLevel: number;

  /**
   * `lastSeq`: último comando enviado por uma previsão anterior da mesma vaga (troca de arena).
   * A numeração continua de onde parou, porque o servidor descarta `seq` que já viu.
   */
  constructor(arena: Arena, params: MovementParams | ((speedLevel: number) => MovementParams), initial: NetPlayer, lastSeq = 0) {
    this.arena = arena;
    this.seq = Math.max(lastSeq, initial.ack);
    this.paramsFor = typeof params === 'function' ? params : () => params;
    this.speedLevel = initial.speed ?? 0;
    this.params = this.paramsFor(this.speedLevel);
    this.state = {
      x: 0, y: 0, vx: 0, vy: 0, onGround: false, onOneWay: false,
      coyote: 0, jumpBuffer: 0, jumpHeld: false, facing: 1, prevButtons: 0,
    };
    copyNetPlayer(initial, this.state);
  }

  get pendingCount(): number {
    return this.pending.length;
  }

  /** Último `seq` enviado. */
  get lastSeq(): number {
    return this.seq;
  }

  /** Avança um tick com os botões atuais e devolve o comando a enviar ao servidor. */
  tick(buttons: number): InputMessage {
    const input = { seq: ++this.seq, buttons };
    this.pending.push(input);
    this.apply(buttons);
    return input;
  }

  /** Recebe o estado autoritativo do próprio jogador. Devolve true se a previsão precisou ser corrigida. */
  reconcile(server: NetPlayer): boolean {
    const beforeX = this.state.x;
    const beforeY = this.state.y;
    copyNetPlayer(server, this.state);
    this.frozen = server.down;
    if ((server.speed ?? 0) !== this.speedLevel) {
      // Pegou (ou perdeu) agilidade: a reaplicação já usa a velocidade nova, como o servidor.
      this.speedLevel = server.speed ?? 0;
      this.params = this.paramsFor(this.speedLevel);
    }
    this.pending = this.pending.filter((i) => i.seq > server.ack);
    for (const input of this.pending) this.apply(input.buttons);
    const corrected = Math.abs(this.state.x - beforeX) > 0.01 || Math.abs(this.state.y - beforeY) > 0.01;
    if (corrected) this.corrections++;
    return corrected;
  }

  /** Mesma regra do servidor (World.applyInput): derrubado só cai, sem obedecer aos botões. */
  private apply(buttons: number): void {
    if (this.frozen) stepDowned(this.state, buttons, this.arena, this.params);
    else stepPlayer(this.state, buttons, this.arena, this.params);
  }
}

export interface RemoteView {
  id: string;
  slot: number;
  x: number;
  y: number;
  facing: number;
}

/** Qualquer coisa com posição que chega pela rede e é exibida interpolada. */
export interface Positioned {
  id: string;
  x: number;
  y: number;
}

/**
 * Interpolação dos outros jogadores: exibe o passado recente (`delayMs`) entre os dois
 * estados recebidos que o cercam, sem extrapolar.
 */
export class Interpolator<T extends Positioned = RemoteView> {
  private snapshots: Array<{ t: number; players: Map<string, T> }> = [];

  private readonly delayMs: number;
  private readonly keepMs: number;
  private readonly snapDist: number;

  /** `snapDist`: entre dois estados, um salto maior que isso (em pixels) não é interpolado (o marca-página some e aparece). */
  constructor(delayMs = 100, keepMs = 1000, snapDist = Infinity) {
    this.delayMs = delayMs;
    this.keepMs = keepMs;
    this.snapDist = snapDist;
  }

  push(t: number, players: T[]): void {
    this.snapshots.push({ t, players: new Map(players.map((p) => [p.id, { ...p }])) });
    while (this.snapshots.length > 2 && this.snapshots[0]!.t < t - this.keepMs) this.snapshots.shift();
  }

  sample(now: number): T[] {
    const target = now - this.delayMs;
    const snaps = this.snapshots;
    if (snaps.length === 0) return [];
    let i = snaps.length - 1;
    while (i > 0 && snaps[i - 1]!.t > target) i--;
    const b = snaps[i]!;
    const a = snaps[i - 1];
    if (!a || target >= b.t) return [...b.players.values()];
    const k = Math.max(0, Math.min(1, (target - a.t) / (b.t - a.t)));
    return [...b.players.values()].map((pb) => {
      const pa = a.players.get(pb.id);
      if (!pa || Math.hypot(pb.x - pa.x, pb.y - pa.y) > this.snapDist) return pb;
      return { ...pb, x: pa.x + (pb.x - pa.x) * k, y: pa.y + (pb.y - pa.y) * k };
    });
  }
}

/** Quem atirou, como aparece agora na tela: canto do corpo e tamanho dele, em pixels. */
export interface Shooter {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Ponta do pincel com o braço esticado no tiro: distância do centro do corpo (larguras) e altura (alturas do corpo). */
export const BRUSH_REACH = 1.1;
export const BRUSH_HEIGHT = 0.48;

interface Shot extends Shooter {
  t: number;
  facing: number;
}

interface Launch {
  facing: number;
  /** Onde a gota apareceu: a interpolação a segura parada ali até chegar o estado seguinte. */
  x0: number;
  /** Quando ela começou a voar; até lá, fica presa ao pincel. */
  t: number;
  dx: number;
  dy: number;
  /** Tempo de voo até a gota desenhada alcançar a de verdade, em ms. */
  ms: number;
}

const SHOT_MEMORY_MS = 1000;
/** Parte da velocidade da gota gasta para ela voltar à posição de verdade: assim ela segue mais rápida que o boneco. */
const CATCH_UP = 0.35;
const CATCH_UP_BIG = 0.25;
const MIN_CATCH_UP_MS = 150;
const MAX_LEAD = 2.5 * TILE;
const MAX_LIFT = TILE;
/** Diferença, em pixels, abaixo da qual dois disparos explicam a gota igualmente bem: vale o mais antigo. */
const TIE = 0.25 * TILE;

/**
 * Desenho das gotas de quem joga nesta tela. O boneco é previsto na hora, mas a gota só aparece depois da ida e
 * volta da rede e da interpolação: correndo, ele já passou do ponto do tiro e ela surgiria atrás dele. Aqui ela
 * surge na ponta do pincel e alcança a posição de verdade durante o voo. Só muda o desenho: acerto e alcance
 * continuam do servidor.
 */
export class ShotLaunches {
  private shots = new Map<number, Shot[]>();
  private launches = new Map<string, Launch | null>();

  /** O jogador `slot` soltou o ataque agora (se o servidor recusar o tiro, o registro só expira). */
  fire(slot: number, now: number, facing: number, body: Shooter): void {
    const list = (this.shots.get(slot) ?? []).filter((s) => now - s.t < SHOT_MEMORY_MS);
    list.push({ ...body, t: now, facing });
    this.shots.set(slot, list);
  }

  /** As gotas onde devem ser desenhadas. `shooters`: só quem joga nesta tela; `solid`: ponto dentro de parede. */
  place<T extends Positioned & { slot: number; big?: boolean }>(drops: readonly T[], now: number, shooters: ReadonlyMap<number, Shooter>, solid: (x: number, y: number) => boolean): T[] {
    const seen = new Set<string>();
    const out = drops.map((d) => {
      seen.add(d.id);
      const half = ((d.big ? RULES.chargeSize : RULES.dropSize) * TILE) / 2;
      const body = shooters.get(d.slot);
      let l = this.launches.get(d.id);
      if (l === undefined) {
        const facing = this.facingOf(d, half, now);
        l = facing && body ? { facing, x0: d.x, t: now, dx: 0, dy: 0, ms: 1 } : null;
        this.launches.set(d.id, l);
      }
      if (!l) return d;
      if (d.x === l.x0 && body) this.hold(l, d, half, now, body);
      const left = 1 - (now - l.t) / l.ms;
      if (left <= 0) return d;
      // Perto da parede ela não entra: encosta e espera a de verdade.
      for (let k = left; k > 0.05; k -= 0.1) {
        const x = d.x + l.dx * k;
        const y = d.y + l.dy * k;
        if (!solid(x + half, y + half)) return { ...d, x, y };
      }
      return d;
    });
    for (const id of this.launches.keys()) if (!seen.has(id)) this.launches.delete(id);
    return out;
  }

  /** Ainda no pincel: a distância acompanha o boneco. Já à frente dele (parado, sem atraso ou virado), é zero. */
  private hold(l: Launch, d: Positioned & { big?: boolean }, half: number, now: number, body: Shooter): void {
    const lead = Math.min(MAX_LEAD, Math.max(0, (body.x + body.w / 2 - d.x - half) * l.facing + body.w * BRUSH_REACH));
    const speed = d.big ? RULES.chargeSpeed * CATCH_UP_BIG : RULES.dropSpeed * CATCH_UP;
    l.t = now;
    l.dx = lead * l.facing;
    l.dy = lead === 0 ? 0 : Math.max(-MAX_LIFT, Math.min(MAX_LIFT, body.y + body.h * BRUSH_HEIGHT - d.y - half));
    l.ms = Math.max(MIN_CATCH_UP_MS, (lead / (speed * TILE)) * 1000);
  }

  /**
   * Para que lado foi o disparo desta gota; 0 = nenhum. Quem corre, vira e atira de novo tem dois disparos saindo quase
   * do mesmo ponto: vale o que explica melhor onde ela apareceu. As gotas chegam na ordem dos tiros, então o disparo
   * usado e os anteriores a ele não servem para outra.
   */
  private facingOf(d: Positioned & { slot: number; big?: boolean }, half: number, now: number): number {
    const shots = this.shots.get(d.slot) ?? [];
    // Onde o servidor a cria, a partir do centro do corpo, mais o voo até o primeiro estado (1 ou 2 ticks).
    const birth = d.big ? half * 0.4 : half;
    const flown = (d.big ? RULES.chargeSpeed : RULES.dropSpeed) * TILE * TICK_DT * 1.5;
    let found = -1;
    let best = Infinity;
    shots.forEach((s, i) => {
      const ahead = (d.x + half - (s.x + s.w / 2)) * s.facing;
      const off = Math.abs(d.y + half - (s.y + s.h * BRUSH_HEIGHT));
      const miss = Math.abs(ahead - s.w / 2 - birth - flown) + off;
      if (now - s.t >= SHOT_MEMORY_MS || ahead < -TILE / 2 || ahead > 4 * TILE || off > TILE || miss > best - TIE) return;
      found = i;
      best = miss;
    });
    if (found < 0) return 0;
    const { facing } = shots[found]!;
    this.shots.set(d.slot, shots.slice(found + 1));
    return facing;
  }
}
