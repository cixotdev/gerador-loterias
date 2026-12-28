export const loterias = {
  mega: { nome: "Mega-Sena", min: 1, max: 60, qtd: 6, padrao: [161, 220, 2, 4] },
  lotof: { nome: "Lotofácil", min: 1, max: 25, qtd: 15, padrao: [175, 215, 6, 9] },
  sorte: { nome: "Dia de Sorte", min: 1, max: 31, qtd: 7, padrao: [100, 129, 2, 5] },
  quina: { nome: "Quina", min: 1, max: 80, qtd: 5 },
  dupla: { nome: "Dupla Sena", min: 1, max: 50, qtd: 6 },
  time: { nome: "Timemania", min: 1, max: 80, qtd: 10 },
  loto: { nome: "Lotomania", min: 0, max: 99, qtd: 50 },
  super: { nome: "Super Sete", min: 0, max: 9, qtd: 7 }
};

const meses = ["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho",
  "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"];

export const MAX_JOGOS = 1000;
export const MAX_TENTATIVAS = 50000;

export function criarFonte() {
  const buffer = new Uint32Array(4096);
  let posicao = buffer.length;
  return n => {
    if (!Number.isInteger(n) || n < 1 || n > 2 ** 32) throw new RangeError("Limite inválido.");
    const limite = Math.floor(2 ** 32 / n) * n;
    for (;;) {
      if (posicao === buffer.length) {
        try {
          globalThis.crypto.getRandomValues(buffer);
        } catch {
          throw new Error("Falha na fonte criptográfica. A geração foi interrompida.");
        }
        posicao = 0;
      }
      const valor = buffer[posicao++];
      if (valor < limite) return valor % n;
    }
  };
}

export function fisherYates(lista, escolher) {
  for (let i = lista.length - 1; i > 0; i--) {
    const j = escolher(i + 1);
    [lista[i], lista[j]] = [lista[j], lista[i]];
  }
}

function somasPossiveis(numeros, qtd) {
  const somas = Array.from({ length: qtd + 1 }, () => new Set());
  somas[0].add(0);
  for (const num of numeros) {
    for (let k = qtd; k > 0; k--) {
      for (const soma of somas[k - 1]) somas[k].add(soma + num);
    }
  }
  return somas;
}

export function validar(codigo, quantidade, filtro) {
  if (!Object.hasOwn(loterias, codigo)) throw new Error("Modalidade inválida.");
  if (!Number.isInteger(quantidade) || quantidade < 1 || quantidade > MAX_JOGOS) {
    throw new Error("Informe uma quantidade entre 1 e 1.000 jogos.");
  }
  if (filtro === null) return;
  const { padrao, qtd, max } = loterias[codigo];
  if (!padrao || !Array.isArray(filtro) || filtro.length !== 4 || !filtro.every(Number.isSafeInteger)) {
    throw new Error("Preencha todos os filtros com números inteiros.");
  }
  const [min, teto, pMin, pMax] = filtro;
  if (min > teto || pMin > pMax) throw new Error("O mínimo deve ser menor ou igual ao máximo.");
  if (pMin < 0 || pMax > qtd) throw new Error(`A quantidade de pares deve estar entre 0 e ${qtd}.`);
  const numeros = Array.from({ length: max }, (_, i) => i + 1);
  const pares = somasPossiveis(numeros.filter(n => n % 2 === 0), qtd);
  const impares = somasPossiveis(numeros.filter(n => n % 2 !== 0), qtd);
  for (let p = pMin; p <= pMax; p++) {
    for (const a of pares[p]) {
      for (const b of impares[qtd - p]) {
        if (min <= a + b && a + b <= teto) return;
      }
    }
  }
  throw new Error("Não existe combinação para esses filtros. Ajuste a soma ou a quantidade de pares.");
}

export function cabecalho({ codigo, quantidade, filtro }) {
  let texto = `${loterias[codigo].nome.toUpperCase()} - ${quantidade} jogo(s)\n`;
  if (filtro) texto += `Filtros: soma ${filtro[0]}-${filtro[1]}; pares ${filtro[2]}-${filtro[3]}\n`;
  return texto + "\n";
}

function formatar(codigo, indice, numeros, detalhes, mes) {
  const prefixo = `Jogo ${String(indice).padStart(3, "0")}  |  `;
  if (!numeros) return prefixo + "Sem combinação encontrada no limite de tentativas.";
  if (codigo === "super") return prefixo + numeros.map((n, i) => `C${i + 1}:${n}`).join("  ");
  let linha = prefixo + numeros.map(n => String(n).padStart(2, "0")).join(" ");
  if (detalhes) linha += `  |  ${detalhes.pares}P ${numeros.length - detalhes.pares}I  |  Soma: ${detalhes.soma}`;
  if (mes) linha += `  |  Mês da Sorte: ${mes}`;
  if (codigo === "time") linha += "  |  Time do Coração: escolher no volante";
  return linha;
}

export function criarLote({ codigo, quantidade, filtro }, escolher = criarFonte()) {
  validar(codigo, quantidade, filtro);
  const { min, max, qtd, padrao } = loterias[codigo];
  const lista = Array.from({ length: max - min + 1 }, (_, i) => min + i);
  const vistos = new Set();
  let indice = 0;
  let tentativas = 0;
  let total = 0;

  function candidato() {
    if (codigo === "super") return Array.from({ length: 7 }, () => escolher(10));
    fisherYates(lista, escolher);
    return lista.slice(0, qtd).sort((a, b) => a - b);
  }

  function tentar() {
    if (indice === quantidade) throw new Error("Lote concluído.");
    tentativas++;
    const numeros = candidato();
    const chave = numeros.join(",");
    let aceito = !vistos.has(chave);
    let detalhes;
    if (aceito && padrao) {
      const soma = numeros.reduce((a, b) => a + b, 0);
      const pares = numeros.filter(n => n % 2 === 0).length;
      detalhes = { soma, pares };
      if (filtro) {
        const [a, b, c, d] = filtro;
        aceito = a <= soma && soma <= b && c <= pares && pares <= d;
      }
    }
    if (!aceito && tentativas < MAX_TENTATIVAS) return null;
    if (aceito) vistos.add(chave);
    const mes = aceito && codigo === "sorte" ? meses[escolher(meses.length)] : null;
    const jogo = aceito ? numeros : null;
    const linha = formatar(codigo, ++indice, jogo, detalhes, mes);
    const resultado = { indice, numeros: jogo, detalhes, mes, linha, tentativas };
    total += tentativas;
    tentativas = 0;
    return resultado;
  }

  return {
    tentar,
    get concluido() { return indice === quantidade; },
    resumo() {
      return { gerados: vistos.size, total, rodape: filtro ? `\nTentativas realizadas: ${total}\n` : "" };
    }
  };
}
