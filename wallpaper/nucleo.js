/* Núcleo do wallpaper: layout, registro de componentes, modo organizar, API, áudio e propriedades.
   Nada aqui conhece um componente específico, a não ser a barra de botões.

   Cada componente se registra com componente(tipo, definição):
     nome, icone      como ele aparece no painel "Componente"
     css, classe      estilo próprio e classes extras do elemento
     padrao           opções próprias, guardadas no layout junto de x, y, s (tamanho) e r (giro)
     varios           true se a tela pode ter mais de um
     cheio            true se ocupa a tela inteira (não se move nem muda de tamanho)
     escala           [mínimo, máximo] do tamanho
     montar(el, id)   preenche o elemento e devolve os ganchos que quiser:
                        atualizar(d)      o layout mudou
                        quadro(dt, agora) a cada quadro da animação
                        minuto(agora), cores(), desmontar(), e qualquer evento emitido com emitir(nome)
     ferramentas(d, alterar)  botões extras quando ele está selecionado
     adicionar()      substitui o jeito padrão de criar um novo
     soltarPecas(d, chaves)   liga o arraste de peças internas (elementos com data-peca)
     cores            { nome: 'Texto' } para cada variável --nome que aparece em Ajustes
     propriedades(p)  propriedades do Wallpaper Engine */
'use strict';

const API = window.WALLPAPER_API || 'http://127.0.0.1:60001';
const TOKEN = window.WALLPAPER_TOKEN || '';
const NO_ENGINE = typeof window.wallpaperRegisterAudioListener === 'function';
const DEMO = !NO_ENGINE && !TOKEN;
const $ = (seletor, raiz = document) => raiz.querySelector(seletor);
const $$ = (seletor, raiz = document) => [...raiz.querySelectorAll(seletor)];

const TRACOS = {
    alca: 'M9 6v.01M15 6v.01M9 12v.01M15 12v.01M9 18v.01M15 18v.01',
    mais: 'M12 5v14M5 12h14', menos: 'M5 12h14', fechar: 'M6 6l12 12M18 6L6 18', ok: 'M5 12.5l4.5 4.5L19 7.5',
    editar: 'M4 20l1-4L16.5 4.5l3 3L8 19l-4 1zM14 7l3 3', girar: 'M19 12a7 7 0 1 1-2.2-5.1M19 3v5h-5',
    desfazer: 'M9 14L4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3', ocultar: 'M4 4l16 16M9.9 5.2A10 10 0 0 1 21 12a13 13 0 0 1-2.3 3M6.2 6.8A13 13 0 0 0 3 12a10 10 0 0 0 13 5.6',
    atualizar: 'M20 11a8 8 0 0 0-14.5-3.5L4 9M4 4v5h5M4 13a8 8 0 0 0 14.5 3.5L20 15M20 20v-5h-5',
    pasta: 'M3 6h6l2 2.5h10V19H3z', app: 'M4 5h16v14H4zM4 9h16', nota: 'M9 18V6l10-2v12M9 18a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0zM19 16a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0z',
    anterior: 'M18 6l-9 6 9 6zM6 6v12', proxima: 'M6 6l9 6-9 6zM18 6v12', tocar: 'M8 5l11 7-11 7z', pausar: 'M8 5.5v13M16 5.5v13',
    antes: 'M15 5l-7 7 7 7', depois: 'M9 5l7 7-7 7', estreitar: 'M9 5v14M15 5v14M2 12h4M22 12h-4', alargar: 'M4 5v14M20 5v14M8 12h8M10.5 9.5L8 12l2.5 2.5M13.5 9.5L16 12l-2.5 2.5',
    sol: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.4 1.4M17.6 17.6L19 19M19 5l-1.4 1.4M6.4 17.6L5 19',
    nuvem: 'M7 18a4.5 4.5 0 0 1-.4-9A6 6 0 0 1 18 10.5a3.8 3.8 0 0 1-.5 7.5z',
    solnuvem: 'M8.5 19a3.5 3.5 0 0 1-.3-7 5 5 0 0 1 9.6 1.3 3 3 0 0 1-.4 5.7zM5.5 10.5A4 4 0 0 1 12.6 7M9 2v1.5M3 4.5l1 1M1.5 9.5H3M15 4.5l-1 1',
    chuva: 'M7 15a4.2 4.2 0 0 1-.4-8.4A6 6 0 0 1 18 8a3.6 3.6 0 0 1-.5 7M8 18l-1 3M12.5 18l-1 3M17 18l-1 3',
    raio: 'M7 15a4.2 4.2 0 0 1-.4-8.4A6 6 0 0 1 18 8a3.6 3.6 0 0 1-.5 7M12.5 12l-3 5h4l-2 5',
    neblina: 'M7 13a4 4 0 0 1-.4-8A6 6 0 0 1 18 6.5a3.3 3.3 0 0 1 0 6.5M4 17h16M7 21h10',
    neve: 'M7 15a4.2 4.2 0 0 1-.4-8.4A6 6 0 0 1 18 8a3.6 3.6 0 0 1-.5 7M8 19v.1M12 18v.1M16 19v.1M10 22v.1M14 22v.1',
};
TRACOS.girar_volta = 'M5 12a7 7 0 1 0 2.2-5.1M5 3v5h5';
TRACOS.ajustes = 'M4 7h9M19 7h1M4 17h1M11 17h9M16 4.5v5M8 14.5v5';
TRACOS.imagem = 'M4 5h16v14H4zM4 16l4.5-4.5 4 4 2.5-2.5 5 5M15.5 9.5v.01';
TRACOS.trocar = 'M4 8h13l-3.5-3.5M20 16H7l3.5 3.5';
TRACOS.camadas = 'M12 4l9 5-9 5-9-5zM3.5 14l8.5 5 8.5-5';
TRACOS.relogio = 'M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16zM12 8v4l3 2';
TRACOS.lua = 'M19 14.5A7.5 7.5 0 0 1 9.5 5a7.5 7.5 0 1 0 9.5 9.5z';
TRACOS.medidor = 'M5 17a8 8 0 1 1 14 0M12 13l3.5-4';
TRACOS.barras = 'M5 10v4M9 6v12M13 9v6M17 4v16M21 10v4';
const svg = nome => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${TRACOS[nome]}"/></svg>`;

function criar(tag, classe, conteudo) {
    const el = document.createElement(tag);
    if (classe) el.className = classe;
    if (conteudo !== undefined) el.textContent = conteudo;
    return el;
}

function botao(icone, texto, aoClicar, classe = '') {
    const el = criar('button', classe);
    el.innerHTML = svg(icone);
    if (texto) el.append(criar('span', '', texto));
    el.addEventListener('click', e => { e.stopPropagation(); aoClicar(e); });
    return el;
}

const local = {
    ler(chave) {
        try { return JSON.parse(localStorage.getItem(chave)); } catch { return null; }
    },
    gravar(chave, valor) {
        try { localStorage.setItem(chave, JSON.stringify(valor)); } catch (e) { console.warn('Cache não gravado', e); }
    },
};

/* ---------- Palco: tudo é medido na resolução nativa da tela e escalado se ela for outra ---------- */

const palco = $('#palco');
const corDoCss = {};   // o padrão geral das cores que este formato troca
for (const nome of Object.keys(TELA.variaveis)) corDoCss[nome.slice(2)] = getComputedStyle(document.documentElement).getPropertyValue(nome).trim();
for (const [nome, valor] of Object.entries(TELA.variaveis)) document.documentElement.style.setProperty(nome, valor);
let escala = 1, margemX = 0, margemY = 0;

function ajustarPalco() {
    escala = Math.min(innerWidth / TELA.largura, innerHeight / TELA.altura);
    margemX = (innerWidth - TELA.largura * escala) / 2;
    margemY = (innerHeight - TELA.altura * escala) / 2;
    palco.style.width = `${TELA.largura}px`;
    palco.style.height = `${TELA.altura}px`;
    palco.style.transform = `translate(${margemX}px, ${margemY}px) scale(${escala})`;
}
addEventListener('resize', ajustarPalco);
ajustarPalco();
const noPalco = e => ({ x: (e.clientX - margemX) / escala, y: (e.clientY - margemY) / escala });

/* ---------- API ---------- */

class ErroApi extends Error {}

async function pedir(metodo, rota, corpo) {
    const resposta = await fetch(API + rota, {
        method: metodo,
        headers: { 'X-Wallpaper-Token': TOKEN, ...(corpo && { 'Content-Type': 'application/json' }) },
        body: corpo && JSON.stringify(corpo),
    });
    const dados = await resposta.json();
    if (!resposta.ok) throw new ErroApi(dados.erro || 'A API recusou o pedido');
    return dados;
}

const explicar = e => e instanceof ErroApi ? e.message : 'A API não respondeu. Ela está aberta?';
const esperar = ms => new Promise(ok => setTimeout(ok, ms));

/* ---------- Registro de componentes ---------- */

const TIPOS = {};
const vivos = new Map();   // id -> { tipo, el, ganchos }
const estilos = document.head.appendChild(criar('style'));

function componente(tipo, definicao) {
    TIPOS[tipo] = { padrao: {}, escala: [.4, 3], ...definicao };
    if (definicao.css) estilos.append(definicao.css);
}

/* Um componente com defeito não pode derrubar os outros. */
function protegido(tipo, acao) {
    try { return acao(); } catch (e) { console.error(`Componente ${tipo}:`, e); }
}

function emitir(evento, ...dados) {
    for (const { tipo, ganchos } of vivos.values()) if (ganchos[evento]) protegido(tipo, () => ganchos[evento](...dados));
}

const elementoDe = id => vivos.get(id)?.el;
const dadosDe = id => layout.componentes.find(d => d.id === id);
const doTipo = tipo => layout.componentes.filter(d => d.tipo === tipo);

function montar(d) {
    const tipo = TIPOS[d.tipo], el = criar('div', `item ${d.tipo} ${tipo.classe || ''}`);
    el.dataset.id = d.id;
    const ganchos = protegido(d.tipo, () => tipo.montar(el, d.id)) || {};
    if (d.tipo !== 'barra') el.append(criar('b', 'rotulo', tipo.nome));
    palco.append(el);
    const vivo = { tipo: d.tipo, el, ganchos };
    vivos.set(d.id, vivo);
    if (ganchos.cores) protegido(d.tipo, ganchos.cores);
    return vivo;
}

function desmontar(id) {
    const { tipo, el, ganchos } = vivos.get(id);
    if (ganchos.desmontar) protegido(tipo, ganchos.desmontar);
    el.remove();
    vivos.delete(id);
}

/* ---------- Layout ---------- */

const chaveLayout = () => `wallpaper.${TELA.id}.layout`;
const CHAVE_ATALHOS = 'wallpaper.atalhos';
const clonar = v => JSON.parse(JSON.stringify(v));

let cache = local.ler(CHAVE_ATALHOS) || { versao: '', atalhos: [] };
let layoutSalvo = local.ler(chaveLayout()), layout;
let layoutPendente = false;
let historico = [];
let editando = false, selecionado = null, arraste = null;

const layoutPadrao = () => completar({ colorido: false, tamanho: { largura: TELA.largura, altura: TELA.altura }, componentes: clonar(TELA.padrao) });

/* Preenche o que falta: componentes e opções que surgiram depois que o layout foi salvo. */
function completar(guardado) {
    const l = Array.isArray(guardado.componentes) ? guardado : migrar(guardado);
    const de = l.tamanho || TELA.base;
    if (de.largura !== TELA.largura || de.altura !== TELA.altura) l.componentes = adaptarPosicoes(l.componentes, de, TELA);
    l.tamanho = { largura: TELA.largura, altura: TELA.altura };
    const unico = tipo => !TIPOS[tipo]?.varios;
    for (const d of TELA.padrao) if (unico(d.tipo) && !l.componentes.some(c => c.tipo === d.tipo)) l.componentes.push(clonar(d));
    l.componentes = l.componentes.map(d => ({
        r: 0, ...clonar(TIPOS[d.tipo]?.padrao || {}), ...(unico(d.tipo) && clonar(TELA.padrao.find(p => p.tipo === d.tipo) || {})), ...d,
    }));
    return l;
}

/* Antes havia uma lista para cada espécie: itens fixos, docas, imagens e painéis de medidores. */
function migrar(l) {
    const { recursos, ...itens } = l.itens || {};
    const lista = (nome, tipo) => (l[nome] || []).map(d => ({ ...d, tipo }));
    const paineis = Array.isArray(l.paineis) ? lista('paineis', 'medidores')
        : recursos ? (recursos.oculto ? [] : [{ ...recursos, id: 'painel-1', tipo: 'medidores' }])
        : clonar(TELA.padrao.filter(d => d.tipo === 'medidores'));
    return {
        colorido: !!l.colorido,
        componentes: [
            ...Object.entries(itens).map(([id, d]) => ({ ...d, id, tipo: id })),
            ...(l.docas ? lista('docas', 'doca') : clonar(TELA.padrao.filter(d => d.tipo === 'doca'))),
            ...lista('imagens', 'imagem'), ...paineis,
        ],
    };
}

function lembrar() {
    historico.push(JSON.stringify(layout));
    if (historico.length > 60) historico.shift();
    pintarBarra();
}

let agendado;
function salvarLayout() {
    layoutSalvo = layout;
    local.gravar(chaveLayout(), layout);
    layoutPendente = true;
    clearTimeout(agendado);
    agendado = setTimeout(enviarLayout, 600);
}

async function enviarLayout() {
    if (DEMO || !layoutPendente) return;
    layoutPendente = false;
    try { await pedir('PUT', `/layout/${TELA.id}`, layout); } catch { layoutPendente = true; }
}

function mudar(acao) {
    lembrar();
    acao();
    salvarLayout();
    desenharTudo();
}

function posicionar(d) {
    const { style, classList } = elementoDe(d.id);
    if (TIPOS[d.tipo].cheio) return Object.assign(style, { left: 0, top: 0, width: `${TELA.largura}px`, height: `${TELA.altura}px` });
    // Fora do modo organizar, a barra nunca passa da margem direita, mesmo ganhando botões.
    const x = d.tipo === 'barra' && !editando ? Math.min(d.x, TELA.largura - TELA.margem - barra.offsetWidth) : d.x;
    style.left = `${x}px`;
    style.top = `${d.y}px`;
    style.fontSize = `${16 * d.s}px`;
    style.transform = d.r ? `rotate(${d.r}deg)` : '';
}

function desenharTudo() {
    aplicarAjustes();
    document.body.classList.toggle('colorido', !!layout.colorido);
    const visiveis = layout.componentes.filter(d => !d.oculto && TIPOS[d.tipo]);
    for (const id of [...vivos.keys()]) if (!visiveis.some(d => d.id === id)) desmontar(id);
    for (const d of visiveis) {
        const vivo = vivos.get(d.id) || montar(d);
        posicionar(d);
        if (vivo.ganchos.atualizar) protegido(d.tipo, () => vivo.ganchos.atualizar(d));
    }
    if (!vivos.has(selecionado)) selecionado = null;
    pintarSelecao();
    pintarBarra();
}

/* Cria um componente no meio da tela, ou traz de volta o que estava oculto. */
function adicionar(tipo, opcoes = {}) {
    const def = TIPOS[tipo], guardado = !def.varios && layout.componentes.find(d => d.tipo === tipo);
    mudar(() => {
        if (guardado) { dadosDe(guardado.id).oculto = false; selecionado = guardado.id; return; }
        const d = { id: def.varios ? `${tipo}-${Date.now()}` : tipo, tipo, s: 1, r: 0, ...clonar(def.padrao), ...opcoes };
        const passo = doTipo(tipo).length % 5 * 32, livre = d.x === undefined;
        if (livre) Object.assign(d, { x: 0, y: 0 });
        layout.componentes.push(d);
        selecionado = d.id;
        if (!livre) return;
        desenharTudo();
        const el = elementoDe(d.id);
        d.x = Math.round((TELA.largura - el.offsetWidth) / 2 + passo);
        d.y = Math.round((TELA.altura - el.offsetHeight) / 2 + passo);
    });
}

function tirar(id) {
    mudar(() => {
        const d = dadosDe(id), def = TIPOS[d.tipo];
        if (def.varios) layout.componentes = layout.componentes.filter(c => c.id !== id);
        else d.oculto = true;   // guarda o lugar para quando voltar
        def.aoTirar?.(d);
        selecionado = null;
    });
}

/* ---------- Sincronia com a API ---------- */

function receberAtalhos(novo) {
    cache = { versao: novo.versao, atalhos: novo.atalhos };
    if (!DEMO) local.gravar(CHAVE_ATALHOS, cache);
    if (!arraste) desenharTudo();
}

/* O wallpaper já está desenhado com o cache; aqui a API só confirma ou manda o que mudou. */
async function sincronizar() {
    const r = await pedir('GET', `/atalhos?versao=${encodeURIComponent(cache.versao)}`);
    if (!r.igual) receberAtalhos(r);
    if (!layoutSalvo) {
        const { id } = TELA, { layout: guardado } = await pedir('GET', `/layout/${id}`);
        if (guardado && !layoutSalvo && id === TELA.id) {
            layoutSalvo = layout = completar(guardado);
            local.gravar(chaveLayout(), layout);
            desenharTudo();
        }
    }
    await enviarLayout();
}

async function manterSincronizado() {
    let espera = 500;
    for (;;) {
        try {
            await sincronizar();
            document.body.classList.remove('sem-api');
            espera = 60000;
        } catch (e) {
            document.body.classList.add('sem-api');
            espera = espera >= 60000 ? 1000 : Math.min(espera * 2, 15000);
        }
        await esperar(espera);
    }
}

/* Troca o layout deste monitor sem recarregar a página. */
function trocarLayout(numero) {
    clearTimeout(agendado);
    enviarLayout();
    localStorage.setItem('wallpaper.tela', numero);
    usarLayout(numero);
    for (const id of [...vivos.keys()]) desmontar(id);
    historico = [];
    selecionado = null;
    layoutSalvo = local.ler(chaveLayout());
    layout = layoutSalvo ? completar(layoutSalvo) : layoutPadrao();
    desenharTudo();
    emitir('minuto', new Date());
    if (!DEMO) sincronizar().catch(() => {});
}

/* ---------- Avisos ---------- */

const aviso = criar('div', 'aviso');
aviso.setAttribute('role', 'status');
let avisoSome;
function avisar(texto, acao, aoClicar) {
    aviso.replaceChildren(criar('span', '', texto));
    if (acao) {
        const b = criar('button', '', acao);
        b.addEventListener('click', () => { aviso.classList.remove('visivel'); aoClicar(); });
        aviso.append(b);
    }
    aviso.classList.add('visivel');
    clearTimeout(avisoSome);
    avisoSome = setTimeout(() => aviso.classList.remove('visivel'), acao ? 8000 : 4000);
}

/* ---------- Barra de botões, o único componente que o núcleo conhece ---------- */

let barra;
componente('barra', {
    nome: 'Barra', fixo: true,
    montar(el) { barra = el; return { desmontar() { barra = null; } }; },
});
const ferramentas = criar('div', 'ferramentas');
const guiaX = criar('div', 'guia vertical'), guiaY = criar('div', 'guia horizontal');

function pintarBarra() {
    if (!barra) return;
    if (!editando) {
        const alca = criar('span', 'alca');
        alca.innerHTML = svg('alca');
        barra.replaceChildren(alca, botao('mais', 'Atalho', () => abrirPainel()),
            botao('ajustes', 'Ajustes', abrirAjustes), botao('editar', 'Organizar', alternarEdicao));
        posicionar(dadosDe(barra.dataset.id));
        return;
    }
    const desfazer = botao('desfazer', 'Desfazer', () => {
        layout = completar(JSON.parse(historico.pop()));
        salvarLayout();
        desenharTudo();
    });
    desfazer.disabled = !historico.length;
    barra.replaceChildren(
        botao('mais', 'Atalho', () => abrirPainel()),
        botao('camadas', 'Componente', abrirComponentes),
        botao('ajustes', 'Ajustes', abrirAjustes),
        desfazer,
        botao(layout.colorido ? 'ok' : 'app', layout.colorido ? 'Ícones em cor' : 'Ícones sem cor',
            () => mudar(() => { layout.colorido = !layout.colorido; })),
        botao('atualizar', 'Layout padrão', () => mudar(() => {
            const antigo = layout;
            layout = { ...layoutPadrao(), ajustes: antigo.ajustes };
            for (const def of Object.values(TIPOS)) def.aoVoltarAoPadrao?.(antigo);
        })),
        botao('ok', 'Pronto', alternarEdicao, 'principal'),
    );
}

function alternarEdicao() {
    editando = !editando;
    selecionado = null;
    historico = [];
    document.body.classList.toggle('editando', editando);
    pintarSelecao();
    pintarBarra();
}

/* ---------- Ferramentas do componente selecionado ---------- */

const limitar = (v, min, max) => Math.round(Math.min(max, Math.max(min, v)) * 100) / 100;

/* Botões de menos e mais colunas, para componentes em grade. */
function ferramentasDeColunas(d, max, alterar) {
    const passo = n => () => alterar(x => { x.cols = limitar(x.cols + n, 1, max); });
    return [botao('estreitar', '', passo(-1)), criar('output', '', `${d.cols} col.`), botao('alargar', '', passo(1))];
}

/* ---------- Giro ---------- */

const angulo = graus => (Math.round(graus) % 360 + 360) % 360;
const alcaGiro = botao('girar', '', () => {}, 'alca-giro');
alcaGiro.append(criar('output'));
let cantoGiro = [1, 1];

/* O ângulo atual também é um botão: endireita o componente. */
function botaoAngulo(d, alterar) {
    const b = criar('button', 'angulo', `${angulo(d.r)}°`);
    b.title = 'Endireitar';
    b.disabled = !angulo(d.r);
    b.addEventListener('click', () => alterar(x => { x.r = 0; }));
    return b;
}

const centroDe = (el, d) => ({ x: d.x + el.offsetWidth / 2, y: d.y + el.offsetHeight / 2 });

/* A alça acompanha um canto do componente, girando junto. */
function posicionarGiro() {
    const el = elementoDe(selecionado), d = dadosDe(selecionado), mostra = !!(editando && el && !TIPOS[d.tipo].cheio);
    alcaGiro.classList.toggle('visivel', mostra);
    if (!mostra) return;
    const c = centroDe(el, d), a = d.r * Math.PI / 180;
    const ponto = ([lx, ly]) => {
        const x = lx * (el.offsetWidth / 2 + 14), y = ly * (el.offsetHeight / 2 + 14);
        return { x: c.x + x * Math.cos(a) - y * Math.sin(a), y: c.y + x * Math.sin(a) + y * Math.cos(a) };
    };
    const cabe = p => p.x > 24 && p.y > 24 && p.x < TELA.largura - 24 && p.y < TELA.altura - 24;
    if (!arraste?.giro) cantoGiro = [[1, 1], [1, -1], [-1, 1], [-1, -1]].find(canto => cabe(ponto(canto))) || [1, 1];
    const p = ponto(cantoGiro);
    alcaGiro.style.left = `${Math.max(24, Math.min(TELA.largura - 24, p.x))}px`;
    alcaGiro.style.top = `${Math.max(24, Math.min(TELA.altura - 24, p.y))}px`;
}

alcaGiro.addEventListener('mousedown', e => {
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    const p = noPalco(e), d = dadosDe(selecionado), c = centroDe(elementoDe(d.id), d);
    arraste = { id: d.id, giro: { c, anterior: Math.atan2(p.y - c.y, p.x - c.x), r: d.r }, inicio: p, moveu: false };
});

/* Qualquer ângulo, grau a grau, com um encaixe leve a cada 15°. */
function girarItem(p) {
    const { giro, id } = arraste, d = dadosDe(id), agora = Math.atan2(p.y - giro.c.y, p.x - giro.c.x);
    const passo = agora - giro.anterior;
    giro.r += Math.atan2(Math.sin(passo), Math.cos(passo)) * 180 / Math.PI;
    giro.anterior = agora;
    const encaixe = Math.round(giro.r / 15) * 15;
    d.r = angulo(Math.abs(giro.r - encaixe) < 3 ? encaixe : giro.r);
    posicionar(d);
    posicionarGiro();
    $('output', alcaGiro).textContent = `${d.r}°`;
    alcaGiro.classList.add('girando');
    ferramentas.classList.remove('visivel');
}

function pintarSelecao() {
    $$('.item.selecionado').forEach(el => el.classList.remove('selecionado'));
    const id = selecionado, el = elementoDe(id), mostra = !!(editando && el);
    ferramentas.classList.toggle('visivel', mostra);
    posicionarGiro();
    if (!mostra) return;
    const d = dadosDe(id), def = TIPOS[d.tipo];
    const alterar = acao => mudar(() => acao(dadosDe(id)));
    const tamanho = n => () => alterar(x => { x.s = limitar(x.s + n, ...def.escala); });
    // Vai para o próximo múltiplo de 15°, mesmo saindo de um ângulo solto.
    const girarPasso = lado => () => alterar(x => { x.r = angulo((lado > 0 ? Math.floor(x.r / 15 + 1) : Math.ceil(x.r / 15 - 1)) * 15); });
    el.classList.add('selecionado');
    ferramentas.replaceChildren(
        ...(def.cheio ? [] : [
            botao('menos', '', tamanho(-.1)), criar('output', '', `${Math.round(d.s * 100)}%`), botao('mais', '', tamanho(.1)),
            botao('girar_volta', '', girarPasso(-1)),
            botaoAngulo(d, alterar),
            botao('girar', '', girarPasso(1)),
        ]),
        ...(def.ferramentas?.(d, alterar) || []),
        ...(def.podeTirar?.(d) === false ? [] : [botao(def.varios ? 'fechar' : 'ocultar', '', () => tirar(id))]),
    );
    posicionarFerramentas();
}

function posicionarFerramentas() {
    const el = elementoDe(selecionado);
    if (!el) return;
    const r = (TIPOS[dadosDe(selecionado).tipo].cheio ? $('.rotulo', el) : el).getBoundingClientRect();
    const larg = ferramentas.offsetWidth, alt = ferramentas.offsetHeight;
    const x = ((r.left + r.right) / 2 - margemX) / escala - larg / 2;
    let y = (r.top - margemY) / escala - alt - 40;
    if (y < 12) y = (r.bottom - margemY) / escala + 16;
    ferramentas.style.left = `${Math.max(12, Math.min(TELA.largura - larg - 12, x))}px`;
    ferramentas.style.top = `${Math.max(12, Math.min(TELA.altura - alt - 12, y))}px`;
}

/* ---------- Arrastar componentes e as peças de dentro deles ---------- */

palco.addEventListener('mousedown', e => {
    if (e.button !== 0 || e.target.closest('button, .painel')) return;
    const peca = e.target.closest('[data-peca]'), item = e.target.closest('.item');
    if (item && (item === barra) === editando) return; // a barra só se move fora do modo organizar
    if (!item) { selecionado = null; pintarSelecao(); return; }
    e.preventDefault();
    const p = noPalco(e), id = item.dataset.id, d = dadosDe(id);
    if (!d) return;
    if (peca) return pegarPeca(peca, item, p);
    if (item !== barra && selecionado !== id) { selecionado = id; pintarSelecao(); }
    if (!TIPOS[d.tipo].cheio) arraste = { id, dx: p.x - (item === barra ? item.offsetLeft : d.x), dy: p.y - d.y, inicio: p, moveu: false };
});

function pegarPeca(peca, dono, p) {
    const fantasma = peca.cloneNode(true);
    fantasma.classList.add('fantasma');
    fantasma.style.fontSize = dono.style.fontSize;
    arraste = { peca, fantasma, dono: dono.dataset.id, inicio: p, moveu: false };
}

addEventListener('mousemove', e => {
    if (!arraste) return;
    const p = noPalco(e);
    if (!arraste.moveu) {
        if (Math.hypot(p.x - arraste.inicio.x, p.y - arraste.inicio.y) < 5) return;
        arraste.moveu = true;
        lembrar();
        if (arraste.peca) { palco.append(arraste.fantasma); arraste.peca.classList.add('lugar'); }
    }
    if (arraste.giro) girarItem(p); else if (arraste.peca) moverPeca(e, p); else moverItem(p);
});

/* Uma peça troca de lugar na própria grade ou passa para outro componente do mesmo tipo. */
function moverPeca(e, p) {
    const { peca, fantasma, dono } = arraste;
    fantasma.style.left = `${p.x - fantasma.offsetWidth / 2}px`;
    fantasma.style.top = `${p.y - fantasma.offsetHeight / 2}px`;
    const alvo = document.elementFromPoint(e.clientX, e.clientY), item = alvo?.closest('.item');
    if (!item || dadosDe(item.dataset.id)?.tipo !== dadosDe(dono).tipo) return;
    const outra = alvo.closest('[data-peca]');
    if (outra === peca) return;
    if (item !== peca.parentNode && $$('[data-peca]', item).some(x => x.dataset.peca === peca.dataset.peca)) return; // já existe lá
    if (outra) {
        const irmas = [...item.children];
        const depois = item === peca.parentNode && irmas.indexOf(peca) < irmas.indexOf(outra);
        item.insertBefore(peca, depois ? outra.nextSibling : outra);
    } else if (item !== peca.parentNode) item.insertBefore(peca, $('.rotulo', item));
}

function moverItem(p) {
    const { id } = arraste, el = elementoDe(id), d = dadosDe(id);
    const w = el.offsetWidth, h = el.offsetHeight;
    let x = Math.max(-w / 2, Math.min(TELA.largura - w / 2, p.x - arraste.dx));
    let y = Math.max(-h / 2, Math.min(TELA.altura - h / 2, p.y - arraste.dy));
    const linhasX = [TELA.margem, TELA.largura / 2, TELA.largura - TELA.margem];
    const linhasY = [TELA.margem, TELA.altura / 2, TELA.altura - TELA.margem];
    for (const o of layout.componentes) {
        const no = elementoDe(o.id);
        if (o.id === id || !no?.offsetWidth || o.r || TIPOS[o.tipo].cheio) continue;
        linhasX.push(o.x, o.x + no.offsetWidth / 2, o.x + no.offsetWidth);
        linhasY.push(o.y, o.y + no.offsetHeight / 2, o.y + no.offsetHeight);
    }
    const encaixar = (pos, tam, linhas) => {
        let melhor = { dist: 9, pos, linha: null };
        for (const linha of linhas) for (const ponto of d.r ? [tam / 2] : [0, tam / 2, tam]) {
            const dist = Math.abs(pos + ponto - linha);
            if (dist < melhor.dist) melhor = { dist, pos: linha - ponto, linha };
        }
        return melhor;
    };
    const ex = encaixar(x, w, linhasX), ey = encaixar(y, h, linhasY);
    guiaX.style.display = ex.linha === null ? 'none' : 'block';
    guiaY.style.display = ey.linha === null ? 'none' : 'block';
    guiaX.style.left = `${ex.linha}px`;
    guiaY.style.top = `${ey.linha}px`;
    d.x = Math.round(ex.pos);
    d.y = Math.round(ey.pos);
    posicionar(d);
    if (id === selecionado) { posicionarFerramentas(); posicionarGiro(); }
}

addEventListener('mouseup', () => {
    if (!arraste) return;
    const a = arraste;
    arraste = null;
    guiaX.style.display = guiaY.style.display = 'none';
    alcaGiro.classList.remove('girando');
    if (!a.moveu) {
        if (a.peca) { selecionado = a.dono; pintarSelecao(); }
        return;
    }
    if (a.peca) {
        a.fantasma.remove();
        for (const d of doTipo(dadosDe(a.dono).tipo)) {
            if (vivos.has(d.id)) TIPOS[d.tipo].soltarPecas(d, $$('[data-peca]', elementoDe(d.id)).map(x => x.dataset.peca));
        }
    }
    salvarLayout();
    desenharTudo();
});

/* ---------- Painel ----------
   O Wallpaper Engine não entrega teclado ao wallpaper, por isso tudo funciona só com cliques. */

const painel = criar('div', 'painel');
let pedidoAtual = 0;   // descarta respostas que chegam depois que o painel mudou
const fecharPainel = () => { pedidoAtual++; painel.classList.remove('visivel'); };

function abrirFolha(titulo, conteudo, fechar = botao('fechar', '', fecharPainel, 'redondo')) {
    pedidoAtual++;
    const topo = criar('header');
    topo.append(criar('h2', '', titulo), fechar);
    painel.replaceChildren(topo, ...conteudo);
    painel.classList.add('visivel');
    return pedidoAtual;
}

function abrirComponentes() {
    const lista = criar('div', 'lista componentes');
    for (const [tipo, def] of Object.entries(TIPOS)) {
        if (def.fixo || (!def.varios && layout.componentes.some(d => d.tipo === tipo && !d.oculto))) continue;
        lista.append(botao(def.icone, def.nome, () => { fecharPainel(); (def.adicionar || (() => adicionar(tipo)))(); }, 'opcao'));
    }
    abrirFolha('Adicionar componente', [lista]);
}

/* Lista de dados para ligar e desligar, com o valor de agora. opcoes: [{ id, nome, valor }] */
function abrirEscolha(titulo, opcoes, escolhidos, alternar) {
    const lista = criar('div', 'lista escolhas');
    for (const { id, nome, valor } of opcoes) {
        const b = criar('button', 'escolha');
        b.append(criar('strong', '', valor || '--'), criar('span', '', nome));
        const pintar = () => b.classList.toggle('ligada', escolhidos().includes(id));
        b.addEventListener('click', () => { alternar(id); pintar(); });
        pintar();
        lista.append(b);
    }
    abrirFolha(titulo, [lista], botao('ok', 'Pronto', fecharPainel, 'principal'));
}
const comOuSem = (lista, id) => lista.includes(id) ? lista.filter(x => x !== id) : [...lista, id];

/* ---------- Áudio ---------- */

const audio = { esq: new Float32Array(64), dir: new Float32Array(64), alvo: new Float32Array(128), grave: 0, volume: 0, ganho: 1.8, ultimo: 0 };
window.wallpaperRegisterAudioListener?.(dados => { audio.alvo.set(dados.slice(0, 128)); audio.ultimo = performance.now(); });

function suavizarAudio(dt, agora) {
    if (DEMO) {
        for (let i = 0; i < 128; i++) {
            const n = i % 64, t = agora / 1000;
            audio.alvo[i] = Math.max(0, .5 * Math.exp(-n / 26) * (.55 + .45 * Math.sin(t * 5 + n * .7 + (i > 63 ? .8 : 0))) * (.6 + .4 * Math.sin(t * 2.1 + n * 1.9)));
        }
    } else if (agora - audio.ultimo > 500) audio.alvo.fill(0);
    const sobe = 1 - Math.exp(-dt / 35), desce = 1 - Math.exp(-dt / 170);
    let volume = 0, grave = 0;
    for (let i = 0; i < 128; i++) {
        const canal = i < 64 ? audio.esq : audio.dir, n = i % 64;
        const alvo = Math.min(1, audio.alvo[i] * audio.ganho);
        canal[n] += (alvo - canal[n]) * (alvo > canal[n] ? sobe : desce);
        volume += canal[n];
        if (n < 6) grave += canal[n];
    }
    audio.volume = volume / 128;
    audio.grave = grave / 12;
}

let fps = 60, quadroAnterior = 0;
function animar(agora) {
    requestAnimationFrame(animar);
    const dt = agora - quadroAnterior;
    if (dt < 1000 / fps - 2) return;
    quadroAnterior = agora;
    suavizarAudio(Math.min(dt, 100), agora);
    emitir('quadro', Math.min(dt, 100), agora);
}

/* Para animações lentas: sem som, 30 quadros por segundo bastam. Devolve 0 quando é para pular. */
function ritmoCalmo() {
    let sobra = 0;
    return dt => {
        sobra += dt;
        if (audio.volume < .0005 && sobra < 31) return 0;
        const total = sobra;
        sobra = 0;
        return total;
    };
}

/* ---------- Ajustes: cores e sensibilidade ----------
   Ficam no layout de cada tela e valem mais que as propriedades do Wallpaper Engine. */

const CORES = {
    fundo: 'Fundo', texto: 'Texto e horas', secundario: 'Texto secundário', detalhes: 'Ícones e medidores',
    trilho: 'Trilhos das barras', painel: 'Painéis e menus', destaque: 'Destaque e avisos',
};
const doEngine = { cores: {}, som: 100 };   // o que veio das propriedades
const aplicadas = {};

const sensibilidade = () => layout?.ajustes?.som ?? doEngine.som;
const corOriginal = nome => doEngine.cores[nome] || TELA.variaveis[`--${nome}`];

function aplicarAjustes() {
    audio.ganho = 1.8 * sensibilidade() / 100;
    const minhas = layout?.ajustes?.cores || {};
    let mudou = false;
    for (const nome of new Set([...Object.keys(doEngine.cores), ...Object.keys(minhas), ...Object.keys(aplicadas)])) {
        const cor = minhas[nome] || corOriginal(nome) || '';
        if (aplicadas[nome] === cor) continue;
        aplicadas[nome] = cor;
        document.documentElement.style.setProperty(`--${nome}`, cor);   // vazio volta ao CSS
        mudou = true;
    }
    if (mudou) emitir('cores');
}

function ajustar(acao) {
    layout.ajustes = { ...layout.ajustes, cores: { ...layout.ajustes?.cores } };
    acao(layout.ajustes);
    aplicarAjustes();
}

const hex = ([r, g, b]) => '#' + [r, g, b].map(v => Math.round(v).toString(16).padStart(2, '0')).join('');
const rgbDe = cor => cor[0] === '#' ? cor.match(/\w\w/g).map(v => parseInt(v, 16)) : cor.match(/[\d.]+/g).slice(0, 3).map(Number);

function paraHsv(cor) {
    const [r, g, b] = rgbDe(cor).map(v => v / 255), max = Math.max(r, g, b), d = max - Math.min(r, g, b);
    const h = !d ? 0 : max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
    return { h: h * 60, s: max ? d / max * 100 : 0, v: max * 100 };
}

function deHsv({ h, s, v }) {
    const canal = n => { const k = (n + h / 60) % 6; return 255 * v / 100 * (1 - s / 100 * Math.max(0, Math.min(k, 4 - k, 1))); };
    return hex([canal(5), canal(3), canal(1)]);
}

/* Controle deslizante próprio: o do navegador não garante a cor do trilho. */
let deslizando = null;
function deslizante(min, max, aoMudar) {
    const el = criar('div', 'deslizante'), trilho = criar('i'), bola = criar('b');
    el.append(trilho, bola);
    el.pintar = (valor, fundo) => {
        bola.style.left = `${(valor - min) / (max - min) * 100}%`;
        if (fundo) trilho.style.background = fundo;
    };
    const mover = e => {
        const r = trilho.getBoundingClientRect();
        aoMudar(min + Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)) * (max - min));
    };
    el.addEventListener('mousedown', e => {
        if (e.button !== 0) return;
        e.preventDefault();
        lembrar();
        deslizando = mover;
        mover(e);
    });
    return el;
}
addEventListener('mousemove', e => deslizando?.(e));
addEventListener('mouseup', () => { if (deslizando) { deslizando = null; salvarLayout(); } });

function abrirAjustes() {
    const linha = (nome, ...resto) => { const l = criar('div', 'ajuste'); l.append(criar('span', '', nome), ...resto); return l; };

    const valorSom = criar('output');
    const pintarSom = () => { barraSom.pintar(sensibilidade()); valorSom.textContent = `${sensibilidade()}%`; };
    const mudarSom = v => { ajustar(a => { a.som = Math.max(20, Math.min(400, Math.round(v / 5) * 5)); }); pintarSom(); };
    const barraSom = deslizante(20, 400, mudarSom);
    const passo = n => () => { lembrar(); mudarSom(sensibilidade() + n); salvarLayout(); };
    const som = linha('Sensibilidade do som', botao('menos', '', passo(-10), 'redondo'), barraSom, botao('mais', '', passo(10), 'redondo'), valorSom);

    const numeros = Array.from({ length: LAYOUTS }, (_, i) => {
        const b = criar('button', TELA.numero === i + 1 ? 'redondo escolhido' : 'redondo', i + 1);
        b.addEventListener('click', () => { if (TELA.numero !== i + 1) { trocarLayout(i + 1); abrirAjustes(); } });
        return b;
    });
    const monitor = linha('Layout deste monitor', ...numeros, criar('small', '', 'Dois monitores do mesmo formato? Use um número em cada.'));

    // Só aparecem as cores do que está na tela.
    const nomes = { ...CORES };
    for (const { tipo } of vivos.values()) Object.assign(nomes, TIPOS[tipo].cores);
    let escolhida = 'fundo', hsv;
    const lista = criar('div', 'lista cores');
    for (const [nome, texto] of Object.entries(nomes)) {
        const b = criar('button', 'cor'), amostra = criar('i');
        b.dataset.cor = nome;
        amostra.style.background = `var(--${nome})`;
        b.append(amostra, criar('span', '', texto));
        b.addEventListener('click', () => { escolhida = nome; pintarCores(); });
        lista.append(b);
    }
    const mexer = (chave, max) => deslizante(0, max, v => {
        hsv[chave] = v;
        ajustar(a => { a.cores[escolhida] = deHsv(hsv); });
        pintarControles();
    });
    const h = mexer('h', 360), s = mexer('s', 100), v = mexer('v', 100);
    const original = botao('desfazer', 'Voltar esta cor', () => restaurar(a => { delete a.cores[escolhida]; }));
    const todas = botao('atualizar', 'Cores originais', () => {
        const antes = clonar(layout.ajustes.cores);
        restaurar(a => { a.cores = {}; });
        avisar('Cores originais de volta', 'Desfazer', () => { restaurar(a => { a.cores = antes; }); });
    });
    const restaurar = acao => { lembrar(); ajustar(acao); salvarLayout(); pintarCores(); };

    function pintarControles() {
        const em = parte => deHsv({ ...hsv, ...parte });
        h.pintar(hsv.h, 'linear-gradient(90deg, #f00, #ff0, #0f0, #0ff, #00f, #f0f, #f00)');
        s.pintar(hsv.s, `linear-gradient(90deg, ${em({ s: 0 })}, ${em({ s: 100 })})`);
        v.pintar(hsv.v, `linear-gradient(90deg, #000, ${em({ v: 100 })})`);
        original.disabled = !layout.ajustes?.cores?.[escolhida];
        todas.disabled = !Object.keys(layout.ajustes?.cores || {}).length;
    }
    function pintarCores() {
        hsv = paraHsv(lerCor(escolhida));
        for (const b of lista.children) b.classList.toggle('ligada', b.dataset.cor === escolhida);
        pintarControles();
    }

    const rodape = criar('footer');
    rodape.append(original, criar('i'), todas);
    abrirFolha('Ajustes', [monitor, som, lista, linha('Cor', h), linha('Intensidade', s), linha('Brilho', v), rodape], botao('ok', 'Pronto', fecharPainel, 'principal'));
    pintarSom();
    pintarCores();
}

/* ---------- Propriedades do Wallpaper Engine ---------- */

const lerCor = nome => getComputedStyle(document.documentElement).getPropertyValue(`--${nome}`).trim();

window.wallpaperPropertyListener = {
    applyGeneralProperties(p) { if (p.fps) fps = p.fps; },
    applyUserProperties(p) {
        // Na abertura chegam todas; uma sozinha é alguém mexendo no aplicativo, e aí ela vence o ajuste daqui.
        const sozinha = Object.keys(p).length === 1, ajustes = layout?.ajustes;
        let soltou = false;
        for (const [nome, { value }] of Object.entries(p)) {
            if (!nome.startsWith('cor_')) continue;
            const cor = nome.slice(4);
            doEngine.cores[cor] = hex(value.split(' ').map(v => v * 255));
            // Ninguém mexeu nela no aplicativo: vale o padrão deste formato de tela.
            if (doEngine.cores[cor] === corDoCss[cor]) delete doEngine.cores[cor];
            if (sozinha && ajustes?.cores?.[cor]) soltou = delete ajustes.cores[cor];
        }
        if (p.som_sensibilidade) {
            doEngine.som = p.som_sensibilidade.value;
            if (sozinha && ajustes?.som) soltou = delete ajustes.som;
        }
        if (soltou) salvarLayout();
        aplicarAjustes();
        for (const [tipo, def] of Object.entries(TIPOS)) if (def.propriedades) protegido(tipo, () => def.propriedades(p));
    },
};

/* ---------- Início ---------- */

function cadaMinuto() {
    emitir('minuto', new Date());
    setTimeout(cadaMinuto, 60000 - (Date.now() % 60000) + 20);
}

function iniciar() {
    layout = layoutSalvo ? completar(layoutSalvo) : layoutPadrao();
    palco.append(ferramentas, alcaGiro, guiaX, guiaY, painel, aviso);
    for (const [tipo, def] of Object.entries(TIPOS)) if (def.iniciar) protegido(tipo, def.iniciar);
    desenharTudo();
    cadaMinuto();
    requestAnimationFrame(animar);
    if (!DEMO) manterSincronizado();
}
