import { criarLote } from "./motor.mjs";

let lote;
let cancelado = false;
let tentativas = 0;

function processar() {
  const resultados = [];
  try {
    const inicio = performance.now();
    for (let i = 0; i < 512 && !cancelado && !lote.concluido; i++) {
      tentativas++;
      const resultado = lote.tentar();
      if (resultado) resultados.push(resultado);
      if (i % 32 === 31 && performance.now() - inicio >= 8) break;
    }
    if (resultados.length) postMessage({ tipo: "progresso", resultados });
    if (cancelado || lote.concluido) {
      postMessage({ tipo: "fim", cancelado, tentativas, ...lote.resumo() });
      return;
    }
    setTimeout(processar, 0);
  } catch (erro) {
    if (resultados.length) postMessage({ tipo: "progresso", resultados });
    postMessage({ tipo: "erro", mensagem: erro.message, tentativas, ...lote.resumo() });
  }
}

self.onmessage = ({ data }) => {
  if (data.tipo === "cancelar") {
    cancelado = true;
    return;
  }
  try {
    if (data.versao && data.versao !== "1.1.0") {
      throw new Error("Versão incompatível. Recarregue a página antes de gerar.");
    }
    lote = criarLote(data);
    postMessage({ tipo: "inicio" });
    processar();
  } catch (erro) {
    postMessage({ tipo: "erro", mensagem: erro.message });
  }
};
