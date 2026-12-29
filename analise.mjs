import { loterias, MAX_TENTATIVAS } from "./motor.mjs";

const tabelas = new Map();

function combinacoes(n, k) {
  let valor = 1n;
  for (let i = 1; i <= k; i++) valor = valor * BigInt(n - i + 1) / BigInt(i);
  return valor;
}

// Cada célula conta subconjuntos de tamanho k com determinada soma e paridade.
function tabela(codigo) {
  if (tabelas.has(codigo)) return tabelas.get(codigo);
  const { max, qtd } = loterias[codigo];
  const base = max * qtd + 1;
  const dp = Array.from({ length: qtd + 1 }, () => new Map());
  dp[0].set(0, 1n);
  for (let n = 1; n <= max; n++) {
    const incremento = n + (n % 2 === 0 ? base : 0);
    for (let k = Math.min(n, qtd); k > 0; k--) {
      for (const [chave, total] of dp[k - 1]) {
        const proxima = chave + incremento;
        dp[k].set(proxima, (dp[k].get(proxima) || 0n) + total);
      }
    }
  }
  const linhas = Array.from(dp[qtd], ([chave, total]) => ({
    soma: chave % base, pares: Math.floor(chave / base), total
  }));
  tabelas.set(codigo, linhas);
  return linhas;
}

export function diagnostico({ codigo, quantidade, filtro }) {
  const { min, max, qtd, padrao } = loterias[codigo];
  const total = codigo === "super" ? 10n ** 7n : combinacoes(max - min + 1, qtd);
  let admitidas = total;
  if (filtro) {
    if (!padrao || filtro.length !== 4 || !filtro.every(Number.isSafeInteger)) return null;
    const [a, b, c, d] = filtro;
    if (a > b || c > d || c < 0 || d > qtd) return null;
    admitidas = 0n;
    for (const linha of tabela(codigo)) {
      if (a <= linha.soma && linha.soma <= b && c <= linha.pares && linha.pares <= d) {
        admitidas += linha.total;
      }
    }
  }
  const proporcao = Number(admitidas) / Number(total);
  const excesso = Number.isSafeInteger(quantidade) && BigInt(quantidade) > admitidas;
  // Condicionada ao sucesso das posições anteriores, a última tem o maior risco.
  const restantes = excesso ? 0 : Math.max(0, Number(admitidas) - Math.max(0, quantidade - 1));
  const risco = Math.exp(MAX_TENTATIVAS * Math.log1p(-restantes / Number(total)));
  const riscoInicial = Math.exp(MAX_TENTATIVAS * Math.log1p(-proporcao));
  return { total, admitidas, proporcao, excesso, risco, riscoInicial };
}

function incrementar(mapa, chave) {
  mapa.set(chave, (mapa.get(chave) || 0) + 1);
}

export function estatisticas(lote) {
  const { codigo, jogos } = lote;
  const { min, max } = loterias[codigo];
  const frequencias = new Map();
  const intervalos = new Map();
  const somas = new Map();
  const meses = new Map();
  let pares = 0;
  let impares = 0;
  for (const { numeros, mes } of jogos) {
    let soma = 0;
    numeros.forEach((n, i) => {
      soma += n;
      if (n % 2) impares++;
      else pares++;
      incrementar(frequencias, codigo === "super" ? `C${i + 1} · ${n}` : n);
      const inicio = min + Math.floor((n - min) / 10) * 10;
      incrementar(intervalos, `${inicio}–${Math.min(max, inicio + 9)}`);
    });
    incrementar(somas, soma);
    if (mes) incrementar(meses, mes);
  }
  const comuns = new Map([...frequencias].filter(([, n]) => n > 1));
  return { frequencias, intervalos, somas, meses, pares, impares, comuns };
}
