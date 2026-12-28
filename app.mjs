import { loterias, cabecalho, MAX_JOGOS } from "./motor.mjs";

const el = id => document.getElementById(id);
const modalidade = el("modalidade");
const quantidade = el("quantidade");
const usar = el("usar");
const campos = [...el("limites").querySelectorAll("input")];
const acoes = ["copiar", "baixar", "limpar"];
let worker;
let texto = "";
let codigoLote;
let gerados = 0;

for (const [codigo, { nome }] of Object.entries(loterias)) {
  modalidade.add(new Option(nome, codigo));
}

function selecionar() {
  const { min, max, qtd, padrao } = loterias[modalidade.value];
  const dicas = {
    super: "Um dígito de 0 a 9 em cada coluna.",
    time: "10 números de 1 a 80. Escolha o Time do Coração no volante.",
    sorte: "7 números de 1 a 31 e um Mês da Sorte."
  };
  el("regra").textContent = dicas[modalidade.value] || `${qtd} números de ${min} a ${max}.`;
  el("filtros").hidden = !padrao;
  usar.checked = Boolean(padrao);
  el("limites").disabled = !padrao;
  if (padrao) campos.forEach((campo, i) => campo.value = padrao[i]);
  el("erro").textContent = "";
}
modalidade.onchange = selecionar;
selecionar();
usar.onchange = () => el("limites").disabled = !usar.checked;

function inteiro(campo) {
  const valor = campo.value.trim();
  return /^[+-]?\d+$/.test(valor) ? Number(valor) : NaN;
}
for (const [id, passo] of [["menos", -1], ["mais", 1]]) {
  el(id).onclick = () => {
    quantidade.value = Math.min(MAX_JOGOS, Math.max(1, (inteiro(quantidade) || 1) + passo));
  };
}

function atualizarControles() {
  el("opcoes").disabled = !!worker;
  el("gerar").hidden = !!worker;
  el("cancelar").hidden = !worker;
  el("cancelar").disabled = false;
  el("progresso").hidden = !worker;
  for (const id of acoes) el(id).disabled = !!worker || !texto;
}

function limpar() {
  texto = "";
  gerados = 0;
  el("jogos").replaceChildren();
  el("estado").textContent = "";
  el("erro").textContent = "";
  el("manual").hidden = true;
  el("manual").value = "";
  el("vazio").hidden = false;
  atualizarControles();
}
el("limpar").onclick = limpar;

function exibir({ indice, numeros, detalhes, mes, linha }) {
  texto += linha + "\n";
  const item = document.createElement("li");
  const numero = document.createElement("b");
  numero.textContent = String(indice).padStart(3, "0");
  item.append(numero);
  const grupo = document.createElement("div");
  item.append(grupo);
  if (!numeros) {
    grupo.textContent = "Sem combinação encontrada no limite de tentativas.";
    grupo.className = "falha";
    return item;
  }
  gerados++;
  const bolas = document.createElement("div");
  bolas.className = "numeros";
  numeros.forEach((valor, i) => {
    const bola = document.createElement("span");
    bola.textContent = String(valor).padStart(2, "0");
    if (codigoLote === "super") {
      const coluna = document.createElement("small");
      coluna.textContent = "C" + (i + 1);
      bola.textContent = valor;
      bola.prepend(coluna);
    }
    bolas.append(bola);
  });
  grupo.append(bolas);
  const info = [];
  if (detalhes) info.push(`${detalhes.pares} pares · ${numeros.length - detalhes.pares} ímpares · Soma ${detalhes.soma}`);
  if (mes) info.push("Mês da Sorte: " + mes);
  if (codigoLote === "time") info.push("Time do Coração: escolher no volante");
  if (info.length) {
    const legenda = document.createElement("p");
    legenda.textContent = info.join("   ·   ");
    grupo.append(legenda);
  }
  return item;
}

function terminar(mensagem) {
  worker?.terminate();
  worker = null;
  el("estado").textContent = mensagem;
  atualizarControles();
}

el("config").onsubmit = event => {
  event.preventDefault();
  if (worker) return;
  const dados = {
    codigo: modalidade.value,
    quantidade: inteiro(quantidade),
    filtro: usar.checked ? campos.map(inteiro) : null
  };
  el("erro").textContent = "";
  const estadoAnterior = el("estado").textContent;
  let iniciou = false;
  const falhar = mensagem => {
    terminar(iniciou ? `Geração interrompida. ${gerados} jogos gerados.` : estadoAnterior);
    if (iniciou && !gerados) {
      texto = "";
      el("vazio").hidden = false;
      atualizarControles();
    }
    el("erro").textContent = mensagem;
  };
  try {
    worker = new Worker(new URL("./geracao.worker.mjs", import.meta.url), { type: "module" });
    const atual = worker;
    worker.onerror = () => {
      if (worker === atual) falhar("Não foi possível executar a geração no navegador.");
    };
    worker.onmessage = ({ data }) => {
      if (worker !== atual) return;
      if (data.tipo === "erro") {
        falhar(data.mensagem);
        return;
      }
      if (data.tipo === "inicio") {
        limpar();
        iniciou = true;
        codigoLote = dados.codigo;
        texto = cabecalho(dados);
        el("vazio").hidden = true;
        el("estado").textContent = "Gerando jogos…";
        return;
      }
      const nome = loterias[codigoLote].nome;
      if (data.tipo === "progresso") {
        const itens = data.resultados.map(exibir);
        el("jogos").append(...itens);
        const posicao = data.resultados.at(-1).indice;
        el("progresso").value = posicao;
        el("estado").textContent = `${nome} · ${posicao} de ${dados.quantidade} processados`;
      } else {
        texto += data.rodape;
        const estado = data.cancelado ? "Cancelado" : "Concluído";
        terminar(`${nome} · ${estado} · ${gerados} de ${dados.quantidade} jogos gerados`);
      }
    };
    el("progresso").max = dados.quantidade || 1;
    el("progresso").value = 0;
    el("estado").textContent = "Gerando jogos…";
    atualizarControles();
    worker.postMessage(dados);
  } catch {
    falhar("Não foi possível iniciar a geração no navegador.");
  }
};

el("cancelar").onclick = () => {
  el("cancelar").disabled = true;
  worker.postMessage({ tipo: "cancelar" });
};

el("copiar").onclick = async () => {
  try {
    await navigator.clipboard.writeText(texto.trim());
    el("estado").textContent = "Resultados copiados.";
  } catch {
    const manual = el("manual");
    manual.hidden = false;
    manual.value = texto.trim();
    manual.focus();
    manual.select();
    el("estado").textContent = "Copie o texto selecionado.";
  }
};

el("baixar").onclick = () => {
  const arquivo = new Blob(["\uFEFF", texto.replaceAll("\n", "\r\n")], { type: "text/plain;charset=utf-8" });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(arquivo);
  link.download = `jogos_${codigoLote}.txt`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 30000);
};
