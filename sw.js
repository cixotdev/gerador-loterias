const versao = "1.1.0";
const prefixo = "gerador-loterias:";
const nome = prefixo + versao;
const arquivos = {
  "analise.mjs?v=1.1.0": "37c7e9b42e1bdfea57387122c8336ca0e8781d8bc0f663027181312fafa8b949",
  "app.mjs?v=1.1.0": "6c16b1db3b74f99db9ab3e3de2b6dd06a6786327916614d6573dd22fe1f0319b",
  "estilos.css?v=1.1.0": "7d59d764ee12fbe6bf741518b7329a264b7694e131a8d283b26c170c543d4c48",
  "geracao.worker.mjs?v=1.1.0": "63731d1e02e5d968c3f069ccb301b564867246bc5f9877dc58adcea91253961d",
  "icone-192.png": "b933a5959cad777957e93693817ea929b369d855c6815e1f1cbd1e04c1449a28",
  "icone-512.png": "3d198b2aa36098d41be558a8bdd1b7542cbc026dceabd96a6e5673da7b76347c",
  "index.html": "26f75996ed7b89f4035f2f9878799dbdb7dc341476473eadea4120f879b5e4e2",
  "lote.mjs?v=1.1.0": "54661de524df59fd99ddffe3fbdc9fd4c3d20847a418396b0b1527b694ada5c5",
  "manifest.webmanifest": "60d1f3324d429edcd3235936d6f8b402fafd8022f7b18999a50ced115a9114ac",
  "motor.mjs": "1a06950637d481d1124ae2caaf11510aee67467a9e2dfbdceafe77ce74de402b"
};

async function instalar() {
  const cache = await caches.open(nome);
  try {
    for (const [caminho, esperado] of Object.entries(arquivos)) {
      const resposta = await fetch(caminho, { cache: "reload", redirect: "error" });
      if (!resposta.ok) throw new Error("Falha ao carregar " + caminho);
      const bytes = await resposta.clone().arrayBuffer();
      const hash = await crypto.subtle.digest("SHA-256", bytes);
      const obtido = [...new Uint8Array(hash)].map(v => v.toString(16).padStart(2, "0")).join("");
      if (obtido !== esperado) throw new Error("Versão incompatível: " + caminho);
      await cache.put(caminho, resposta);
    }
  } catch (erro) {
    await caches.delete(nome);
    throw erro;
  }
}

self.addEventListener("install", evento => evento.waitUntil(instalar()));

// A versão nova aguarda o fechamento das abas da versão anterior.
self.addEventListener("activate", evento => {
  evento.waitUntil((async () => {
    for (const chave of await caches.keys()) {
      if (chave.startsWith(prefixo) && chave !== nome) await caches.delete(chave);
    }
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", evento => {
  const { request } = evento;
  if (request.method !== "GET" || !request.url.startsWith(self.registration.scope)) return;
  const url = new URL(request.url);
  const caminho = url.href.slice(self.registration.scope.length);
  const chave = request.mode === "navigate" && ["", "index.html"].includes(url.pathname.slice(new URL(self.registration.scope).pathname.length))
    ? "index.html" : caminho;
  if (!Object.hasOwn(arquivos, chave)) {
    if (["script", "worker", "style"].includes(request.destination)) evento.respondWith(Response.error());
    return;
  }
  evento.respondWith(caches.open(nome).then(cache => cache.match(chave)).then(resposta => resposta || Response.error()));
});
