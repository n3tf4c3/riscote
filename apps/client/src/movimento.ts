import { DE_PE, type Detalhes, type Postura, type Rosto } from './art/riscote';

// Movimento dos riscotes (desde 2026-12-25): a cada quadro, a postura contínua do boneco articulado, a
// partir do que a simulação já mostrou. Só enfeite: não muda posição, caixa, regra nem tempo.
//
// Três camadas, de baixo para cima:
// 1. corpo inteiro: parado, corrida, ar, freada, chute, comemoração, derrubado; trocar de uma para outra
//    mistura as posturas em vez de cortar;
// 2. da cintura para cima: carga e tiro, por cima de qualquer uma das de baixo (atirar correndo ou no ar
//    não congela as pernas);
// 3. peso: o corpo afunda no pouso, e cachecol, cabelo, antena e chapéu seguem em molas, atrasados.

export interface Entrada {
  now: number;
  x: number;
  vx: number;
  vy: number;
  onGround: boolean;
  down: boolean;
  facing: number;
  /** Instantes (de `now`) do último tiro e chute; `-Infinity` = nunca. */
  shotAt: number;
  kickAt: number;
  /** O último tiro foi o carregado. */
  shotBig: boolean;
  /** Carga do tiro, de 0 (solto) a 1 (cheia). */
  charge: number;
  cheerUntil: number;
}

/** O que aconteceu neste quadro, para poeira e sons. */
export type Evento = 'pouso' | 'pulo' | 'virada' | 'freada' | 'derrubado' | 'levantou';

export interface Quadro {
  postura: Postura;
  detalhes: Detalhes;
  /** Compressão e esticamento do desenho inteiro. */
  sx: number;
  sy: number;
}

const CAMPOS = Object.keys(DE_PE) as Array<keyof Postura>;
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
/** 0 → 1 suave entre `a` e `b`. */
const rampa = (v: number, a: number, b: number) => {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
const some = (t: number) => (t >= 1 ? 0 : (1 - t) * (1 - t));
const em = (p: Partial<Postura>): Postura => ({ ...DE_PE, ...p });

function mistura(a: Postura, b: Postura, k: number): Postura {
  if (k <= 0) return a;
  if (k >= 1) return b;
  const out = { ...a };
  for (const c of CAMPOS) out[c] = a[c] + (b[c] - a[c]) * k;
  return out;
}

type Chave = readonly [ms: number, postura: Postura, curva?: (t: number) => number];
const seco = (t: number) => 1 - (1 - t) ** 3;
const macio = (t: number) => t * t * (3 - 2 * t);

/** Postura no instante `t` de uma sequência de quadros-chave; a curva é a da chegada em cada um. */
function linha(chaves: readonly Chave[], t: number): Postura {
  let antes = chaves[0]!;
  for (const c of chaves) {
    if (t < c[0]) return mistura(antes[1], c[1], (c[2] ?? macio)((t - antes[0]) / Math.max(1, c[0] - antes[0])));
    antes = c;
  }
  return antes[1];
}

// ---------------------------------------------------------------- posturas

/** Pixels do mundo por ciclo de corrida (duas passadas). */
const CICLO = 50;

/**
 * Corrida: o pincel vai em pé na mão, como uma tocha, para só o tiro apontar para a frente. Cada pé apoia, arrasta para trás, sobe dobrado e volta à frente; o quadril cai no apoio.
 */
function corrida(fase: number): Postura {
  const pe = (f: number): [number, number, number] => {
    const p = f - Math.floor(f);
    if (p < 0.42) {
      const k = p / 0.42;
      return [36 - 70 * k, k > 0.75 ? 6 * (k - 0.75) * 4 : 0, k < 0.2 ? -18 * (1 - k * 5) : k > 0.6 ? 45 * (k - 0.6) * 2.5 : 0];
    }
    const k = (p - 0.42) / 0.58;
    return [-34 - 8 * Math.sin(Math.PI * Math.min(1, k * 1.6)) + 70 * macio(k), 6 + 30 * Math.sin(Math.PI * k ** 0.8) - 6 * k, 45 + 25 * Math.sin(Math.PI * k) - 63 * k];
  };
  const [f1x, f1y, f1a] = pe(fase);
  const [f0x, f0y, f0a] = pe(fase + 0.5);
  const giro = Math.PI * 2 * fase;
  const braco = Math.cos(giro);
  return {
    hx: 2, hy: 3 + 5.5 * Math.cos(giro * 2 - 0.9), lean: 13 + 2.5 * Math.cos(giro * 2), tilt: -5 - 2.5 * Math.cos(giro * 2 - 1.2), hd: 1.5 * Math.cos(giro * 2 - 1.6),
    f0x, f0y, f0a, f1x, f1y, f1a,
    a0u: 46 * braco - 8, a0f: 46 * braco + 62, a1u: -40 * braco - 4, a1f: -30 * braco + 78, pulso: 48 + 12 * Math.sin(giro),
  };
}

const SOBE = em({ hy: -8, lean: 5, tilt: -10, f0x: -20, f0y: 2, f0a: 62, f1x: 24, f1y: 22, f1a: 24, a0u: -78, a0f: -112, a1u: 128, a1f: 150 });
const TOPO = em({ hy: -4, lean: 3, tilt: -2, f0x: -18, f0y: 28, f0a: 38, f1x: 26, f1y: 26, f1a: 8, a0u: -92, a0f: -78, a1u: 74, a1f: 118, pulso: 22 });
const CAI = em({ hy: -8, lean: -5, tilt: 7, f0x: -15, f0y: 8, f0a: 22, f1x: 19, f1y: 2, f1a: -12, a0u: -122, a0f: -150, a1u: 124, a1f: 152 });
const FREADA = em({ hx: -7, hy: 10, lean: -20, tilt: 8, f0x: -20, f1x: 40, f1y: 1, f1a: -24, a0u: -70, a0f: -44, a1u: 58, a1f: 112, pulso: 34 });
const SENTADO = em({ hx: -8, hy: 41, lean: -7, tilt: 9, hd: 4, f0x: 38, f0y: 1, f0a: -58, f1x: 48, f1y: 0, f1a: -64, a0u: -38, a0f: -14, a1u: 22, a1f: 52, pulso: 26 });

const CHUTE: readonly Chave[] = [
  [0, em({ hx: -5, hy: 7, lean: 8, f0x: -4, f1x: -16, f1y: 6, f1a: 30, a0u: 26, a0f: 60, a1u: -26, a1f: 4 })],
  // Arma: a perna recua dobrada e o corpo se fecha.
  [70, em({ hx: -5, hy: 5, lean: 12, tilt: -8, f0x: -2, f1x: -42, f1y: 34, f1a: 66, a0u: 62, a0f: 100, a1u: -66, a1f: -42 }), seco],
  // Acerta: varre para a frente, com o corpo jogado para trás.
  [118, em({ hx: 2, hy: -2, lean: -20, tilt: 10, f0x: -4, f0a: 12, f1x: 64, f1y: 36, f1a: -26, a0u: -72, a0f: -56, a1u: 56, a1f: 96 }), seco],
  // Acompanha: a perna sobe mais e o pé de apoio sai do chão.
  [190, em({ hx: 4, hy: -11, lean: -24, tilt: 12, f0x: -2, f0y: 9, f0a: 30, f1x: 52, f1y: 58, f1a: -48, a0u: -98, a0f: -92, a1u: 84, a1f: 122 })],
  [290, em({ hx: 3, hy: 8, lean: 6, f0x: -14, f1x: 26, f1y: 0, f1a: -4, a0u: -30, a0f: 0, a1u: 26, a1f: 60 })],
  [360, DE_PE],
];
const CHUTE_FIM = 360;

/** Derrubado: o tranco joga para trás, cai sentado, quica e fica tonto. */
const QUEDA: readonly Chave[] = [
  [0, em({ hy: -10, lean: -18, tilt: -14, f0x: 6, f0y: 14, f1x: 34, f1y: 26, f1a: -40, a0u: -96, a0f: -120, a1u: 104, a1f: 136 })],
  [110, em({ hx: -10, hy: -14, lean: -32, tilt: -16, f0x: 26, f0y: 30, f0a: -50, f1x: 46, f1y: 44, f1a: -60, a0u: -120, a0f: -140, a1u: 124, a1f: 150 }), seco],
  [260, { ...SENTADO, hy: 45, hd: 10, tilt: 20, f0y: 16, f1y: 22, a0u: -56, a1u: 50, a1f: 84 }, (t) => t * t],
  [360, { ...SENTADO, hy: 33, hd: 0, tilt: 2, f0y: 6, f1y: 9 }],
  [470, SENTADO, (t) => t * t],
];

// Da cintura para cima: só estes campos valem na camada do tiro.
type Tronco = Pick<Postura, 'lean' | 'tilt' | 'a0u' | 'a0f' | 'a1u' | 'a1f' | 'pulso' | 'hx'>;
const TRONCO = ['lean', 'tilt', 'a0u', 'a0f', 'a1u', 'a1f', 'pulso', 'hx'] as const satisfies ReadonlyArray<keyof Postura>;
/** Carregando: pincel recuado, apontando para trás, a outra mão à frente mirando. */
const CARGA = em({ hx: -4, lean: -7, tilt: 7, a0u: 48, a0f: 84, a1u: -60, a1f: -72, pulso: -8 });
const TIRO: readonly Chave[] = [
  [0, em({ hx: -2, lean: 2, tilt: 2, a0u: 20, a0f: 50, a1u: 34, a1f: 40, pulso: -24 })],
  [40, em({ hx: 5, lean: 13, tilt: -7, a0u: -52, a0f: -30, a1u: 92, a1f: 96, pulso: 12 }), seco],
  // Coice: o braço sobe e o corpo volta.
  [105, em({ hx: -4, lean: -9, tilt: 5, a0u: -34, a0f: 4, a1u: 104, a1f: 126, pulso: 14 }), seco],
  [175, em({ hx: 0, lean: 3, tilt: 0, a0u: -20, a0f: 8, a1u: 72, a1f: 84, pulso: 0 })],
  [270, DE_PE],
];
const TIRO_FIM = 270;
/** O tiro carregado é o mesmo gesto, maior e mais demorado. */
const LENTO_GRANDE = 1.6;

const ESPERA_MS = 5000;
/** Cada passatempo de quem espera começa a cada tantos ms. */
const PASSATEMPO_MS = 4200;

/** Mola amortecida: `x` persegue o alvo, passa um pouco e volta. */
class Mola {
  x = 0;
  private v = 0;
  private readonly rigidez: number;
  private readonly atrito: number;
  constructor(rigidez: number, atrito: number) {
    this.rigidez = rigidez;
    this.atrito = atrito;
  }
  passo(alvo: number, dt: number): number {
    // Passos curtos: com a aba engasgada, um passo só estouraria a mola.
    for (let resta = Math.min(dt, 0.1); resta > 0; resta -= 0.008) {
      const h = Math.min(resta, 0.008);
      this.v += ((alvo - this.x) * this.rigidez - this.v * this.atrito) * h;
      this.x += this.v * h;
    }
    return this.x;
  }
}

type Base = 'chao' | 'ar' | 'freada' | 'chute' | 'festa' | 'caido';
/** Quanto dura a mistura ao entrar em cada postura de corpo inteiro. */
const ENTRADA_MS: Record<Base, number> = { chao: 110, ar: 80, freada: 60, chute: 35, festa: 120, caido: 50 };
/** Deslocamento maior que isto num quadro é renascimento ou teletransporte, não passo. */
const SALTO_DE_TELA = 40;
const FREADA_MS = 170;

export class Movimento {
  readonly eventos: Evento[] = [];
  /** Força do último pouso (0,35 a 1). */
  pousoForca = 0;
  private ultimo = -1;
  private x = 0;
  private dist = 0;
  private chao = true;
  private down = false;
  private facing = 1;
  private quedaVy = 0;
  private pousoAt = -Infinity;
  private puloAt = -Infinity;
  private viradaAt = -Infinity;
  private rapidoAt = -Infinity;
  private freadaAt = -Infinity;
  private caiuAt = -Infinity;
  private festaAte = -Infinity;
  private paradoDesde = 0;
  private piscaAte = 0;
  private proximaPiscada = 0;
  private piscadas: number;
  private base: Base = 'chao';
  private trocaAt = -Infinity;
  private de: Postura = DE_PE;
  private corpo: Postura = DE_PE;
  private mira = 0;
  private ritmo = 0;
  private readonly vento = new Mola(230, 13);
  private readonly ponta = new Mola(95, 8);

  private readonly slot: number;

  constructor(slot: number) {
    this.slot = slot;
    this.piscadas = slot;
  }

  passo(e: Entrada): Quadro {
    const { now } = e;
    const primeiro = this.ultimo < 0;
    const dt = primeiro ? 0 : clamp((now - this.ultimo) / 1000, 0, 0.1);
    this.ultimo = now;
    this.eventos.length = 0;
    if (primeiro) {
      this.x = e.x;
      this.chao = e.onGround;
      this.facing = e.facing;
      this.paradoDesde = now;
      this.proximaPiscada = now + 1500 + this.slot * 400;
    }
    const passo = Math.abs(e.x - this.x);
    if (passo < SALTO_DE_TELA) this.dist += e.vx * e.facing < -20 ? -passo : passo;
    this.x = e.x;
    const speed = Math.abs(e.vx);
    this.perceber(e, speed);

    // 1. Corpo inteiro.
    const chuteT = now - e.kickAt;
    const correndo = rampa(speed, 12, 95);
    this.ritmo += (correndo - this.ritmo) * Math.min(1, dt * 16);
    const festa = now < Math.max(e.cheerUntil, this.festaAte);
    let base: Base;
    if (e.down) base = 'caido';
    else if (chuteT < CHUTE_FIM) base = 'chute';
    else if (!e.onGround) base = 'ar';
    else if (now - this.freadaAt < FREADA_MS) base = 'freada';
    else if (festa && speed <= 20) base = 'festa';
    else base = 'chao';
    if (base !== this.base) {
      this.base = base;
      this.trocaAt = now;
      this.de = this.corpo;
    }
    const parado = base === 'chao' && speed <= 20 && e.charge <= 0 && now - e.shotAt > TIRO_FIM;
    if (!parado) this.paradoDesde = now;

    let rosto: Rosto = 'feliz';
    let alvo: Postura;
    switch (base) {
      case 'caido':
        alvo = this.caido(now);
        rosto = now - this.caiuAt < 260 ? 'susto' : 'tonto';
        break;
      case 'chute':
        alvo = linha(CHUTE, chuteT);
        rosto = chuteT < 70 ? 'garra' : 'grito';
        break;
      case 'ar':
        alvo = this.noAr(e, speed);
        rosto = e.vy > 170 ? 'susto' : e.vy > -330 ? 'uau' : 'garra';
        break;
      case 'freada':
        alvo = FREADA;
        rosto = 'susto';
        break;
      case 'festa': {
        const pulo = this.festa(now);
        alvo = pulo.postura;
        rosto = pulo.alto ? 'uau' : 'piscando';
        break;
      }
      default: {
        const calmo = this.parado(now);
        alvo = mistura(calmo.postura, corrida(this.dist / CICLO), this.ritmo);
        rosto = this.ritmo > 0.5 ? 'garra' : calmo.rosto;
      }
    }
    this.corpo = mistura(this.de, alvo, macio(clamp((now - this.trocaAt) / ENTRADA_MS[base], 0, 1)));
    const p: Postura = { ...this.corpo };

    // 2. Da cintura para cima: carga e tiro.
    let magia = 0;
    let arco: Detalhes['arco'] = null;
    const podeAtirar = base !== 'caido' && base !== 'chute';
    const tiroT = (now - e.shotAt) / (e.shotBig ? LENTO_GRANDE : 1);
    this.mira += ((podeAtirar && e.charge > 0 ? 1 : 0) - this.mira) * Math.min(1, dt * 18);
    if (podeAtirar && tiroT < TIRO_FIM) {
      const forca = 1 - rampa(tiroT, 170, TIRO_FIM);
      this.vestirTronco(p, linha(TIRO, tiroT), forca, e.shotBig ? 1.35 : 1);
      if (base === 'chao') this.abrirPernas(p, forca * (1 - this.ritmo), e.shotBig ? 1.5 : 1);
      magia = rampa(tiroT, 12, 40) * (1 - rampa(tiroT, 90, 200)) * (e.shotBig ? 1.4 : 1);
      if (tiroT < 130) arco = { de: e.shotBig ? -60 : 0, ate: 88, forca: rampa(tiroT, 0, 25) * (1 - rampa(tiroT, 45, 130)) };
      rosto = tiroT < 150 ? 'grito' : rosto;
      this.mira = 0;
    } else if (this.mira > 0.01) {
      this.vestirTronco(p, CARGA, this.mira * (0.45 + 0.55 * rampa(e.charge, 0.05, 0.4)), 1);
      if (base === 'chao') {
        this.abrirPernas(p, this.mira * (1 - this.ritmo) * e.charge, 1.2);
        p.hy += 7 * this.mira * e.charge;
      }
      // Treme cada vez mais, até a carga ficar cheia.
      const treme = this.mira * e.charge;
      p.a1f += 5 * treme * Math.sin(now / 17);
      p.tilt += 1.6 * treme * Math.sin(now / 21);
      if (e.charge > 0.15) rosto = e.charge >= 1 ? 'garra' : 'esforco';
    }

    // 3. Peso: afunda no pouso e passa um pouco do lugar ao voltar.
    let sx = 1;
    let sy = 1;
    const pousoT = now - this.pousoAt;
    if (!e.down && e.onGround && pousoT < 420) {
      const onda = Math.exp(-pousoT / 95) * Math.sin(pousoT / 42) * this.pousoForca;
      const baixo = Math.max(0, onda);
      p.hy += 38 * baixo + 8 * Math.min(0, onda);
      p.hd += 9 * onda;
      p.lean += 14 * baixo;
      p.f0x -= 14 * baixo;
      p.f1x += 12 * baixo;
      p.a0u -= 34 * baixo;
      p.a0f -= 26 * baixo;
      p.a1u += 26 * baixo;
      sx += 0.2 * onda;
      sy -= 0.16 * onda;
    }
    if (!e.down && !e.onGround) {
      const impulso = some((now - this.puloAt) / 200);
      const k = Math.min(0.07, Math.abs(e.vy) / 5200);
      sx *= 1 - k * 0.7 - 0.12 * impulso;
      sy *= 1 + k + 0.13 * impulso;
    }
    const vira = some((now - this.viradaAt) / 130);
    if (!e.down && vira > 0) {
      sx *= 1 - 0.3 * vira;
      sy *= 1 + 0.05 * vira;
      p.tilt -= 10 * vira;
    }

    const frente = e.vx * e.facing;
    const alvoVento = clamp(frente * 0.2, -25, 34) + clamp(e.vy * 0.09, -34, 46) + this.ritmo * 6 * Math.sin((this.dist / CICLO) * Math.PI * 4) + 3 * Math.sin(now / 620 + this.slot);
    const vento = this.vento.passo(e.down ? -6 : alvoVento, dt);
    const ventoPonta = this.ponta.passo(vento * 1.1, dt);

    if (rosto === 'feliz' && now < this.piscaAte) rosto = 'piscando';
    const estrelas = e.down ? { volta: now / 260, alfa: rampa(now - this.caiuAt, 220, 420) } : null;
    return { postura: p, detalhes: { rosto, vento, ventoPonta, magia, carga: podeAtirar ? rampa(e.charge, 0.15, 1) * this.mira : 0, arco, estrelas }, sx, sy };
  }

  /** Compara com o quadro anterior: pulo, pouso, virada, freada, queda e resgate. */
  private perceber(e: Entrada, speed: number): void {
    const { now } = e;
    if (e.down && !this.down) {
      this.caiuAt = now;
      this.eventos.push('derrubado');
    } else if (!e.down && this.down) {
      this.festaAte = now + 700;
      this.eventos.push('levantou');
    }
    this.down = e.down;
    if (!e.down) {
      if (!e.onGround) this.quedaVy = Math.max(this.quedaVy, e.vy);
      if (e.onGround && !this.chao) {
        this.pousoAt = now;
        this.pousoForca = clamp(this.quedaVy / 450, 0.35, 1);
        this.quedaVy = 0;
        this.eventos.push('pouso');
      } else if (!e.onGround && this.chao && e.vy < 0) {
        this.puloAt = now;
        this.eventos.push('pulo');
      }
      if (e.facing !== this.facing) {
        this.viradaAt = now;
        this.eventos.push('virada');
      }
      // Freada: vinha rápido no chão e parou de repente. A desaceleração é forte (uns 5 quadros até
      // parar), então é um evento, e não a velocidade de cada quadro.
      if (!e.onGround) this.rapidoAt = -Infinity;
      else if (speed >= 120) this.rapidoAt = now;
      else if (speed < 40 && now - this.rapidoAt < 160) {
        this.freadaAt = now;
        this.rapidoAt = -Infinity;
        this.eventos.push('freada');
      }
      // Voltou a correr: a freada acaba na hora.
      if (speed > 60) this.freadaAt = -Infinity;
    }
    this.facing = e.facing;
    this.chao = e.onGround;
    if (now >= this.proximaPiscada) {
      this.piscadas++;
      this.piscaAte = now + 120;
      this.proximaPiscada = now + 1900 + ((this.piscadas * 977) % 2600);
    }
  }

  private vestirTronco(p: Postura, t: Tronco, k: number, exagero: number): void {
    // O tronco soma a inclinação à de quem corre; os braços trocam.
    const base = { ...p };
    for (const c of TRONCO) p[c] = base[c] + (t[c] - base[c]) * k;
    p.lean = base.lean * (1 - 0.4 * k) + t.lean * k * exagero;
    p.hx = base.hx + t.hx * k * exagero;
  }

  private abrirPernas(p: Postura, k: number, tamanho: number): void {
    p.f0x -= 13 * k * tamanho;
    p.f1x += 11 * k * tamanho;
    p.hy += 4 * k * tamanho;
  }

  private noAr(e: Entrada, speed: number): Postura {
    const p = e.vy < 0 ? mistura(SOBE, TOPO, rampa(e.vy, -300, -40)) : mistura(TOPO, CAI, rampa(e.vy, 20, 240));
    const out = { ...p };
    // Pulo correndo: a perna da frente avança e o corpo aponta para onde vai.
    const corre = rampa(speed, 40, 150);
    out.f0x -= 14 * corre;
    out.f1x += 12 * corre;
    out.lean += 7 * corre;
    // Queda longa: os braços se debatem e as pernas pedalam.
    const queda = rampa(e.vy, 150, 380);
    const t = e.now / 52 + this.slot;
    out.a0u += 24 * queda * Math.sin(t);
    out.a0f += 32 * queda * Math.sin(t - 0.8);
    out.a1u += 24 * queda * Math.sin(t + 2);
    out.a1f += 32 * queda * Math.sin(t + 1.2);
    out.f0x += 9 * queda * Math.sin(t * 0.8);
    out.f1x -= 9 * queda * Math.sin(t * 0.8);
    return out;
  }

  /** Parado: respira e balança o peso; depois de um tempo à toa, arruma o que fazer. */
  private parado(now: number): { postura: Postura; rosto: Rosto } {
    const ar = Math.sin(now / 430 + this.slot * 1.7);
    const p = em({
      hx: 1.6 * Math.sin(now / 1100 + this.slot), hy: 1.8 + 1.8 * ar, hd: -1.4 * Math.sin(now / 430 + this.slot * 1.7 - 0.7), tilt: 1.8 * Math.sin(now / 900 + this.slot * 2),
      a0u: -16 - 3 * ar, a0f: 2 - 4 * ar, a1u: 18 + 3 * ar, a1f: 48 + 5 * Math.sin(now / 430 + this.slot * 1.7 - 0.9),
    });
    const espera = now - this.paradoDesde - ESPERA_MS;
    if (espera < 0) return { postura: p, rosto: 'feliz' };
    const t = espera % PASSATEMPO_MS;
    const dura = 1700;
    if (t > dura) return { postura: p, rosto: 'feliz' };
    const k = rampa(t, 0, 220) * (1 - rampa(t, dura - 260, dura));
    switch ((Math.floor(espera / PASSATEMPO_MS) + this.slot) % 3) {
      case 0:
        // Bate o pé e olha para cima.
        p.tilt -= 13 * k;
        p.a0u += 6 * k;
        p.a0f += 70 * k;
        p.f1a -= 26 * k * Math.max(0, Math.sin(t / 62));
        return { postura: p, rosto: 'feliz' };
      case 1:
        // Gira o pincel nos dedos.
        p.a1u += 26 * k;
        p.a1f += 62 * k;
        p.tilt += 8 * k;
        p.pulso = 720 * rampa(t, 250, 1350) * (t < dura - 260 ? 1 : 0);
        return { postura: p, rosto: 'feliz' };
      default:
        // Espreguiça e boceja.
        p.a0u -= 108 * k;
        p.a0f -= 150 * k;
        p.a1u += 104 * k;
        p.a1f += 100 * k;
        p.lean -= 8 * k;
        p.tilt -= 8 * k;
        p.hy -= 3 * k;
        return { postura: p, rosto: k > 0.5 ? 'bocejo' : 'piscando' };
    }
  }

  /** Comemoração: pulinhos de verdade, com os braços para o alto e o pincel acenando. */
  private festa(now: number): { postura: Postura; alto: boolean } {
    const t = (now + this.slot * 90) / 360;
    const h = Math.abs(Math.sin(Math.PI * t));
    const agacha = (1 - h) ** 3;
    const lado = Math.floor(t) % 2 === 0 ? 1 : -1;
    return {
      alto: h > 0.55,
      postura: em({
        hy: -30 * h + 13 * agacha, lean: 5 * lado * h, tilt: -7 * lado * h, hd: 4 * agacha,
        f0x: -16 - 8 * h, f0y: 24 * h, f0a: 34 * h, f1x: 16 + 8 * h, f1y: 24 * h, f1a: 22 * h,
        a0u: -84 - 34 * h, a0f: -106 - 40 * h, a1u: 88 + 32 * h, a1f: 112 + 34 * h, pulso: 24 * Math.sin(now / 70),
      }),
    };
  }

  private caido(now: number): Postura {
    const t = now - this.caiuAt;
    const p = { ...linha(QUEDA, t) };
    // Tonto: a cabeça roda devagar e o tronco vai atrás.
    const k = rampa(t, 420, 900);
    p.tilt += 9 * k * Math.sin(now / 300);
    p.lean += 4 * k * Math.sin(now / 300 - 0.8);
    p.hd += 1.5 * k * Math.sin(now / 210);
    return p;
  }
}
