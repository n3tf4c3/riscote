import type * as Phaser from 'phaser';
import { QUADRO, RISCOTE_K, desenharRiscote, pecasComuns, pecasDoRiscote, type Detalhes, type Peca, type Pena, type Postura } from './riscote';
import { INK, hex } from './svg';
import { rasterSvg } from './textures';

// Boneco articulado no canvas: as peças do riscote (art/riscote.ts) viram bitmaps uma vez e são montadas
// a cada quadro na postura do instante (movimento.ts). O jogo junta os cinco numa textura só, enviada à
// placa uma vez por quadro; a capa desenha direto no canvas dela.

/** As peças são rasterizadas maiores do que aparecem, para girar sem serrilhar. */
const FOLGA = 2;

type Pecas = Map<string, { img: HTMLCanvasElement; box: Peca['box'] }>;
const prontas = new Map<number, Promise<Pecas>>();

/** Rasteriza as peças de todas as vagas para uma escala (pixels da tela por unidade do desenho). */
export function carregarPecas(cores: readonly number[], escala: number): Promise<Pecas> {
  let p = prontas.get(escala);
  if (p) return p;
  p = (async () => {
    const todas = Object.assign({}, pecasComuns(), ...cores.map((c, slot) => pecasDoRiscote(slot, hex(c)))) as Record<string, Peca>;
    const pecas: Pecas = new Map();
    await Promise.all(
      Object.entries(todas).map(async ([id, { svg, box }]) => {
        const doc = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${box.join(' ')}">${svg}</svg>`;
        const s = escala * FOLGA * 1.36;
        pecas.set(id, { img: await rasterSvg(doc, Math.ceil(box[2] * s), Math.ceil(box[3] * s)), box });
      }),
    );
    return pecas;
  })();
  prontas.set(escala, p);
  // Falhou: outra tentativa pode refazer.
  p.catch(() => prontas.delete(escala));
  return p;
}

class PenaCanvas implements Pena {
  constructor(
    private readonly ctx: CanvasRenderingContext2D,
    private readonly pecas: Pecas,
  ) {
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
  }
  dentro(x: number, y: number, giro: number, sx: number, sy: number, desenhar: () => void): void {
    const c = this.ctx;
    c.save();
    c.translate(x, y);
    if (giro) c.rotate((giro * Math.PI) / 180);
    if (sx !== 1 || sy !== 1) c.scale(sx, sy);
    desenhar();
    c.restore();
  }
  peca(id: string, alfa = 1): void {
    const p = this.pecas.get(id);
    if (!p) return;
    const antes = this.ctx.globalAlpha;
    this.ctx.globalAlpha = antes * alfa;
    this.ctx.drawImage(p.img, p.box[0], p.box[1], p.box[2], p.box[3]);
    this.ctx.globalAlpha = antes;
  }
  membro(pontos: ReadonlyArray<readonly [number, number]>, largura: number, cor: string, contorno: number): void {
    const c = this.ctx;
    c.beginPath();
    pontos.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
    if (contorno > 0) {
      c.strokeStyle = INK;
      c.lineWidth = largura + contorno * 2;
      c.stroke();
    }
    c.strokeStyle = cor;
    c.lineWidth = largura;
    c.stroke();
  }
  bola(x: number, y: number, r: number, cor: string, contorno: number, alfa = 1): void {
    const c = this.ctx;
    const antes = c.globalAlpha;
    c.globalAlpha = antes * alfa;
    c.beginPath();
    c.arc(x, y, r, 0, Math.PI * 2);
    c.fillStyle = cor;
    c.fill();
    if (contorno > 0) {
      c.strokeStyle = INK;
      c.lineWidth = contorno;
      c.stroke();
    }
    c.globalAlpha = antes;
  }
}

/** Desenha o boneco com os pés em (0, 0) do contexto, que já deve estar em unidades do desenho. */
export function pintarRiscote(ctx: CanvasRenderingContext2D, pecas: Pecas, slot: number, cor: number, p: Postura, d: Detalhes): void {
  ctx.save();
  ctx.translate(-100, -290);
  desenharRiscote(new PenaCanvas(ctx, pecas), slot, hex(cor), p, d);
  ctx.restore();
}

export interface OpcoesBoneco {
  flip: boolean;
  alpha: number;
  sx: number;
  sy: number;
}

const TEXTURA = 'riscotes-vivos';

/** Os bonecos da partida: uma textura com uma célula por vaga, refeita a cada quadro. */
export class CamadaBonecos {
  private readonly tex: Phaser.Textures.CanvasTexture;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly imagens = new Map<number, Phaser.GameObjects.Image>();
  private readonly usados = new Set<number>();
  private readonly px: number;
  private readonly lado: number;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly pecas: Pecas,
    private readonly cores: readonly number[],
    res: number,
  ) {
    this.px = RISCOTE_K * res;
    this.lado = Math.ceil(QUADRO.w * this.px);
    // Outra arena na mesma partida: a textura é refeita do zero.
    if (scene.textures.exists(TEXTURA)) scene.textures.remove(TEXTURA);
    const canvas = document.createElement('canvas');
    canvas.width = this.lado * cores.length;
    canvas.height = this.lado;
    // Canvas pequeno e lido todo quadro: em memória comum, o envio à placa não espera por ela.
    this.ctx = canvas.getContext('2d', { willReadFrequently: true })!;
    this.tex = scene.textures.addCanvas(TEXTURA, canvas)!;
    cores.forEach((_, i) => this.tex.add(i, 0, i * this.lado, 0, this.lado, this.lado));
  }

  begin(): void {
    this.usados.clear();
  }

  /** Boneco com os pés em (x, y) do mundo. */
  draw(slot: number, p: Postura, d: Detalhes, x: number, y: number, depth: number, o: OpcoesBoneco): void {
    const cor = this.cores[slot];
    if (cor === undefined) return;
    this.usados.add(slot);
    const { ctx, px, lado } = this;
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.beginPath();
    ctx.rect(slot * lado, 0, lado, lado);
    ctx.clip();
    ctx.clearRect(slot * lado, 0, lado, lado);
    ctx.setTransform(px, 0, 0, px, slot * lado + (100 - QUADRO.x) * px, (290 - QUADRO.y) * px);
    pintarRiscote(ctx, this.pecas, slot, cor, p, d);
    ctx.restore();

    let img = this.imagens.get(slot);
    if (!img) {
      img = this.scene.add.image(0, 0, TEXTURA, slot);
      this.imagens.set(slot, img);
    }
    const ox = (100 - QUADRO.x) / QUADRO.w;
    const mundo = lado / px * RISCOTE_K;
    img
      .setVisible(true)
      .setOrigin(o.flip ? 1 - ox : ox, (290 - QUADRO.y) / QUADRO.h)
      .setDisplaySize(mundo * o.sx, mundo * o.sy)
      .setFlipX(o.flip)
      .setPosition(x, y)
      .setAlpha(o.alpha)
      .setDepth(depth);
  }

  end(): void {
    for (const [slot, img] of this.imagens) if (!this.usados.has(slot)) img.setVisible(false);
    if (this.usados.size > 0) this.tex.refresh();
  }
}
