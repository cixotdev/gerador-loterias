import { loterias, MAX_JOGOS } from "./motor.mjs";
import { diagnostico, estatisticas } from "./analise.mjs?v=1.1.0";
import { novoLote, registrar, finalizar, texto, csv } from "./lote.mjs?v=1.1.0";

const el = id => document.getElementById(id);
const quantidade = el("quantidade");
const usar = el("usar");
const campos = [...el("limites").querySelectorAll("input")];
const tema = el("tema");
const chave = "gerador-loterias:preferencias";
const formato = new Intl.NumberFormat("pt-BR");
const numero = n => formato.format(n);
let worker;
let lote;
let inicio;
let avisoTimer;
let copia = 0;
let preferencias = {};

try {
  preferencias = JSON.parse(localStorage.getItem(chave)) || {};
} catch {
  // A página também funciona com armazenamento bloqueado.
}

function inteiro(campo) {
  const valor = campo.value.trim();
  return /^[+-]?\d+$/.test(valor) ? Number(valor) : NaN;
}

function criar(tag, texto) {
  const elemento = document.createElement(tag);
  if (texto !== undefined) elemento.textContent = texto;
  return elemento;
}

function configuracao() {
  return {
    codigo: el("modalidades").querySelector(":checked").value,
    quantidade: inteiro(quantidade),
    filtro: usar.checked ? campos.map(inteiro) : null
  };
}

function salvar() {
  const { codigo, quantidade, filtro } = configuracao();
  if (!Number.isInteger(quantidade) || quantidade < 1 || quantidade > MAX_JOGOS) return;
  if (filtro && !filtro.every(Number.isSafeInteger)) return;
  try {
    localStorage.setItem(chave, JSON.stringify({ codigo, quantidade, filtro, tema: tema.value,
      limites: campos.map(inteiro) }));
  } catch {
    el("offline").textContent = "O navegador bloqueou o armazenamento das preferências.";
  }
}

function percentual(n) {
  if (n > 0 && n < .000001) return "menos de 0,0001%";
  if (n < 1 && n > .999999) return "mais de 99,9999%";
  return n.toLocaleString("pt-BR", { style: "percent", maximumFractionDigits: 4 });
}

function atualizarDiagnostico() {
  const dados = configuracao();
  const analise = diagnostico(dados);
  const aviso = el("aviso");
  aviso.textContent = "";
  el("erro").textContent = "";
  el("diagnostico").hidden = !analise;
  if (!analise) {
    aviso.textContent = "Revise os limites de soma e pares.";
    return;
  }
  const { total, admitidas, proporcao, excesso, risco, riscoInicial } = analise;
  const riscoTexto = !excesso && dados.quantidade > 0 && risco > 0
    ? ` Risco de esgotar as tentativas na última posição, se as anteriores tiverem sucesso: ${percentual(risco)}.` : "";
  el("contagem").textContent = `${numero(admitidas)} de ${numero(total)} combinações. ` +
    `${percentual(proporcao)} permitidas e ${percentual(1 - proporcao)} excluídas.` + riscoTexto +
    (dados.codigo === "sorte" ? " A contagem considera os números, sem o mês." : "");
  if (!admitidas) aviso.textContent = "Nenhuma combinação atende aos filtros. Ajuste a soma ou os pares.";
  else if (excesso) {
    aviso.textContent = `Combinações distintas disponíveis: ${numero(admitidas)} para ${dados.quantidade} jogos.`;
    if (riscoInicial >= .01) aviso.textContent += ` Risco de esgotar 50 mil tentativas já na primeira posição: ${percentual(riscoInicial)}.`;
  }
  else if (risco >= .01 && dados.quantidade > 0) {
    aviso.textContent = `Risco de esgotar 50 mil tentativas na última posição: ${percentual(risco)}. Amplie os filtros se desejar.`;
  }
  salvar();
}

function selecionar(codigo, restaurar = false) {
  const { min, max, qtd, padrao } = loterias[codigo];
  el("modalidades").querySelector(`[value="${codigo}"]`).checked = true;
  const dicas = {
    super: "Um dígito de 0 a 9 em cada coluna.",
    time: "10 números de 1 a 80. Escolha o Time do Coração no volante.",
    sorte: "7 números de 1 a 31 e um Mês da Sorte."
  };
  el("regra").textContent = dicas[codigo] || `${qtd} números de ${min} a ${max}.`;
  const limites = restaurar && Array.isArray(preferencias.limites) &&
    preferencias.limites.length === 4 && preferencias.limites.every(Number.isSafeInteger)
    ? preferencias.limites : padrao;
  el("filtros").hidden = !padrao;
  usar.checked = Boolean(padrao && (!restaurar || preferencias.filtro !== null));
  el("livre").checked = !usar.checked;
  el("limites").disabled = !usar.checked;
  if (padrao) campos.forEach((campo, i) => campo.value = limites[i]);
  atualizarDiagnostico();
}

for (const [codigo, { nome }] of Object.entries(loterias)) {
  const rotulo = criar("label");
  const radio = criar("input");
  radio.type = "radio";
  radio.name = "modalidade";
  radio.value = codigo;
  radio.onchange = () => selecionar(codigo);
  rotulo.dataset.codigo = codigo;
  rotulo.append(radio, criar("i"), nome);
  el("modalidades").append(rotulo);
}
tema.onchange = () => {
  document.documentElement.dataset.tema = tema.value;
  salvar();
};
tema.value = ["claro", "escuro"].includes(preferencias.tema) ? preferencias.tema : "auto";
document.documentElement.dataset.tema = tema.value;
if (Number.isInteger(preferencias.quantidade) && preferencias.quantidade >= 1 && preferencias.quantidade <= MAX_JOGOS) {
  quantidade.value = preferencias.quantidade;
}
selecionar(Object.hasOwn(loterias, preferencias.codigo) ? preferencias.codigo : "mega", true);

el("restaurar").onclick = () => {
  quantidade.value = 5;
  tema.value = "auto";
  document.documentElement.dataset.tema = "auto";
  selecionar("mega");
};
for (const id of ["livre", "usar"]) {
  el(id).onchange = () => {
    el("limites").disabled = !usar.checked;
    atualizarDiagnostico();
  };
}
for (const campo of [quantidade, ...campos]) campo.oninput = atualizarDiagnostico;
for (const [id, passo] of [["menos", -1], ["mais", 1]]) {
  el(id).onclick = () => {
    quantidade.value = Math.min(MAX_JOGOS, Math.max(1, (inteiro(quantidade) || 1) + passo));
    atualizarDiagnostico();
  };
}
for (const botao of el("atalhos").querySelectorAll("button")) {
  botao.onclick = () => {
    quantidade.value = botao.textContent;
    atualizarDiagnostico();
  };
}

function notificar(mensagem) {
  clearTimeout(avisoTimer);
  el("notificacao").textContent = mensagem;
  avisoTimer = setTimeout(() => el("notificacao").textContent = "", 4000);
}

function controles() {
  for (const id of ["opcoes", "gerar", "restaurar"]) el(id).disabled = !!worker;
  el("andamento").hidden = !worker;
  el("cancelar").disabled = false;
  for (const id of ["copiar", "baixar", "limpar", "csv"]) el(id).disabled = !!worker || !lote;
  el("csv").disabled ||= !lote?.jogos.length;
  el("baixar").textContent = lote && !lote.jogos.length ? "Relatório TXT" : "TXT";
  el("copiar").textContent = lote && !lote.jogos.length ? "Copiar relatório" : "Copiar";
  el("ferramentas").hidden = !!worker || !lote;
  el("navegar").hidden = !lote || lote.jogos.length + lote.falhas.length < 2;
}

function limpar() {
  copia++;
  lote = null;
  el("jogos").replaceChildren();
  el("dados").replaceChildren();
  el("estatisticas").open = false;
  el("indice").value = "";
  el("manual").hidden = true;
  el("manual").value = "";
  el("resumo").hidden = true;
  el("vazio").hidden = false;
  el("falha").textContent = "";
  el("estado").textContent = "";
  el("notificacao").textContent = "";
  controles();
}
el("limpar").onclick = limpar;

async function copiar(conteudo) {
  const id = ++copia;
  el("manual").hidden = true;
  try {
    await navigator.clipboard.writeText(conteudo);
    if (id === copia) notificar("Resultados copiados.");
  } catch {
    if (id !== copia) return;
    const manual = el("manual");
    manual.hidden = false;
    manual.value = conteudo;
    manual.focus();
    manual.select();
    notificar("Copie o texto selecionado.");
  }
}

function exibir({ indice, numeros, detalhes, mes, linha }) {
  const item = criar("li");
  item.id = "jogo-" + indice;
  item.tabIndex = -1;
  item.append(criar("b", String(indice).padStart(3, "0")));
  const grupo = criar("div");
  item.append(grupo);
  if (!numeros) {
    grupo.textContent = "Sem combinação encontrada no limite de tentativas.";
    grupo.className = "falha";
    return item;
  }
  const bolas = criar("div");
  bolas.className = "numeros";
  if (lote.codigo === "loto") bolas.classList.add("lotomania");
  numeros.forEach((valor, i) => {
    const bola = criar("span", String(valor).padStart(2, "0"));
    if (lote.codigo === "super") {
      bola.textContent = valor;
      bola.prepend(criar("small", "C" + (i + 1)));
    }
    bolas.append(bola);
  });
  grupo.append(bolas);
  const info = [];
  if (detalhes) info.push(`${detalhes.pares} pares · ${numeros.length - detalhes.pares} ímpares · Soma ${detalhes.soma}`);
  if (mes) info.push("Mês da Sorte: " + mes);
  if (lote.codigo === "time") info.push("Time do Coração: escolher no volante");
  if (info.length) grupo.append(criar("p", info.join(" · ")));
  const botao = criar("button", "Copiar");
  botao.type = "button";
  botao.setAttribute("aria-label", "Copiar jogo " + indice);
  botao.onclick = () => copiar(linha);
  item.append(botao);
  return item;
}

function mostrarEstatisticas() {
  const { frequencias, intervalos, somas, meses, pares, impares, comuns } = estatisticas(lote);
  const dados = el("dados");
  const tempo = (lote.duracao / 1000).toLocaleString("pt-BR", { maximumFractionDigits: 3 });
  dados.replaceChildren(criar("p", `${numero(lote.tentativas)} tentativas · ${tempo} s · ${lote.falhas.length} posições esgotadas`));
  if (!lote.jogos.length) return;
  dados.append(criar("p", `${pares} pares · ${impares} ímpares`));
  function tabela(titulo, mapa) {
    const bloco = criar("details");
    bloco.append(criar("summary", titulo));
    const lista = criar("dl");
    for (const [chave, valor] of [...mapa].sort(([a], [b]) => String(a).localeCompare(String(b), "pt-BR", { numeric: true }))) {
      const par = criar("div");
      par.append(criar("dt", chave), criar("dd", valor));
      lista.append(par);
    }
    bloco.append(lista);
    dados.append(bloco);
  }
  tabela(lote.codigo === "super" ? "Frequência por coluna" : "Frequência dos números", frequencias);
  tabela("Intervalos", intervalos);
  tabela("Somas", somas);
  if (meses.size) tabela("Meses da Sorte", meses);
  if (comuns.size) tabela("Presentes em mais de um jogo", comuns);
  if (!lote.filtro && !lote.erro && lote.estado !== "cancelado") {
    dados.append(criar("p", `Duplicatas descartadas: ${numero(lote.tentativas - lote.jogos.length)}`));
  }
}

el("estatisticas").ontoggle = () => {
  if (el("estatisticas").open && lote) mostrarEstatisticas();
};

el("navegar").onsubmit = event => {
  event.preventDefault();
  const alvo = el("jogo-" + inteiro(el("indice")));
  if (!alvo) {
    notificar("Informe uma posição de 1 a " + (lote.jogos.length + lote.falhas.length) + ".");
    return;
  }
  alvo.focus({ preventScroll: true });
  alvo.scrollIntoView({ block: "center" });
};

function terminar(evento) {
  worker.terminate();
  worker = null;
  finalizar(lote, evento, performance.now() - inicio);
  const { estado, jogos, falhas, quantidade, erro } = lote;
  const mensagens = {
    concluido: "Concluído", parcial: "Lote parcial", cancelado: "Cancelado",
    vazio: "Nenhum jogo gerado", erro: "Interrompido"
  };
  el("estado").textContent = `${mensagens[estado]} · ${jogos.length} de ${quantidade} jogos gerados`;
  el("falha").textContent = [erro, falhas.length ?
    `${falhas.length} posições atingiram o limite de 50.000 tentativas. Amplie os filtros para tentar novamente.` : ""]
    .filter(Boolean).join(" ");
  controles();
}

el("config").onsubmit = event => {
  event.preventDefault();
  if (worker) return;
  const dados = configuracao();
  el("erro").textContent = "";
  copia++;
  el("manual").hidden = true;
  el("notificacao").textContent = "";
  let iniciou = false;
  let navegou = false;
  const falhar = mensagem => {
    if (iniciou) return terminar({ mensagem });
    worker?.terminate();
    worker = null;
    el("erro").textContent = mensagem;
    controles();
  };
  try {
    worker = new Worker(new URL("./geracao.worker.mjs?v=1.1.0", import.meta.url), { type: "module" });
    const atual = worker;
    worker.onerror = () => {
      if (worker === atual) falhar("Não foi possível executar a geração no navegador.");
    };
    worker.onmessage = ({ data }) => {
      if (atual !== worker) return;
      if (data.tipo === "inicio") {
        limpar();
        iniciou = true;
        lote = novoLote(dados);
        el("vazio").hidden = true;
        el("resumo").hidden = false;
        const f = dados.filtro;
        el("identidade").textContent = loterias[dados.codigo].nome + (f ?
          ` · Soma ${f[0]}–${f[1]} · ${f[2]}–${f[3]} pares` : " · Sorteio livre");
        el("estado").textContent = "Gerando jogos…";
        return;
      }
      if (data.tipo === "erro" && !iniciou) return falhar(data.mensagem);
      if (data.tipo === "progresso") {
        registrar(lote, data.resultados);
        el("jogos").append(...data.resultados.map(exibir));
        const posicao = data.resultados.at(-1).indice;
        el("progresso").value = posicao;
        el("progressoTexto").textContent = `${posicao} de ${dados.quantidade} posições`;
        el("estado").textContent = `${lote.jogos.length} jogos gerados`;
      } else {
        terminar(data);
      }
      if (!navegou && matchMedia("(max-width: 760px)").matches) {
        navegou = true;
        const topo = el("titulo").getBoundingClientRect().top;
        if (topo > innerHeight * .55) el("titulo").scrollIntoView({ block: "start" });
      }
    };
    inicio = performance.now();
    el("progresso").max = dados.quantidade || 1;
    el("progresso").value = 0;
    el("progressoTexto").textContent = "Gerando jogos…";
    controles();
    worker.postMessage({ ...dados, versao: "1.1.0" });
  } catch {
    falhar("Não foi possível iniciar a geração no navegador.");
  }
};

el("cancelar").onclick = () => {
  el("cancelar").disabled = true;
  el("progressoTexto").textContent = "Cancelando…";
  worker.postMessage({ tipo: "cancelar" });
};

el("copiar").onclick = () => copiar(texto(lote).trim());

function baixar(extensao, conteudo) {
  const tipo = extensao === "csv" ? "text/csv" : "text/plain";
  const arquivo = new Blob(["\uFEFF", conteudo.replaceAll("\n", "\r\n")], { type: tipo + ";charset=utf-8" });
  const link = criar("a");
  link.href = URL.createObjectURL(arquivo);
  link.download = `jogos_${lote.codigo}.${extensao}`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 30000);
}
el("baixar").onclick = () => baixar("txt", texto(lote));
el("csv").onclick = () => baixar("csv", csv(lote));

let instalacao;
window.addEventListener("beforeinstallprompt", event => {
  event.preventDefault();
  instalacao = event;
  el("instalar").hidden = false;
});
el("instalar").onclick = async () => {
  el("instalar").hidden = true;
  await instalacao.prompt();
};
window.addEventListener("appinstalled", () => el("instalar").hidden = true);
if ("serviceWorker" in navigator) {
  navigator.serviceWorker.register("./sw.js", { updateViaCache: "none" })
    .then(() => navigator.serviceWorker.ready)
    .then(registro => {
      const avisar = () => {
        if (registro.waiting) el("offline").textContent = "Atualização pronta. Feche todas as abas do gerador para atualizar.";
      };
      avisar();
      registro.addEventListener("updatefound", () => registro.installing?.addEventListener("statechange", avisar));
    })
    .catch(() => el("offline").textContent = "O modo offline não está disponível neste navegador.");
}
