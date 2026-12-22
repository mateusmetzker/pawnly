import {
  bocaEm,
  type Cena,
  cenasNoTempo,
  type Fala,
  fimDaFala,
  type Marca,
  type PalavraDita,
  palavrasDaFala,
} from '@pawnly/core'

/**
 * Quem conduz a aula animada: uma fila de falas, um relógio por fala e o que está aceso no
 * tabuleiro. A voz é o áudio pré-gerado; sem ele, a voz do aparelho; sem as duas, só a legenda.
 */

export type Humor = NonNullable<Cena['humor']> | null

/** O que as cenas desenharam por cima do tabuleiro. */
export interface Desenho {
  casas: readonly string[]
  setas: readonly string[]
  proibidos: readonly string[]
  nome: string | null
  mover: string | null
  vira: string | null
}

export const SEM_DESENHO: Desenho = { casas: [], setas: [], proibidos: [], nome: null, mover: null, vira: null }

export type ModoDeVoz = 'audio' | 'aparelho' | 'legenda'

export interface EstadoDaAula {
  fala: Fala | null
  palavras: readonly PalavraDita[]
  /** Quantas palavras já foram ditas. */
  ditas: number
  desenho: Desenho
  /** A casa onde o Pip está. */
  pip: string
  aponta: string | null
  humor: Humor
  boca: number
  falando: boolean
  pausado: boolean
  mudo: boolean
  modo: ModoDeVoz
  /** O navegador não deixou tocar sem um toque da pessoa. */
  bloqueado: boolean
}

export interface Tocador {
  play(): Promise<void>
  pause(): void
  currentTime: number
  playbackRate?: number
  onended: (() => void) | null
}

export interface Meios {
  /** O áudio e as marcas de uma fala; `null` quando não há arquivo. */
  carregar(voz: string): Promise<{ audio: Tocador; marcas: Marca[] } | null>
  /** Fala com a voz do aparelho; `null` quando não há. Devolve como calar. */
  falarNoAparelho(texto: string, fim: () => void, ritmo?: number): (() => void) | null
}

const TIQUE = 60
const PAUSA_ENTRE_FALAS = 350
/** Áudio sem sair do lugar por este tempo, sem pausa pedida, não vai acabar sozinho. */
const AUDIO_PARADO = 4000
const CHAVE_MUDO = 'pawnly-aula-muda'

function lerMudo(): boolean {
  try {
    return localStorage.getItem(CHAVE_MUDO) === '1'
  } catch {
    return false
  }
}

function aplicar(estado: EstadoDaAula, cena: Cena): EstadoDaAula {
  const limpa = cena.casas || cena.seta || cena.proibido || cena.coluna || cena.fileira || cena.mover
  let desenho = limpa ? SEM_DESENHO : estado.desenho
  const casas = [
    ...(cena.coluna ? [1, 2, 3, 4, 5, 6, 7, 8].map((r) => `${cena.coluna}${r}`) : []),
    ...(cena.fileira ? [...'abcdefgh'].map((f) => `${f}${cena.fileira}`) : []),
    ...(cena.casas ?? []),
    ...(cena.proibido ? [cena.proibido] : []),
  ]
  if (casas.length > 0) desenho = { ...desenho, casas }
  if (cena.seta) desenho = { ...desenho, setas: [cena.seta] }
  if (cena.proibido) desenho = { ...desenho, proibidos: [cena.proibido] }
  if (cena.nome) desenho = { ...desenho, nome: cena.nome }
  if (cena.mover) desenho = { ...desenho, mover: cena.mover, casas: [cena.mover.slice(0, 2), cena.mover.slice(2, 4)] }
  if (cena.vira) desenho = { ...desenho, vira: cena.vira }
  return {
    ...estado,
    desenho,
    pip: cena.pip ?? estado.pip,
    humor: cena.humor ?? estado.humor,
    aponta: cena.aponta ?? (limpa || cena.pip ? null : estado.aponta),
  }
}

export class ControladorDaAula {
  private estado: EstadoDaAula = {
    fala: null,
    palavras: [],
    ditas: 0,
    desenho: SEM_DESENHO,
    pip: 'b3',
    aponta: null,
    humor: null,
    boca: 0,
    falando: false,
    pausado: false,
    mudo: lerMudo(),
    modo: 'legenda',
    bloqueado: false,
  }
  private ouvintes = new Set<() => void>()
  private fila: Fala[] = []
  private relogio: ReturnType<typeof setInterval> | null = null
  private espera: ReturnType<typeof setTimeout> | null = null
  private audio: Tocador | null = null
  private calarAparelho: (() => void) | null = null
  private cenas: { ms: number; cena: Cena }[] = []
  private feitas = 0
  private ms = 0
  private parado = 0
  private antes = 0
  /** Muda a cada fala nova ou interrupção: o que chegar de uma fala velha é ignorado. */
  private vez = 0

  /** A velocidade da voz e da legenda: 1 é a normal. */
  private ritmo = 1

  constructor(private readonly meios: Meios) {}

  /** Troca a velocidade; o áudio em andamento muda na hora. */
  velocidade(ritmo: number): void {
    this.ritmo = ritmo
    if (this.audio) this.audio.playbackRate = ritmo
  }

  assinar = (ouvinte: () => void): (() => void) => {
    this.ouvintes.add(ouvinte)
    return () => this.ouvintes.delete(ouvinte)
  }

  ler = (): EstadoDaAula => this.estado

  private mudar(parte: Partial<EstadoDaAula>): void {
    this.estado = { ...this.estado, ...parte }
    for (const ouvinte of this.ouvintes) ouvinte()
  }

  /** Fala já, largando o que estava dizendo. */
  dizer(falas: readonly Fala[]): void {
    this.parar()
    this.fila = [...falas]
    this.proxima()
  }

  /** Fala depois do que já está dizendo (o passo novo espera o elogio terminar). */
  depois(falas: readonly Fala[]): void {
    if (this.estado.falando) this.fila = [...falas]
    else this.dizer(falas)
  }

  /** Cala e apaga o tabuleiro: a pessoa vai jogar. */
  calar(): void {
    this.parar()
    this.mudar({ desenho: SEM_DESENHO, aponta: null, humor: null, pausado: false })
  }

  private parar(): void {
    this.vez++
    this.fila = []
    if (this.relogio !== null) clearInterval(this.relogio)
    if (this.espera !== null) clearTimeout(this.espera)
    this.relogio = null
    this.espera = null
    this.audio?.pause()
    if (this.audio) this.audio.onended = null
    this.audio = null
    this.calarAparelho?.()
    this.calarAparelho = null
    if (this.estado.falando) this.mudar({ falando: false, boca: 0 })
  }

  private proxima(): void {
    const fala = this.fila.shift()
    if (!fala) return
    const vez = ++this.vez
    this.ms = 0
    this.parado = 0
    this.feitas = 0
    this.antes = Date.now()
    const comecar = (palavras: PalavraDita[], modo: ModoDeVoz) => {
      this.cenas = cenasNoTempo(fala, palavras)
      this.mudar({ fala, palavras, ditas: 0, modo, humor: null, falando: true, pausado: false })
      this.relogio = setInterval(() => this.tique(), TIQUE)
    }
    const semArquivo = () => {
      const calar = this.estado.mudo ? null : this.meios.falarNoAparelho(fala.texto, () => this.acabar(vez), this.ritmo)
      this.calarAparelho = calar
      comecar(palavrasDaFala(fala.texto), calar ? 'aparelho' : 'legenda')
    }
    if (this.estado.mudo) {
      comecar(palavrasDaFala(fala.texto), 'legenda')
      return
    }
    void this.meios
      .carregar(fala.voz)
      .catch(() => null)
      .then((arquivo) => {
        if (vez !== this.vez) return
        if (!arquivo) return semArquivo()
        this.audio = arquivo.audio
        arquivo.audio.playbackRate = this.ritmo
        arquivo.audio.onended = () => this.acabar(vez)
        comecar(palavrasDaFala(fala.texto, arquivo.marcas), 'audio')
        arquivo.audio.play().catch(() => {
          if (vez !== this.vez) return
          this.audio = null
          this.mudar({ modo: 'legenda', bloqueado: true })
        })
      })
  }

  private tique(): void {
    const agora = Date.now()
    const passou = agora - this.antes
    this.antes = agora
    if (this.estado.pausado) return
    const antes = this.ms
    this.ms = this.audio ? this.audio.currentTime * 1000 : this.ms + passou * this.ritmo
    this.parado = this.estado.modo === 'audio' && this.ms === antes ? this.parado + passou : 0
    let estado = this.estado
    while (this.feitas < this.cenas.length && (this.cenas[this.feitas]?.ms ?? 0) <= this.ms) {
      estado = aplicar(estado, (this.cenas[this.feitas++] as { cena: Cena }).cena)
    }
    this.mudar({
      ...estado,
      ditas: estado.palavras.filter((p) => p.de <= this.ms).length,
      boca: bocaEm(this.ms, estado.palavras),
    })
    const fim = fimDaFala(estado.palavras)
    if (estado.modo === 'legenda' && this.ms >= fim) this.acabar(this.vez)
    // o sistema pode pausar o áudio ou não avisar que acabou: a aula não fica presa nele
    if (this.parado >= AUDIO_PARADO) this.acabar(this.vez)
    // a voz do aparelho pode não avisar que acabou
    if (estado.modo === 'aparelho' && this.ms >= fim * 2 + 3000) this.acabar(this.vez)
  }

  private acabar(vez: number): void {
    if (vez !== this.vez || !this.estado.falando) return
    let estado = this.estado
    while (this.feitas < this.cenas.length) estado = aplicar(estado, (this.cenas[this.feitas++] as { cena: Cena }).cena)
    if (this.relogio !== null) clearInterval(this.relogio)
    this.relogio = null
    this.audio = null
    this.calarAparelho = null
    this.mudar({ ...estado, ditas: estado.palavras.length, boca: 0, falando: false })
    if (this.fila.length > 0) {
      this.espera = setTimeout(() => {
        this.espera = null
        this.proxima()
      }, PAUSA_ENTRE_FALAS)
    }
  }

  pausar(): void {
    if (!this.estado.falando) {
      // no intervalo entre duas falas: segura a próxima, e a solta ao continuar
      if (this.espera !== null) {
        clearTimeout(this.espera)
        this.espera = null
        this.mudar({ pausado: true })
      } else if (this.estado.pausado && this.fila.length > 0) {
        this.mudar({ pausado: false })
        this.proxima()
      }
      return
    }
    const pausado = !this.estado.pausado
    if (this.audio) {
      if (pausado) this.audio.pause()
      else void this.audio.play().catch(() => {})
    } else if (this.calarAparelho && this.estado.fala) {
      // pausar a voz do aparelho não é confiável: ao continuar, a fala recomeça
      if (pausado) this.calarAparelho()
      else {
        const resto = [this.estado.fala, ...this.fila]
        this.dizer(resto)
        return
      }
    }
    this.antes = Date.now()
    this.mudar({ pausado, boca: 0 })
  }

  /** Pula a fala atual: o que ela acenderia já fica aceso e vem a seguinte. */
  pular(): void {
    if (!this.estado.falando) return
    const resto = [...this.fila]
    this.audio?.pause()
    this.calarAparelho?.()
    this.fila = []
    this.acabar(this.vez)
    this.vez++
    this.fila = resto
    this.proxima()
  }

  alternarMudo(): void {
    const mudo = !this.estado.mudo
    try {
      localStorage.setItem(CHAVE_MUDO, mudo ? '1' : '0')
    } catch {
      // sem armazenamento a escolha vale só nesta visita
    }
    const atual = this.estado.falando && this.estado.fala ? [this.estado.fala, ...this.fila] : []
    this.mudar({ mudo })
    if (atual.length > 0) this.dizer(atual)
  }

  liberar(): void {
    this.mudar({ bloqueado: false })
  }

  desligar(): void {
    this.parar()
    this.ouvintes.clear()
  }
}
