import { INK, PALETTE, WHITE, blush, capsule, eye, line, openMouth, outlined, oval, shade, shine, svgDoc } from './svg';

// Riscotes em cartum: crianças de cabeção, traço marinho grosso e cor chapada com uma sombra de segundo
// tom, moletom na cor do jogador, calça cinza, tênis branco e crachá no peito. Cada vaga tem tom de pele,
// cabelo e acessório próprios (silhuetas diferentes: chapéu de festa, cachecol, antena, capuz de gato,
// boina). Gente, e não bicho: nunca se confunde com um monstro.
//
// Desde 2026-12-25 o boneco é articulado: em vez de uma figura pronta por pose, aqui ficam as peças
// (cabeça, rosto, tronco, tênis, pincel...) e `desenharRiscote`, que as monta numa `Postura` qualquer.
// Quem decide a postura de cada instante é `movimento.ts`; `boneco.ts` desenha no canvas do jogo e
// `riscoteSvg` monta o mesmo desenho em SVG (escolha de personagem e cartões do design-sync).

/** Tom claro da cor de cada jogador (brilho do acessório e da faixa da proteção). */
export const PLAYER_GLOWS = ['#ffb08f', '#a6e6fa', '#ffe08a', '#7fdccb', '#cdb0f5'] as const;

/** Nome de cada personagem (um por vaga), pelo acessório: aparece na escolha da capa. */
export const CHARACTER_NAMES = ['Chapéu de festa', 'Cachecol', 'Antena', 'Capuz de gato', 'Boina'] as const;

export const ROSTOS = ['feliz', 'piscando', 'garra', 'uau', 'susto', 'grito', 'tonto', 'esforco', 'bocejo'] as const;
export type Rosto = (typeof ROSTOS)[number];

/**
 * Onde está cada junta, em unidades do desenho (pés em y = 290, centro em x = 100, olhando para a direita).
 * Os pés são posições, e os joelhos saem delas (`joelho`): o quadril desce e a perna dobra, com o pé no chão.
 * Braços em graus a partir da vertical para baixo; positivo gira para a frente. Só números, para que
 * duas posturas se misturem campo a campo.
 */
export interface Postura {
  /** Quadril: deslocamento do lugar de pé (y positivo desce). */
  hx: number;
  hy: number;
  /** Inclinação do tronco e a extra da cabeça (positivo = para a frente). */
  lean: number;
  tilt: number;
  /** Quanto a cabeça desce em relação aos ombros. */
  hd: number;
  /** Pé de trás e da frente: x a partir do centro, altura do chão e giro (positivo = ponta para baixo). */
  f0x: number;
  f0y: number;
  f0a: number;
  f1x: number;
  f1y: number;
  f1a: number;
  /** Braço de trás e da frente (o do pincel): braço e antebraço. */
  a0u: number;
  a0f: number;
  a1u: number;
  a1f: number;
  /** Giro do pincel na mão. */
  pulso: number;
}

/** O que não se mistura entre posturas: expressão, vento e magia. */
export interface Detalhes {
  rosto: Rosto;
  /** Quanto o vento joga para trás cachecol, cabelo e antena (graus). */
  vento: number;
  /** O mesmo, atrasado: a ponta do cachecol. */
  ventoPonta: number;
  /** Faíscas na ponta do pincel (0 a 1) e brilho da carga (0 a 1). */
  magia: number;
  carga: number;
  /** Arco do pincel cortando o ar, de um ângulo a outro (graus), e a força dele. */
  arco: { de: number; ate: number; forca: number } | null;
  /** Estrelas de tontura: volta (radianos) e opacidade. */
  estrelas: { volta: number; alfa: number } | null;
}

export const DE_PE: Postura = {
  hx: 0, hy: 0, lean: 0, tilt: 0, hd: 0,
  f0x: -14, f0y: 0, f0a: 0, f1x: 14, f1y: 0, f1a: 0,
  a0u: -16, a0f: 2, a1u: 18, a1f: 48, pulso: 0,
};

export const SEM_DETALHES: Detalhes = { rosto: 'feliz', vento: 0, ventoPonta: 0, magia: 0, carga: 0, arco: null, estrelas: null };

/** Quadro do boneco, com folga para o pincel esticado, o chapéu e o pulo da comemoração. */
export const QUADRO = { x: -80, y: -50, w: 360, h: 360 } as const;
/** Pixels do mundo por unidade do desenho: do chão ao alto da cabeça dá a altura da caixa (26 px). */
export const RISCOTE_K = 0.12;

const LW = 6;
const PANTS = '#7e8597';
const THIGH = 28;
const SHIN = 27;
const UPPER = 27;
const FORE = 25;
const HIP_Y = 229;
const ANKLE_Y = 280;
const HEAD_SCALE = 1.36;

interface Look {
  skin: string;
  hair: string;
}
const LOOKS: readonly Look[] = [
  { skin: '#f6cfa8', hair: '#3a2c42' },
  { skin: '#8a5a3c', hair: '#33283a' },
  { skin: '#e9b48a', hair: '#6b4430' },
  { skin: '#c88b5e', hair: '#3a2c42' },
  { skin: '#f8dcc6', hair: '#d2622c' },
];
const lookOf = (slot: number): Look => LOOKS[slot] ?? LOOKS[0]!;
const glowOf = (slot: number, color: string): string => PLAYER_GLOWS[slot] ?? color;

const rad = (deg: number) => (deg * Math.PI) / 180;
type Ponto = readonly [number, number];
const along = ([x, y]: Ponto, deg: number, len: number): [number, number] => [x + len * Math.sin(rad(deg)), y + len * Math.cos(rad(deg))];
/** Gira um deslocamento (dx, dy) em `deg` graus no sentido horário da tela e soma a (x, y). */
const offset = ([x, y]: Ponto, deg: number, dx: number, dy: number): [number, number] => {
  const a = rad(deg);
  return [x + dx * Math.cos(a) - dy * Math.sin(a), y + dx * Math.sin(a) + dy * Math.cos(a)];
};

// ---------------------------------------------------------------- peças

/** Sombra de segundo tom, sem contorno. */
const tom = (d: string, fill: string, opacity = 1): string => `<path d="${d}" fill="${fill}"${opacity < 1 ? ` opacity="${opacity}"` : ''}/>`;

/** Olhos, sobrancelhas, boca e bochechas, em coordenadas da cabeça (olhando para a direita). */
function rostoArt(face: Rosto): string {
  const [x1, x2] = [3, 27];
  const olhos = (rx: number, ry: number, look: Ponto, pupil = 0.66, y = 1) => eye(x1, y, rx, ry, look, pupil, 3.6) + eye(x2, y - 1, rx * 0.88, ry * 0.96, look, pupil, 3.6);
  const fechados = (dy: number) => line(`M${x1 - 9} ${3 - dy * 0.3} Q${x1} ${3 - dy} ${x1 + 9} ${3 - dy * 0.3} M${x2 - 8} ${2 - dy * 0.3} Q${x2} ${2 - dy} ${x2 + 8} ${2 - dy * 0.3}`, 4.8);
  const calmas = line(`M${x1 - 7} -19 Q${x1} -23 ${x1 + 7} -20 M${x2 - 6} -20 Q${x2} -23 ${x2 + 6} -20`, 4);
  const bravas = line(`M${x1 - 10} -18 L${x1 + 8} -12 M${x2 - 6} -13 L${x2 + 9} -19`, 5.2);
  const altas = line(`M${x1 - 8} -23 Q${x1} -28 ${x1 + 8} -24 M${x2 - 6} -24 Q${x2} -29 ${x2 + 7} -25`, 4.4);
  let art: string;
  switch (face) {
    case 'piscando':
      art = fechados(11) + calmas + line('M9 19 Q19 28 30 18', 4.5);
      break;
    case 'garra':
      art = olhos(9.5, 11, [0.6, 0.1]) + bravas + outlined('M8 18 Q20 17 33 15 Q31 29 19 29 Q10 28 8 18 Z', WHITE, 3.6) + line('M9 22.5 Q20 21.5 32 20', 2);
      break;
    case 'uau':
      art = olhos(10.5, 13.5, [0.4, -0.5]) + altas + openMouth('M9 18 Q21 16 33 17 Q31 34 20 34 Q10 33 9 18 Z', [21, 33, 8]);
      break;
    case 'susto':
      art = olhos(11, 14, [0.1, 0], 0.4) + line(`M${x1 - 9} -22 Q${x1 + 2} -29 ${x1 + 8} -23 M${x2 - 6} -23 Q${x2 - 1} -30 ${x2 + 7} -24`, 4.4) + openMouth('M14 21 Q20 16 26 21 Q27 31 20 32 Q13 31 14 21 Z', [20, 32, 5]);
      break;
    case 'grito':
      art = olhos(9.5, 9.5, [0.7, 0.2]) + bravas + openMouth('M7 17 Q22 12 36 15 Q35 35 21 34 Q9 32 7 17 Z', [22, 33, 9]);
      break;
    case 'tonto':
      art =
        line(`M${x1 - 7} -6 L${x1 + 7} 8 M${x1 + 7} -6 L${x1 - 7} 8 M${x2 - 6} -6 L${x2 + 6} 7 M${x2 + 6} -6 L${x2 - 6} 7`, 4.8) +
        line('M7 22 Q13 17 19 22 Q25 27 31 21', 4.2) + outlined('M20 24 Q21 35 26 34 Q31 32 28 23 Z', PALETTE.lingua, 3);
      break;
    case 'esforco':
      // Olhos apertados e dentes cerrados: concentrando a tinta.
      art =
        line(`M${x1 - 9} -4 L${x1 + 7} 2 L${x1 - 8} 7 M${x2 + 8} -5 L${x2 - 6} 1 L${x2 + 7} 6`, 4.8) + bravas +
        outlined('M9 19 Q20 17 31 18 Q32 28 20 28 Q9 28 9 19 Z', WHITE, 3.6) + line('M9 23.5 L31 23 M16 19 L16 28 M24 18.5 L24 28', 2);
      break;
    case 'bocejo':
      art = fechados(-7) + altas + openMouth('M12 20 Q20 12 28 20 Q31 35 20 36 Q9 35 12 20 Z', [20, 36, 7]);
      break;
    default:
      art = olhos(9.5, 12.5, [0.35, 0.05]) + calmas + line('M10 19 Q20 28 31 18', 4.5);
  }
  return blush(-9, 17, 7.5) + blush(37, 15, 5) + art + line('M34 8 Q38 10 35 12', 3, INK);
}

/** Cabeça com orelha: a sombra de segundo tom contorna a nuca e o queixo. */
function cabecaBase(skin: string): string {
  const s = shade(skin, 0.84);
  return (
    `<ellipse cx="0" cy="0" rx="41" ry="38" fill="${skin}"/>` +
    tom('M-40 -6 A41 38 0 0 0 18 34 A48 46 0 0 1 -40 -6 Z', s) +
    `<ellipse cx="0" cy="0" rx="41" ry="38" fill="none" stroke="${INK}" stroke-width="${LW * 0.8}"/>`
  );
}
const orelha = (skin: string): string => oval(-24, 8, 8, 9.5, skin, 4.4) + line('M-26 5 Q-22 8 -25 12', 2.8, shade(skin, 0.68));

/** Cabeça e cabelo de cada vaga, sem o rosto nem o que balança. */
function cabecaArt(slot: number, color: string): string {
  const { skin, hair } = lookOf(slot);
  const luz = shade(hair, 1.28);
  switch (slot) {
    case 0:
      // Topete espetado para a frente.
      return cabecaBase(skin) + orelha(skin) +
        outlined('M-39 2 Q-47 -38 -8 -43 Q26 -46 41 -20 Q30 -22 24 -28 Q22 -16 10 -25 Q6 -14 -6 -24 Q-14 -12 -22 -14 Q-27 -4 -30 3 Q-36 6 -39 2 Z', hair, 4.8) +
        line('M-32 -20 Q-26 -33 -12 -36', 4, luz);
    case 1: {
      const curls = [[-37, 0, 12], [-34, -20, 15], [27, -29, 13], [-18, -37, 16], [6, -41, 16]] as const;
      return cabecaBase(skin) +
        curls.map(([x, y, r]) => oval(x, y, r, r, hair, 4.6)).join('') +
        `<path d="M-38 -4 Q-34 -30 0 -36 Q22 -36 30 -24 Q8 -28 -10 -18 Q-26 -10 -32 2 Z" fill="${hair}"/>` +
        line('M-40 -22 Q-38 -29 -32 -30 M-24 -43 Q-19 -48 -13 -47 M2 -50 Q8 -52 13 -49', 3.6, luz) + orelha(skin);
    }
    case 2:
      return cabecaBase(skin) +
        outlined('M-39 4 Q-45 -40 0 -43 Q36 -43 41 -14 Q30 -20 24 -27 Q8 -14 -14 -20 Q-26 -14 -29 4 Q-35 9 -39 4 Z', hair, 4.8) +
        line('M10 -30 Q20 -30 27 -24', 3.6, luz) + orelha(skin) +
        line('M-38 -16 Q-4 -50 36 -22', 10, INK) + line('M-38 -16 Q-4 -50 36 -22', 5, color);
    case 3: {
      const escuro = shade(color, 0.78);
      return `<path d="M-45 5 Q-48 -44 0 -46 Q46 -46 46 3 Q46 42 2 43 Q-44 43 -45 5 Z" fill="${color}"/>` +
        tom('M-45 5 Q-44 43 2 43 Q22 43 34 34 Q-22 40 -36 -20 Q-45 -10 -45 5 Z', escuro) +
        outlined('M-45 5 Q-48 -44 0 -46 Q46 -46 46 3 Q46 42 2 43 Q-44 43 -45 5 Z', 'none', LW * 0.8) +
        oval(9, 4, 34, 31, skin, 4.4) + tom('M-22 14 Q-12 33 12 33.5 Q-6 28 -14 6 Z', shade(skin, 0.84)) +
        outlined('M-14 -18 Q2 -31 30 -22 Q20 -15 10 -21 Q4 -10 -14 -18 Z', lookOf(slot).hair, 4) +
        shine('M-28 -30 Q-18 -39 -4 -40', 4, 0.5);
    }
    default:
      return cabecaBase(skin) +
        outlined('M-40 8 Q-50 -32 -10 -40 Q26 -44 41 -14 Q26 -20 14 -26 Q8 -10 -8 -20 Q-18 -6 -26 8 Q-34 20 -40 8 Z', hair, 4.8) +
        line('M-34 0 Q-35 -14 -26 -22', 3.8, luz) + orelha(skin) +
        // Sardas.
        `<g fill="${shade(skin, 0.7)}"><circle cx="-9" cy="12" r="1.8"/><circle cx="-4" cy="15" r="1.8"/><circle cx="-13" cy="16" r="1.8"/></g>`;
  }
}

/** Moletom com capuz caído, barra, bolso e crachá, em coordenadas do quadril. */
function troncoArt(color: string, glow: string): string {
  const dark = shade(color, 0.78);
  const corpo = 'M-25 -58 Q0 -68 25 -58 Q33 -30 32 -3 Q2 9 -31 -3 Q-33 -30 -25 -58 Z';
  return (
    `<path d="${corpo}" fill="${color}"/>` +
    tom('M-25 -58 Q-33 -30 -31 -3 Q2 9 32 -3 L32 -12 Q-6 0 -17 -20 Q-22 -38 -15 -61 Z', dark) +
    line('M-31 -12 Q2 -1 32 -12', 3, INK).replace('/>', ' opacity="0.55"/>') +
    line('M-8 -24 Q4 -19 20 -24', 3.6, dark) +
    outlined(corpo, 'none', LW) +
    line('M-6 -61 L6 -44 L17 -61', 3, glow) +
    outlined('M-3 -46 L15 -46 L15 -29 L-3 -29 Z', WHITE, 3.4) +
    line('M1.5 -40 L10.5 -40', 2.8, PALETTE.laranja) + line('M1.5 -34.5 L8 -34.5', 2.2, PALETTE.cinza)
  );
}

/** Tênis no tornozelo (0, 0), apontando para a frente: bico redondo, sola grossa e faixa na cor do jogador. */
function tenisArt(color: string): string {
  return (
    outlined('M-13 -6 Q-15 11 -4 11 L21 11 Q30 10 28 1 Q24 -7 11 -8 Z', WHITE, 4.8) +
    line('M-10 6.5 L25 6.5', 3.2, PALETTE.cinzaClaro) + line('M2 -5 L6 3', 4, color)
  );
}

const WOOD = '#b9773f';

/**
 * Pincel-varinha (pedido do usuário em 2026-11-04): o riscote atira a tinta pela ponta de um pincel, como
 * mágica. Aponta para +y a partir da mão, com o cabo atrás dela e as cerdas molhadas de tinta azul.
 */
function pincelArt(): string {
  return (
    outlined('M-5 -16 Q-5 -21 0 -21 Q5 -21 5 -16 L6 27 L-6 27 Z', WOOD, 3.6) +
    line('M-1.5 -14 L-1.5 22', 2.2, shade(WOOD, 1.35)) +
    outlined('M-7.5 26 L7.5 26 L7.5 35 L-7.5 35 Z', PALETTE.cinzaClaro, 3.6) +
    outlined('M-7.5 35 Q-12 48 0 63 Q12 48 7.5 35 Z', PALETTE.azul, 3.6) +
    line('M-3.5 40 Q-4 48 0 55', 2.4, WHITE).replace('/>', ' opacity="0.65"/>')
  );
}
/** Da mão à ponta das cerdas. */
const PINCEL = 63;

/** Estrelinha de quatro pontas (faísca do pincel), raio 10. */
function faiscaArt(fill: string): string {
  const k = 3.2;
  return outlined(`M0 -10 L${k} -${k} L10 0 L${k} ${k} L0 10 L-${k} ${k} L-10 0 L-${k} -${k} Z`, fill, 2.4);
}

/** Estrela amarela de tontura, raio 11. */
function estrelaArt(): string {
  const pts = Array.from({ length: 10 }, (_, i) => {
    const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
    const r = i % 2 === 0 ? 12 : 5.6;
    return `${(Math.cos(a) * r).toFixed(1)} ${(Math.sin(a) * r).toFixed(1)}`;
  });
  return outlined(`M${pts.join(' L')} Z`, PALETTE.amarelo, 3.4);
}

export interface Peca {
  svg: string;
  /** Caixa do desenho, com o contorno: x, y, largura, altura. */
  box: readonly [number, number, number, number];
}

/** Peças de uma vaga (com a cor dela) e as comuns a todas. As caixas são folgadas; sobra é transparente. */
export function pecasDoRiscote(slot: number, color: string): Record<string, Peca> {
  const glow = glowOf(slot, color);
  const id = (nome: string) => `${nome}-${slot}`;
  const pecas: Record<string, Peca> = {
    [id('cabeca')]: { svg: cabecaArt(slot, color), box: [-60, -64, 116, 116] },
    [id('tronco')]: { svg: troncoArt(color, glow), box: [-40, -70, 80, 82] },
    [id('tenis')]: { svg: tenisArt(color), box: [-20, -14, 54, 32] },
  };
  if (slot === 0) {
    // Chapéu de festa, girando pela aba.
    pecas['chapeu'] = {
      svg:
        `<path d="M-25 2 L3 -60 L28 2 Q1 11 -25 2 Z" fill="${color}"/>` + tom('M-25 2 L3 -60 L6 -53 Q-10 -20 -8 6 Q-17 5 -25 2 Z', shade(color, 0.78)) +
        line('M-9 -23 L18 -18 M-1 -42 L12 -39', 5, glow) + outlined('M-25 2 L3 -60 L28 2 Q1 11 -25 2 Z', 'none', 5) + oval(3, -63, 10, 10, PALETTE.amarelo, 4.6) + shine('M-1 -66 Q2 -69 6 -68', 2.6),
      box: [-34, -80, 72, 94],
    };
  } else if (slot === 2) {
    pecas['rabo'] = { svg: outlined('M4 -8 Q-34 -12 -36 30 Q-37 40 -29 33 Q-20 15 6 10 Z', lookOf(slot).hair, 4.8) + line('M-6 -4 Q-24 -2 -28 18', 3.6, shade(lookOf(slot).hair, 1.28)) + oval(0, 1, 6, 9, color, 4), box: [-46, -18, 60, 66] };
    pecas['bolinha'] = { svg: oval(0, 0, 11, 11, color, 4.6) + shine('M-5 -4 Q-2 -7 3 -7', 3), box: [-16, -16, 32, 32] };
  } else if (slot === 3) {
    const orelhaGato = (d: string, dentro: string) => outlined(d, color, 4.8) + `<path d="${dentro}" fill="${PALETTE.rosa}"/>`;
    pecas['gato0'] = { svg: orelhaGato('M-17 8 L-13 -32 L17 -6 Z', 'M-8 -2 L-8 -19 L7 -6 Z'), box: [-24, -40, 48, 56] };
    pecas['gato1'] = { svg: orelhaGato('M-17 -6 L13 -32 L17 8 Z', 'M-7 -6 L8 -19 L8 -2 Z'), box: [-24, -40, 48, 56] };
  } else if (slot === 4) {
    pecas['boina'] = {
      svg:
        `<path d="M-45 4 Q-52 -27 -2 -30 Q46 -30 45 0 Q20 11 -45 4 Z" fill="${color}"/>` + tom('M-45 4 Q-49 -14 -30 -23 Q-34 -4 45 -4 L45 0 Q20 11 -45 4 Z', shade(color, 0.78)) +
        outlined('M-45 4 Q-52 -27 -2 -30 Q46 -30 45 0 Q20 11 -45 4 Z', 'none', 4.8) + line('M0 -30 L4 -41', 6) + shine('M-24 -19 Q-12 -25 2 -24', 4, 0.6),
      box: [-56, -48, 110, 64],
    };
  }
  return pecas;
}

export function pecasComuns(): Record<string, Peca> {
  const pecas: Record<string, Peca> = {
    pincel: { svg: pincelArt(), box: [-14, -26, 28, 94] },
    faisca: { svg: faiscaArt(PALETTE.amarelo), box: [-13, -13, 26, 26] },
    brilho: { svg: faiscaArt(WHITE), box: [-13, -13, 26, 26] },
    estrela: { svg: estrelaArt(), box: [-16, -16, 32, 32] },
  };
  for (const r of ROSTOS) pecas[`rosto-${r}`] = { svg: rostoArt(r), box: [-24, -36, 76, 78] };
  return pecas;
}

// ---------------------------------------------------------------- montagem

/** Onde o boneco é desenhado: texto SVG ou canvas. `dentro` empilha uma transformação. */
export interface Pena {
  dentro(x: number, y: number, giro: number, sx: number, sy: number, desenhar: () => void): void;
  peca(id: string, alfa?: number): void;
  /** Membro em cápsula: contorno marinho por baixo e o miolo por cima. */
  membro(pontos: readonly Ponto[], largura: number, cor: string, contorno: number): void;
  bola(x: number, y: number, r: number, cor: string, contorno: number, alfa?: number): void;
}

/** Joelho entre o quadril e o tornozelo, sempre dobrando para a frente; o pé longe demais vem junto. */
function joelho(quadril: Ponto, pe: Ponto): { knee: [number, number]; foot: [number, number] } {
  const dx = pe[0] - quadril[0];
  const dy = pe[1] - quadril[1];
  const dist = Math.max(1, Math.hypot(dx, dy));
  const d = Math.min(Math.max(dist, 12), THIGH + SHIN - 0.6);
  const ux = dx / dist;
  const uy = dy / dist;
  const a = (THIGH * THIGH - SHIN * SHIN + d * d) / (2 * d);
  const h = Math.sqrt(Math.max(0, THIGH * THIGH - a * a));
  return { knee: [quadril[0] + ux * a + uy * h, quadril[1] + uy * a - ux * h], foot: [quadril[0] + ux * d, quadril[1] + uy * d] };
}

const quadril = (p: Postura): [number, number] => [100 + p.hx, HIP_Y + p.hy];
const ombro = (p: Postura, dx: number): [number, number] => offset(quadril(p), p.lean, dx, -51);

/** Ponta do pincel, em unidades do desenho (para os efeitos saírem dela). */
export function pontaDoPincel(p: Postura): [number, number] {
  return along(along(along(ombro(p, 18), p.a1u, UPPER), p.a1f, FORE), p.a1f + p.pulso, PINCEL);
}

function perna(pena: Pena, slot: number, p: Postura, atras: boolean): void {
  const h = offset(quadril(p), p.lean * 0.5, atras ? -11 : 11, 0);
  const pe: Ponto = atras ? [100 + p.f0x, ANKLE_Y - p.f0y] : [100 + p.f1x, ANKLE_Y - p.f1y];
  const { knee, foot } = joelho(h, pe);
  pena.membro([h, knee, foot], 20, atras ? shade(PANTS, 0.8) : PANTS, LW);
  pena.dentro(foot[0], foot[1], atras ? p.f0a : p.f1a, 1, 1, () => pena.peca(`tenis-${slot}`));
}

function braco(pena: Pena, slot: number, color: string, p: Postura, d: Detalhes, atras: boolean): void {
  const { skin } = lookOf(slot);
  const [u, f] = atras ? [p.a0u, p.a0f] : [p.a1u, p.a1f];
  const s = ombro(p, atras ? -18 : 18);
  const cotovelo = along(s, u, UPPER);
  const mao = along(cotovelo, f, FORE);
  const cor = atras ? shade(color, 0.8) : color;
  pena.membro([s, cotovelo, mao], 17, cor, LW);
  // Punho do moletom.
  pena.membro([along(mao, f, -9), along(mao, f, -7)], 17, shade(cor, 0.78), 0);
  if (!atras) {
    pena.dentro(mao[0], mao[1], -(f + p.pulso), 1, 1, () => {
      pena.peca('pincel');
      if (d.carga > 0) {
        pena.bola(0, 52, 10 + 14 * d.carga, PALETTE.amarelo, 0, 0.25 + 0.25 * d.carga);
        pena.bola(0, 52, 5 + 7 * d.carga, WHITE, 0, 0.6);
      }
      if (d.magia > 0) {
        const m = d.magia;
        const faisca = (id: string, x: number, y: number, r: number) => pena.dentro(x, y, 60 * (1 - m), r * m, r * m, () => pena.peca(id));
        pena.bola(0, 66, 17 * m, PALETTE.amarelo, 0, 0.4 * m);
        faisca('faisca', 0, 76, 1.5);
        faisca('brilho', -17, 62, 0.8);
        faisca('brilho', 17, 64, 0.95);
        faisca('faisca', 7, 98 - 10 * m, 0.7);
      }
    });
  }
  pena.bola(mao[0], mao[1], 9.5, atras ? shade(skin, 0.88) : skin, 4.6);
}

/** Cachecol voando: duas pontas em fita, que ondulam com o vento atrasado. */
function pontasDoCachecol(pena: Pena, color: string, d: Detalhes): void {
  const fita = (base: number, comprimento: number, cor: string) => {
    const pontos: Array<[number, number]> = [[-20, 38]];
    for (let i = 1; i <= 4; i++) {
      const k = i / 4;
      const vento = d.vento * (1 - k) + d.ventoPonta * k;
      const giro = -Math.max(-20, Math.min(150, base + vento * 1.5 + 9 * Math.sin(k * 5 + d.ventoPonta * 0.14)));
      pontos.push(along(pontos[i - 1]!, giro, comprimento / 4));
    }
    pena.membro(pontos, 11, cor, 4.6);
  };
  fita(24, 40, shade(color, 0.78));
  fita(44, 48, color);
}

function cabeca(pena: Pena, slot: number, color: string, d: Detalhes): void {
  const v = d.vento;
  if (slot === 1) pontasDoCachecol(pena, color, d);
  if (slot === 2) pena.dentro(-37, -8, v * 0.8, 1, 1, () => pena.peca('rabo'));
  if (slot === 3) {
    pena.dentro(-25, -36, -v * 0.35, 1, 1, () => pena.peca('gato0'));
    pena.dentro(27, -35, -v * 0.35, 1, 1, () => pena.peca('gato1'));
  }
  pena.peca(`cabeca-${slot}`);
  if (slot === 3) pena.dentro(3, 1, 0, 0.92, 0.92, () => pena.peca(`rosto-${d.rosto}`));
  else pena.peca(`rosto-${d.rosto}`);
  if (slot === 0) pena.dentro(-2, -33, 8 - v * 0.3, 1, 1 + Math.min(0.12, Math.abs(v) * 0.002), () => pena.peca('chapeu'));
  if (slot === 1) {
    pena.membro([[-27, 34], [-8, 42], [12, 42], [30, 34]], 13, color, 4.6);
    pena.membro([[-22, 34], [-6, 40], [10, 40]], 3, glowOf(slot, color), 0);
  }
  if (slot === 2) {
    // Antena: a haste verga e a bolinha chega depois.
    const meio = along([0, -38], 180 + v * 0.5, 16);
    const ponta = along(meio, 180 + d.ventoPonta * 1.3, 18);
    pena.membro([[0, -38], meio, ponta], 5, INK, 0);
    pena.dentro(ponta[0], ponta[1] - 7, 0, 1, 1, () => pena.peca('bolinha'));
  }
  if (slot === 4) pena.dentro(-1, -32 - Math.max(0, v) * 0.1, -9 - v * 0.22, 1, 1, () => pena.peca('boina'));
}

/** Monta o boneco inteiro, de trás para a frente. */
export function desenharRiscote(pena: Pena, slot: number, color: string, p: Postura, d: Detalhes): void {
  const h = quadril(p);
  if (d.arco && d.arco.forca > 0.02) {
    // O pincel cortando o ar: um leque claro que afina para onde ele veio.
    const s = ombro(p, 18);
    const n = 24;
    for (let i = 0; i < n; i++) {
      const k = (i + 1) / n;
      const [x, y] = along(s, d.arco.de + (d.arco.ate - d.arco.de) * k, UPPER + FORE + PINCEL * 0.7);
      pena.bola(x, y, 2 + 10 * k, k > 0.6 ? WHITE : PALETTE.amarelo, 0, d.arco.forca * k * 0.4);
    }
  }
  braco(pena, slot, color, p, d, true);
  perna(pena, slot, p, true);
  perna(pena, slot, p, false);
  pena.dentro(h[0], h[1], p.lean, 1, 1, () => pena.peca(`tronco-${slot}`));
  braco(pena, slot, color, p, d, false);
  const c = offset(h, p.lean, 5, -102 + p.hd);
  pena.dentro(c[0], c[1], p.lean * 0.6 + p.tilt, HEAD_SCALE, HEAD_SCALE, () => cabeca(pena, slot, color, d));
  if (d.estrelas) {
    const { volta, alfa } = d.estrelas;
    for (let i = 0; i < 3; i++) {
      const a = volta + (i * Math.PI * 2) / 3;
      const s = 1 + 0.3 * Math.sin(a);
      pena.dentro(c[0] + 58 * Math.cos(a), c[1] - 62 + 13 * Math.sin(a), a * 40, s, s, () => pena.peca('estrela', alfa));
    }
  }
}

/** Pena que escreve SVG. */
class PenaSvg implements Pena {
  texto = '';
  private readonly pecas: Record<string, Peca>;
  constructor(pecas: Record<string, Peca>) {
    this.pecas = pecas;
  }
  dentro(x: number, y: number, giro: number, sx: number, sy: number, desenhar: () => void): void {
    this.texto += `<g transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${giro.toFixed(1)}) scale(${sx.toFixed(3)} ${sy.toFixed(3)})">`;
    desenhar();
    this.texto += '</g>';
  }
  peca(id: string, alfa = 1): void {
    const svg = this.pecas[id]?.svg ?? '';
    this.texto += alfa < 1 ? `<g opacity="${alfa.toFixed(2)}">${svg}</g>` : svg;
  }
  membro(pontos: readonly Ponto[], largura: number, cor: string, contorno: number): void {
    this.texto += contorno > 0 ? capsule(pontos, largura, cor, contorno) : line(pontos.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join(' '), largura, cor);
  }
  bola(x: number, y: number, r: number, cor: string, contorno: number, alfa = 1): void {
    this.texto += contorno > 0 ? oval(x, y, r, r, cor, contorno) : `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${r.toFixed(1)}" fill="${cor}" opacity="${alfa.toFixed(2)}"/>`;
  }
}

const QUADRO_INTEIRO = `${QUADRO.x} ${QUADRO.y} ${QUADRO.w} ${QUADRO.h}`;
/** Recorte justo do boneco de pé, para a escolha de personagem. */
export const RETRATO = '-8 -36 212 340';

/** SVG de um riscote numa postura (de pé, se nada for dito), olhando para a direita. */
export function riscoteSvg(slot: number, color: string, postura: Postura = DE_PE, detalhes: Detalhes = SEM_DETALHES, quadro: string = QUADRO_INTEIRO): string {
  const pena = new PenaSvg({ ...pecasComuns(), ...pecasDoRiscote(slot, color) });
  desenharRiscote(pena, slot, color, postura, detalhes);
  return svgDoc(quadro, `<ellipse cx="100" cy="292" rx="42" ry="7" fill="${INK}" opacity="0.16"/>${pena.texto}`);
}
