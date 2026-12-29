import { cabecalho, loterias } from "./motor.mjs";

export function novoLote(dados) {
  return {
    ...dados, jogos: [], falhas: [], tentativas: 0, duracao: 0,
    estado: "gerando", erro: "", rodape: ""
  };
}

export function registrar(lote, resultados) {
  for (const item of resultados) {
    if (item.numeros) lote.jogos.push(item);
    else lote.falhas.push(item);
    lote.tentativas += item.tentativas;
  }
}

export function finalizar(lote, evento, duracao) {
  lote.duracao = duracao;
  lote.tentativas = evento.tentativas ?? lote.tentativas;
  lote.rodape = evento.rodape || "";
  lote.erro = evento.mensagem || "";
  lote.estado = lote.erro ? "erro" : evento.cancelado ? "cancelado" :
    !lote.jogos.length ? "vazio" : lote.falhas.length ? "parcial" : "concluido";
}

export function itens(lote) {
  return [...lote.jogos, ...lote.falhas].sort((a, b) => a.indice - b.indice);
}

export function texto(lote) {
  const linhas = itens(lote).map(item => item.linha + "\n").join("");
  const interrupcao = lote.erro ? `\nInterrompido: ${lote.erro}\n` : "";
  return cabecalho(lote) + linhas + lote.rodape + interrupcao;
}

export function csv(lote) {
  const { codigo, filtro } = lote;
  const { nome, qtd } = loterias[codigo];
  const campos = Array.from({ length: qtd }, (_, i) => codigo === "super" ? `C${i+1}` : `Número ${i+1}`);
  const linhas = [["Modalidade", "Jogo", "Estado", "Filtro", ...campos, "Soma", "Pares", "Ímpares",
    "Mês da Sorte", "Time do Coração", "Tentativas"]];
  const regra = filtro ? `Soma ${filtro[0]}–${filtro[1]} / Pares ${filtro[2]}–${filtro[3]}` : "Livre";
  for (const jogo of itens(lote)) {
    const { numeros, indice, mes, tentativas } = jogo;
    const pares = numeros?.filter(n => n % 2 === 0).length;
    const soma = numeros?.reduce((a, b) => a + b, 0);
    linhas.push([nome, indice, numeros ? "Aceito" : "Limite de tentativas", regra,
      ...(numeros || Array(qtd).fill("")), soma, pares, numeros ? qtd - pares : "",
      mes, codigo === "time" && numeros ? "Escolher no volante" : "", tentativas]);
  }
  return linhas.map(linha => linha.map(valor => '"' + String(valor ?? "").replaceAll('"', '""') + '"').join(";")).join("\n") + "\n";
}
