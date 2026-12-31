/* Núcleo dos dois wallpapers: cache, API, elementos móveis, docas de atalhos, cadastro e áudio.
   Cada HTML define window.TELA antes de carregar este arquivo. */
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
    antes: 'M15 5l-7 7 7 7', depois: 'M9 5l7 7-7 7', estreitar: 'M9 5v14M15 5v14M2 12h4M22 12h-4', alargar: 'M4 5v14M20 5v14M8 12h8M10.5 9.5L8 12l2.5 2.5M13.5 9.5L16 12l-2.5 2.5',
    sol: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.4 1.4M17.6 17.6L19 19M19 5l-1.4 1.4M6.4 17.6L5 19',
    nuvem: 'M7 18a4.5 4.5 0 0 1-.4-9A6 6 0 0 1 18 10.5a3.8 3.8 0 0 1-.5 7.5z',
    solnuvem: 'M8.5 19a3.5 3.5 0 0 1-.3-7 5 5 0 0 1 9.6 1.3 3 3 0 0 1-.4 5.7zM5.5 10.5A4 4 0 0 1 12.6 7M9 2v1.5M3 4.5l1 1M1.5 9.5H3M15 4.5l-1 1',
    chuva: 'M7 15a4.2 4.2 0 0 1-.4-8.4A6 6 0 0 1 18 8a3.6 3.6 0 0 1-.5 7M8 18l-1 3M12.5 18l-1 3M17 18l-1 3',
    raio: 'M7 15a4.2 4.2 0 0 1-.4-8.4A6 6 0 0 1 18 8a3.6 3.6 0 0 1-.5 7M12.5 12l-3 5h4l-2 5',
    neblina: 'M7 13a4 4 0 0 1-.4-8A6 6 0 0 1 18 6.5a3.3 3.3 0 0 1 0 6.5M4 17h16M7 21h10',
    neve: 'M7 15a4.2 4.2 0 0 1-.4-8.4A6 6 0 0 1 18 8a3.6 3.6 0 0 1-.5 7M8 19v.1M12 18v.1M16 19v.1M10 22v.1M14 22v.1',
};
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

/* ---------- Layout ---------- */

const CHAVE_LAYOUT = `wallpaper.${TELA.id}.layout`;
const CHAVE_ATALHOS = 'wallpaper.atalhos';
const clonar = v => JSON.parse(JSON.stringify(v));

let cache = local.ler(CHAVE_ATALHOS) || { versao: '', atalhos: [] };
let layoutSalvo = local.ler(CHAVE_LAYOUT);
let layout = completar(layoutSalvo || clonar(TELA.padrao));
let layoutPendente = false;
let historico = [];
let editando = false, selecionado = null, arraste = null;

function completar(l) {
    l.itens = l.itens || {};
    for (const [id, padrao] of Object.entries(TELA.padrao.itens)) l.itens[id] = { ...padrao, ...l.itens[id] };
    if (!Array.isArray(l.docas)) l.docas = clonar(TELA.padrao.docas);
    if (l.colorido === undefined) l.colorido = TELA.padrao.colorido;
    return l;
}

/* Converte as quatro zonas fixas da versão antiga (1080p) em docas nas mesmas posições. */
function migrarZonasAntigas() {
    const antigo = local.ler('layoutIcones');
    if (layoutSalvo || !TELA.zonasAntigas || !antigo) return;
    const docas = TELA.zonasAntigas
        .filter(z => z.id === 'zone-bot-left' || (antigo[z.id] || []).length)
        .map(z => ({ ...z, apps: antigo[z.id] || [] }));
    layout.docas = docas;
    salvarLayout();
}

function lembrar() {
    historico.push(JSON.stringify(layout));
    if (historico.length > 60) historico.shift();
    pintarBarra();
}

let agendado;
function salvarLayout() {
    layoutSalvo = layout;
    local.gravar(CHAVE_LAYOUT, layout);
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

/* ---------- Elementos ---------- */

const elementos = {};   // id -> nó
const dadosDe = id => layout.itens[id] || layout.docas.find(d => d.id === id);

function posicionar(id) {
    const el = elementos[id], d = dadosDe(id);
    if (!el || !d) return;
    el.style.left = `${d.x}px`;
    el.style.top = `${d.y}px`;
    el.style.fontSize = `${16 * d.s}px`;
    el.style.transform = d.r ? `rotate(${d.r}deg)` : '';
    el.classList.toggle('oculto', !!d.oculto);
}

function desenharDocas() {
    $$('.doca', palco).forEach(el => el.remove());
    for (const id of Object.keys(elementos)) if (!layout.itens[id]) delete elementos[id];
    if (TELA.mostraTodos) {
        const postos = new Set(layout.docas.flatMap(d => d.apps));
        const soltos = cache.atalhos.filter(a => !postos.has(a.id)).map(a => a.id);
        if (soltos.length) {
            if (!layout.docas.length) layout.docas.push(clonar(TELA.docaNova));
            layout.docas[0].apps.push(...soltos);
        }
    }
    const porId = new Map(cache.atalhos.map(a => [a.id, a]));
    for (const doca of layout.docas) {
        const el = criar('div', 'item doca');
        el.dataset.id = doca.id;
        el.style.gridTemplateColumns = `repeat(${doca.cols}, 4.75em)`;
        el.append(...doca.apps.filter(id => porId.has(id)).map(id => desenharApp(porId.get(id))));
        palco.append(el);
        elementos[doca.id] = el;
        posicionar(doca.id);
    }
}

function desenharApp(app) {
    const el = criar('div', 'app');
    el.dataset.app = app.id;
    if (app.icone) {
        const img = criar('img');
        img.src = app.icone;
        img.draggable = false;
        el.append(img);
    } else el.innerHTML = svg('app');
    el.append(criar('span', 'nome', app.nome));
    const tirar = botao('fechar', '', () => tirarApp(app), 'tirar');
    tirar.title = 'Tirar';
    el.append(tirar);
    el.addEventListener('click', () => { if (!editando) abrirApp(app, el); });
    return el;
}

function desenharTudo() {
    document.body.classList.toggle('colorido', !!layout.colorido);
    Object.keys(layout.itens).forEach(posicionar);
    desenharDocas();
    if (selecionado && !elementos[selecionado]) selecionado = null;
    pintarSelecao();
    pintarBarra();
    window.aoMudarLayout?.();
}

/* ---------- Atalhos ---------- */

async function abrirApp(app, el) {
    if (el.classList.contains('abrindo')) return;
    el.classList.add('abrindo');
    if (DEMO) { avisar(`${app.nome} abriria agora`); await esperar(700); el.classList.remove('abrindo'); return; }
    try {
        // Logo depois do boot a API pode ainda estar subindo: insiste em vez de perder o clique.
        for (let tentativa = 0; ; tentativa++) {
            try { await pedir('POST', `/executar/${encodeURIComponent(app.id)}`); break; } catch (e) {
                if (e instanceof ErroApi || tentativa >= 12) throw e;
                if (!tentativa) avisar(`${app.nome} abre assim que a API responder`);
                await esperar(1000);
            }
        }
        await esperar(500);
    } catch (e) { avisar(explicar(e)); }
    el.classList.remove('abrindo');
}

async function tirarApp(app) {
    if (!TELA.mostraTodos) {
        mudar(() => layout.docas.forEach(d => { d.apps = d.apps.filter(id => id !== app.id); }));
        return;
    }
    try {
        if (!DEMO) await pedir('DELETE', `/atalhos/${encodeURIComponent(app.id)}`);
        receberAtalhos({ versao: '', atalhos: cache.atalhos.filter(a => a.id !== app.id) });
        avisar(`${app.nome} saiu do wallpaper`, 'Desfazer', async () => {
            try {
                if (DEMO) receberAtalhos({ versao: '', atalhos: [...cache.atalhos, app] });
                else { await pedir('POST', `/removidos/${encodeURIComponent(app.id)}`); await sincronizar(); }
            } catch (e) { avisar(explicar(e)); }
        });
    } catch (e) { avisar(explicar(e)); }
}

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
        const { layout: guardado } = await pedir('GET', `/layout/${TELA.id}`);
        if (guardado && !layoutSalvo) {
            layoutSalvo = layout = completar(guardado);
            local.gravar(CHAVE_LAYOUT, layout);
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

/* ---------- Barra principal e barra do elemento ---------- */

const barra = criar('div', 'barra item');
barra.dataset.id = 'barra';
const ferramentas = criar('div', 'ferramentas');
const guiaX = criar('div', 'guia vertical'), guiaY = criar('div', 'guia horizontal');

function pintarBarra() {
    if (!editando) {
        const alca = criar('span', 'alca');
        alca.innerHTML = svg('alca');
        barra.replaceChildren(
            alca,
            botao('mais', 'Atalho', abrirPainel),
            botao('editar', 'Organizar', alternarEdicao),
        );
        return;
    }
    const ocultos = Object.entries(layout.itens).filter(([, d]) => d.oculto);
    const desfazer = botao('desfazer', 'Desfazer', () => {
        layout = completar(JSON.parse(historico.pop()));
        salvarLayout();
        desenharTudo();
    });
    desfazer.disabled = !historico.length;
    barra.replaceChildren(
        botao('mais', 'Atalho', abrirPainel),
        botao('app', 'Nova doca', novaDoca),
        desfazer,
        botao(layout.colorido ? 'ok' : 'app', layout.colorido ? 'Ícones em cor' : 'Ícones sem cor',
            () => mudar(() => { layout.colorido = !layout.colorido; })),
        botao('atualizar', 'Layout padrão', () => mudar(() => {
            const apps = layout.docas.flatMap(d => d.apps);
            layout = completar(clonar(TELA.padrao));
            if (layout.docas.length) layout.docas[0].apps = apps;
            else if (apps.length) layout.docas = [{ ...clonar(TELA.docaNova), apps }];
        })),
        ...ocultos.map(([id]) => botao('mais', TELA.nomes[id], () => mudar(() => { layout.itens[id].oculto = false; }))),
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

function novaDoca() {
    mudar(() => {
        const doca = { ...clonar(TELA.docaNova), id: `doca-${Date.now()}` };
        doca.x += (layout.docas.length % 5) * 32;
        doca.y += (layout.docas.length % 5) * 32;
        layout.docas.push(doca);
        selecionado = doca.id;
    });
}

function pintarSelecao() {
    $$('.item.selecionado').forEach(el => el.classList.remove('selecionado'));
    ferramentas.classList.toggle('visivel', !!(editando && selecionado && elementos[selecionado]));
    if (!editando || !selecionado || !elementos[selecionado]) return;
    const id = selecionado, el = elementos[id], d = dadosDe(id), ehDoca = !layout.itens[id];
    el.classList.add('selecionado');
    const passo = (campo, valor, min, max) => () => mudar(() => {
        d2()[campo] = Math.round(Math.min(max, Math.max(min, d2()[campo] + valor)) * 100) / 100;
    });
    const d2 = () => dadosDe(id);
    ferramentas.replaceChildren(
        botao('menos', '', passo('s', -.1, .4, 3)),
        criar('output', '', `${Math.round(d.s * 100)}%`),
        botao('mais', '', passo('s', .1, .4, 3)),
        botao('girar', '', () => mudar(() => { d2().r = ((d2().r || 0) + 15) % 360; })),
        ...(ehDoca ? [
            botao('estreitar', '', passo('cols', -1, 1, 20)),
            criar('output', '', `${d.cols} col.`),
            botao('alargar', '', passo('cols', 1, 1, 20)),
        ] : []),
        ...(ehDoca && TELA.mostraTodos && layout.docas.length < 2 ? [] : [
            botao(ehDoca ? 'fechar' : 'ocultar', '', () => mudar(() => {
                if (!ehDoca) { d2().oculto = true; } else {
                    layout.docas = layout.docas.filter(x => x.id !== id);
                    if (TELA.mostraTodos) layout.docas[0].apps.push(...d.apps);
                }
                selecionado = null;
            })),
        ]),
    );
    posicionarFerramentas();
}

function posicionarFerramentas() {
    const el = elementos[selecionado];
    if (!el) return;
    const r = el.getBoundingClientRect();
    const larg = ferramentas.offsetWidth, alt = ferramentas.offsetHeight;
    const x = ((r.left + r.right) / 2 - margemX) / escala - larg / 2;
    let y = (r.top - margemY) / escala - alt - 40;
    if (y < 12) y = (r.bottom - margemY) / escala + 16;
    ferramentas.style.left = `${Math.max(12, Math.min(TELA.largura - larg - 12, x))}px`;
    ferramentas.style.top = `${Math.max(12, Math.min(TELA.altura - alt - 12, y))}px`;
}

/* ---------- Arrastar elementos e ícones ---------- */

palco.addEventListener('mousedown', e => {
    if (e.button !== 0 || e.target.closest('button, .painel')) return;
    const app = e.target.closest('.app'), item = e.target.closest('.item');
    if (item && (item === barra) === editando) return; // a barra só se move fora do modo organizar
    if (!item) { selecionado = null; pintarSelecao(); return; }
    e.preventDefault();
    const p = noPalco(e);
    if (app) return pegarApp(app, p);
    const id = item.dataset.id;
    if (item !== elementos[id]) return;
    if (id !== 'barra' && selecionado !== id) { selecionado = id; pintarSelecao(); }
    const d = dadosDe(id);
    arraste = { tipo: 'item', id, dx: p.x - d.x, dy: p.y - d.y, inicio: p, moveu: false };
});

function pegarApp(app, p) {
    const fantasma = app.cloneNode(true);
    const doca = app.closest('.doca');
    fantasma.classList.add('fantasma');
    fantasma.style.fontSize = doca.style.fontSize;
    arraste = { tipo: 'app', app, fantasma, inicio: p, moveu: false };
}

addEventListener('mousemove', e => {
    if (!arraste) return;
    const p = noPalco(e);
    if (!arraste.moveu) {
        if (Math.hypot(p.x - arraste.inicio.x, p.y - arraste.inicio.y) < 5) return;
        arraste.moveu = true;
        lembrar();
        if (arraste.tipo === 'app') { palco.append(arraste.fantasma); arraste.app.classList.add('lugar'); }
    }
    if (arraste.tipo === 'app') moverApp(e, p); else moverItem(p);
});

function moverApp(e, p) {
    const { app, fantasma } = arraste;
    fantasma.style.left = `${p.x - fantasma.offsetWidth / 2}px`;
    fantasma.style.top = `${p.y - fantasma.offsetHeight / 2}px`;
    const alvo = document.elementFromPoint(e.clientX, e.clientY);
    const outro = alvo?.closest('.app'), doca = alvo?.closest('.doca');
    if (outro === app) return;
    if (outro) {
        const irmaos = [...outro.parentNode.children];
        const depois = outro.parentNode === app.parentNode && irmaos.indexOf(app) < irmaos.indexOf(outro);
        outro.parentNode.insertBefore(app, depois ? outro.nextSibling : outro);
    } else if (doca && doca !== app.parentNode) doca.append(app);
}

function moverItem(p) {
    const { id } = arraste, el = elementos[id], d = dadosDe(id);
    const w = el.offsetWidth, h = el.offsetHeight;
    let x = Math.max(-w / 2, Math.min(TELA.largura - w / 2, p.x - arraste.dx));
    let y = Math.max(-h / 2, Math.min(TELA.altura - h / 2, p.y - arraste.dy));
    const linhasX = [TELA.margem, TELA.largura / 2, TELA.largura - TELA.margem];
    const linhasY = [TELA.margem, TELA.altura / 2, TELA.altura - TELA.margem];
    for (const [outro, no] of Object.entries(elementos)) {
        const o = dadosDe(outro);
        if (outro === id || !o || o.oculto || o.r || !no.offsetWidth) continue;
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
    posicionar(id);
    if (id === selecionado) posicionarFerramentas();
}

addEventListener('mouseup', () => {
    if (!arraste) return;
    const a = arraste;
    arraste = null;
    guiaX.style.display = guiaY.style.display = 'none';
    if (!a.moveu) return;
    if (a.tipo === 'app') {
        a.fantasma.remove();
        const visiveis = new Set(cache.atalhos.map(x => x.id));
        for (const doca of layout.docas) {
            const naTela = $$('.app', elementos[doca.id]).map(x => x.dataset.app);
            doca.apps = [...naTela, ...doca.apps.filter(id => !visiveis.has(id))];
        }
    }
    salvarLayout();
    desenharTudo();
});

/* ---------- Painel de cadastro ----------
   O Wallpaper Engine não entrega teclado ao wallpaper, por isso tudo aqui funciona só com cliques. */

const painel = criar('div', 'painel');
let origem = 'desktop', pagina = 0, pedidoAtual = 0;
const ORIGENS = [
    ...(TELA.mostraTodos ? [] : [['cadastrados', 'Já cadastrados']]),
    ['desktop', 'Área de trabalho'], ['menu', 'Menu Iniciar'],
];

function abrirPainel() {
    if (!TELA.mostraTodos) origem = 'cadastrados';
    pagina = 0;
    painel.classList.add('visivel');
    carregarPainel();
}
const fecharPainel = () => { pedidoAtual++; painel.classList.remove('visivel'); };

async function carregarPainel() {
    const meu = ++pedidoAtual;
    const abas = criar('nav');
    for (const [id, nome] of ORIGENS) {
        const b = criar('button', id === origem ? 'ativa' : '', nome);
        b.addEventListener('click', () => { origem = id; pagina = 0; carregarPainel(); });
        abas.append(b);
    }
    const topo = criar('header');
    topo.append(criar('h2', '', 'Adicionar atalho'), botao('fechar', '', fecharPainel, 'redondo'));
    const lista = criar('div', 'lista'), rodape = criar('footer');
    lista.append(criar('p', '', 'Carregando…'));
    painel.replaceChildren(topo, abas, lista, rodape);

    let r;
    try { r = await buscarOpcoes(); } catch (e) {
        if (meu === pedidoAtual) lista.replaceChildren(criar('p', '', explicar(e)));
        return;
    }
    if (meu !== pedidoAtual) return;
    lista.replaceChildren(...r.itens.map(opcao));
    if (!r.itens.length) lista.append(criar('p', '', 'Tudo o que está aqui já foi adicionado.'));
    pagina = r.pagina;
    const irPara = n => () => { pagina = n; carregarPainel(); };
    const antes = botao('antes', '', irPara(pagina - 1), 'redondo');
    const depois = botao('depois', '', irPara(pagina + 1), 'redondo');
    antes.disabled = pagina <= 0;
    depois.disabled = pagina >= r.paginas - 1;
    rodape.append(botao('pasta', 'Procurar no computador…', procurarArquivo, 'principal'), criar('i'),
        antes, criar('output', '', `${pagina + 1} de ${r.paginas}`), depois);
}

async function buscarOpcoes() {
    if (origem !== 'cadastrados') {
        if (DEMO) return { itens: DEMO_APPS.slice(0, 9).map(a => ({ codigo: a.id, nome: a.nome, icone: null })), pagina: 0, paginas: 1 };
        return pedir('GET', `/disponiveis?origem=${origem}&pagina=${pagina}`);
    }
    const aqui = new Set(layout.docas.flatMap(d => d.apps));
    const livres = cache.atalhos.filter(a => !aqui.has(a.id));
    const paginas = Math.max(1, Math.ceil(livres.length / 24));
    const p = Math.min(pagina, paginas - 1);
    return { pagina: p, paginas, itens: livres.slice(p * 24, p * 24 + 24).map(a => ({ ...a, codigo: a.id })) };
}

function opcao(item) {
    const b = criar('button', 'opcao');
    if (item.icone) { const img = criar('img'); img.src = item.icone; b.append(img); } else b.innerHTML = svg('app');
    b.append(criar('span', '', item.nome));
    b.addEventListener('click', async () => {
        b.disabled = true;
        try {
            if (origem === 'cadastrados') colocarNaDoca([item.codigo]);
            else if (DEMO) avisar(`${item.nome} seria adicionado`);
            else await receberNovos((await pedir('POST', '/atalhos', { origem, codigo: item.codigo })).ids);
            b.classList.add('feito');
        } catch (e) { b.disabled = false; avisar(explicar(e)); }
    });
    return b;
}

async function procurarArquivo(e) {
    if (DEMO) return avisar('A janela do Windows abriria agora');
    const b = e.currentTarget;
    b.disabled = true;
    try {
        const { ids } = await pedir('POST', '/atalhos/procurar');
        if (ids.length) { await receberNovos(ids); avisar(ids.length > 1 ? `${ids.length} atalhos adicionados` : 'Atalho adicionado'); }
    } catch (erro) { avisar(explicar(erro)); }
    b.disabled = false;
}

async function receberNovos(ids) {
    colocarNaDoca(ids);
    await sincronizar();
}

function colocarNaDoca(ids) {
    mudar(() => {
        const doca = layout.docas.find(d => d.id === selecionado) || layout.docas[0];
        if (doca) doca.apps.push(...ids);
        else layout.docas.push({ ...clonar(TELA.docaNova), apps: ids });
    });
}

/* ---------- Relógio, clima e lua ---------- */

function atualizarRelogio() {
    const agora = new Date();
    const dois = n => String(n).padStart(2, '0');
    $('#hora').textContent = dois(agora.getHours());
    $('#minuto').textContent = dois(agora.getMinutes());
    $('#data').textContent = agora.toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' });
    pintarLua(agora);
    setTimeout(atualizarRelogio, 60000 - (Date.now() % 60000) + 20);
}

const FASES = ['Lua nova', 'Lua crescente', 'Quarto crescente', 'Crescente gibosa', 'Lua cheia', 'Minguante gibosa', 'Quarto minguante', 'Lua minguante'];
function pintarLua(agora) {
    const ciclo = 29.530588853;
    const fase = (((agora - Date.UTC(2000, 0, 6, 18, 14)) / 864e5 / ciclo) % 1 + 1) % 1;
    const rx = Math.abs(Math.cos(2 * Math.PI * fase)) * 10;
    // No hemisfério sul a lua crescente é iluminada pela esquerda.
    const esquerda = (fase < .5) === (local_clima.latitude < 0);
    const gibosa = fase > .25 && fase < .75;
    $('#lua-luz').setAttribute('d', `M0-10A10 10 0 0 ${esquerda ? 0 : 1} 0 10A${rx} 10 0 0 ${esquerda !== gibosa ? 1 : 0} 0-10`);
    $('#lua-nome').textContent = FASES[Math.round(fase * 8) % 8];
    $('#lua-luzpct').textContent = `${Math.round((1 - Math.cos(2 * Math.PI * fase)) * 50)}% iluminada`;
}

const local_clima = { latitude: -25.4284, longitude: -49.2733 };
const CLIMAS = [
    [[0], 'sol', 'Céu limpo'], [[1], 'solnuvem', 'Quase limpo'], [[2], 'solnuvem', 'Parcialmente nublado'], [[3], 'nuvem', 'Nublado'],
    [[45, 48], 'neblina', 'Neblina'], [[51, 53, 55, 56, 57], 'chuva', 'Garoa'], [[61, 66], 'chuva', 'Chuva leve'],
    [[63], 'chuva', 'Chuva'], [[65, 67], 'chuva', 'Chuva forte'], [[71, 73, 75, 77, 85, 86], 'neve', 'Neve'],
    [[80, 81], 'chuva', 'Pancadas de chuva'], [[82], 'chuva', 'Temporal'], [[95, 96, 99], 'raio', 'Trovoada'],
];
function pintarClima(c) {
    const [, icone, nome] = CLIMAS.find(([codigos]) => codigos.includes(c.weather_code)) || [0, 'nuvem', 'Tempo indefinido'];
    $('#clima-icone').innerHTML = svg(icone);
    $('#clima-temp').textContent = `${Math.round(c.temperature_2m)}°`;
    $('#clima-nome').textContent = nome;
    $('#clima-extra').textContent = `Umidade ${c.relative_humidity_2m}%, vento ${Math.round(c.wind_speed_10m)} km/h`;
}
let climaAgendado;
async function buscarClima() {
    clearTimeout(climaAgendado);
    let proxima = 30 * 60000;
    try {
        const { latitude, longitude } = local_clima;
        const r = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${latitude}&longitude=${longitude}&current=temperature_2m,relative_humidity_2m,weather_code,wind_speed_10m`);
        if (!r.ok) throw new Error(r.status);
        const { current } = await r.json();
        local.gravar('wallpaper.clima', { quando: Date.now(), current });
        pintarClima(current);
    } catch { proxima = 20000; }
    climaAgendado = setTimeout(buscarClima, proxima);
}

/* ---------- Música (integração de mídia do Wallpaper Engine) ---------- */

function ligarMusica() {
    const caixa = $('#musica'), capa = $('#musica-capa');
    const mostrar = (titulo, artista) => {
        caixa.classList.toggle('vazia', !titulo);
        $('#musica-titulo').textContent = titulo || 'Nada tocando';
        $('#musica-artista').textContent = artista || '';
    };
    const pintarCapa = url => { capa.innerHTML = svg('nota'); if (url) { const i = criar('img'); i.src = url; capa.replaceChildren(i); } };
    pintarCapa('');
    mostrar(DEMO ? 'Nome da música' : '', DEMO ? 'Artista' : '');
    window.wallpaperRegisterMediaPropertiesListener?.(e => mostrar(e.title, e.artist));
    window.wallpaperRegisterMediaThumbnailListener?.(e => pintarCapa(e.thumbnail));
    window.wallpaperRegisterMediaTimelineListener?.(e => {
        $('#musica-tempo').style.transform = `scaleX(${e.duration ? Math.min(1, e.position / e.duration) : 0})`;
    });
}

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
    window.desenharQuadro(Math.min(dt, 100), agora);
}

/* ---------- Propriedades do Wallpaper Engine ---------- */

window.wallpaperPropertyListener = {
    applyGeneralProperties(p) { if (p.fps) fps = p.fps; },
    applyUserProperties(p) {
        if (p.sensibilidade) audio.ganho = p.sensibilidade.value / 10;
        if (p.destaque) {
            const rgb = p.destaque.value.split(' ').map(v => Math.round(v * 255));
            document.documentElement.style.setProperty('--destaque', `rgb(${rgb})`);
            window.aoMudarLayout?.();
        }
        const lat = parseFloat(p.latitude?.value), lon = parseFloat(p.longitude?.value);
        const mudou = (isFinite(lat) && lat !== local_clima.latitude) || (isFinite(lon) && lon !== local_clima.longitude);
        if (isFinite(lat)) local_clima.latitude = lat;
        if (isFinite(lon)) local_clima.longitude = lon;
        if (mudou) { buscarClima(); pintarLua(new Date()); }
    },
};

/* ---------- Início ---------- */

const DEMO_APPS = ['Unity', 'Unreal', 'SQL', 'VS Code', 'GitHub', 'Discord', 'Steam', 'OBS Studio', 'Notepad++', 'IntelliJ', 'Chrome', 'Epic Games']
    .map(nome => ({ id: nome, nome, icone: null }));

function iniciar() {
    for (const el of $$('.item[data-id]', palco)) {
        elementos[el.dataset.id] = el;
        const rotulo = criar('b', 'rotulo', TELA.nomes[el.dataset.id]);
        el.append(rotulo);
    }
    palco.append(barra, ferramentas, guiaX, guiaY, painel, aviso);
    elementos.barra = barra;
    if (DEMO) cache = { versao: '', atalhos: DEMO_APPS };
    migrarZonasAntigas();
    desenharTudo();
    atualizarRelogio();
    const clima = local.ler('wallpaper.clima');
    if (clima && Date.now() - clima.quando < 6 * 36e5) pintarClima(clima.current);
    buscarClima();
    ligarMusica();
    requestAnimationFrame(animar);
    if (!DEMO) manterSincronizado();
}
