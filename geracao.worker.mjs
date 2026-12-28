import { criarLote } from "./motor.mjs";

let lote;
let cancelado = false;

function processar() {
  try {
    const resultados = [];
    const inicio = performance.now();
    for (let i = 0; i < 512 && !cancelado && !lote.concluido; i++) {
      const resultado = lote.tentar();
      if (resultado) resultados.push(resultado);
      if (i % 32 === 31 && performance.now() - inicio >= 8) break;
    }
    if (resultados.length) postMessage({ tipo: "progresso", resultados });
    if (cancelado || lote.concluido) {
      postMessage({ tipo: "fim", cancelado, ...lote.resumo() });
      return;
    }
    setTimeout(processar, 0);
  } catch (erro) {
    postMessage({ tipo: "erro", mensagem: erro.message });
  }
}

self.onmessage = ({ data }) => {
  if (data.tipo === "cancelar") {
    cancelado = true;
    return;
  }
  try {
    lote = criarLote(data);
    postMessage({ tipo: "inicio" });
    processar();
  } catch (erro) {
    postMessage({ tipo: "erro", mensagem: erro.message });
  }
};
