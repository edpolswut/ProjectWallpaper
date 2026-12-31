/* Docas de atalhos: abrir, organizar, cadastrar e editar. */

const iconePara = (item, el) => {
    if (!item.icone) { el.insertAdjacentHTML('afterbegin', svg('app')); return; }
    const img = criar('img');
    img.src = item.icone;
    img.draggable = false;
    el.prepend(img);
};

function desenharApp(app) {
    const el = criar('div', 'app');
    el.dataset.peca = app.id;
    iconePara(app, el);
    el.classList.toggle('quebrado', !!app.quebrado);
    el.append(criar('span', 'nome', app.quebrado ? `${app.nome}: programa não encontrado` : app.nome));
    const tirar = botao('fechar', '', () => tirarApp(app), 'tirar'), editar = botao('editar', '', () => abrirEditor(app.id), 'tirar mudar');
    tirar.title = 'Tirar';
    editar.title = 'Editar';
    el.append(tirar, editar);
    el.addEventListener('click', () => { if (editando) return; if (app.quebrado) avisarQuebrado(app); else abrirApp(app, el); });
    return el;
}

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
        mudar(() => doTipo('doca').forEach(d => { d.apps = d.apps.filter(id => id !== app.id); }));
        return;
    }
    await excluirAtalho(app);
}

function avisarQuebrado(app) {
    avisar(`O programa de ${app.nome} não está mais no computador`, 'Remover atalho', () => excluirAtalho(app));
}

async function excluirAtalho(app) {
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

/* ---------- Editar um atalho ---------- */

function abrirEditor(id) {
    const app = cache.atalhos.find(a => a.id === id);
    if (!app) return fecharPainel();
    const rota = `/atalhos/${encodeURIComponent(id)}`;
    const amostra = criar('div', 'app amostra'), corpo = criar('div', 'editor'), acoes = criar('div', 'acoes');
    iconePara(app, amostra);
    /* Roda a ação, busca o atalho atualizado e reabre o editor com o resultado. */
    const fazer = (icone, texto, acao, classe) => {
        const b = botao(icone, texto, async () => {
            if (DEMO) return avisar('Isso precisa da API');
            b.disabled = true;
            const meu = pedidoAtual;
            try {
                await acao();
                await sincronizar();
                if (meu === pedidoAtual) abrirEditor(id);
            } catch (e) { b.disabled = false; avisar(e instanceof DOMException ? 'Não consegui ler essa imagem' : explicar(e)); }
        }, classe);
        acoes.append(b);
    };
    fazer('imagem', 'Trocar ícone…', async () => {
        const { imagem } = await pedir('POST', `${rota}/icone`);
        if (imagem) await pedir('PUT', `${rota}/icone`, { png: await reduzir(imagem, 144) });
    }, 'principal');
    if (app.personalizado) fazer('desfazer', 'Voltar ao ícone original', () => pedir('DELETE', `${rota}/icone`));
    fazer('trocar', 'Trocar programa…', () => pedir('POST', `${rota}/programa`));
    corpo.append(amostra, acoes);
    if (app.quebrado) corpo.append(criar('p', '', 'O programa deste atalho não está mais no computador.'));
    abrirFolha(app.nome, [corpo]);
}

/* Imagem de qualquer tamanho -> PNG quadrado pequeno, centralizado e sem distorcer. */
async function reduzir(uri, lado) {
    const img = new Image();
    img.src = uri;
    await img.decode();
    const w = img.naturalWidth || lado, h = img.naturalHeight || lado, k = lado / Math.max(w, h);
    const tela = criar('canvas'), ctx = tela.getContext('2d');
    tela.width = tela.height = lado;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, (lado - w * k) / 2, (lado - h * k) / 2, w * k, h * k);
    return tela.toDataURL('image/png');
}

/* ---------- Cadastrar atalhos ---------- */

let origem = 'desktop', pagina = 0;
const origens = () => [
    ...(TELA.mostraTodos ? [] : [['cadastrados', 'Já cadastrados']]),
    ['desktop', 'Área de trabalho'], ['menu', 'Menu Iniciar'],
];
const DEMO_APPS = ['Unity', 'Unreal', 'SQL', 'VS Code', 'GitHub', 'Discord', 'Steam', 'OBS Studio', 'Notepad++', 'IntelliJ', 'Chrome', 'Epic Games']
    .map(nome => ({ id: nome, nome, icone: null }));

function abrirPainel() {
    origem = TELA.mostraTodos ? 'desktop' : 'cadastrados';
    pagina = 0;
    carregarPainel();
}

async function carregarPainel() {
    const abas = criar('nav');
    for (const [id, nome] of origens()) {
        const b = criar('button', id === origem ? 'ativa' : '', nome);
        b.addEventListener('click', () => { origem = id; pagina = 0; carregarPainel(); });
        abas.append(b);
    }
    const lista = criar('div', 'lista'), rodape = criar('footer');
    lista.append(criar('p', '', 'Carregando…'));
    const meu = abrirFolha('Adicionar atalho', [abas, lista, rodape]);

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
    const aqui = new Set(doTipo('doca').flatMap(d => d.apps));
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
    const docas = doTipo('doca').filter(d => !d.oculto);
    if (!docas.length) return adicionar('doca', { apps: ids });
    mudar(() => { (docas.find(d => d.id === selecionado) || docas[0]).apps.push(...ids); });
}

/* Na tela que mostra todos os atalhos, os que não estão em nenhuma doca vão para a primeira. */
function acolherSoltos() {
    if (!TELA.mostraTodos) return;
    const postos = new Set(doTipo('doca').flatMap(d => d.apps));
    const soltos = cache.atalhos.filter(a => !postos.has(a.id)).map(a => a.id);
    if (soltos.length) doTipo('doca')[0]?.apps.push(...soltos);
}

componente('doca', {
    cores: { blocos: 'Blocos dos atalhos' },
    nome: 'Doca de atalhos', icone: 'app', varios: true,
    padrao: { cols: 4, apps: [] },
    css: `
.doca { display: grid; gap: .875em; z-index: 3; }
.editando .doca { min-width: 4.75em; min-height: 4.75em; background: color-mix(in srgb, var(--texto) 3%, transparent); }
.editando .doca::before { content: 'Arraste a doca'; }
.app {
    position: relative; width: 4.75em; height: 4.75em;
    display: grid; place-items: center;
    border-radius: 1.25em; background: color-mix(in srgb, var(--blocos) 8%, transparent); color: var(--detalhes);
    cursor: pointer; transition: background .15s, transform .15s;
}
.app > img { width: 2.9em; height: 2.9em; object-fit: contain; filter: grayscale(1) contrast(.85) brightness(1.28); }
.app > svg { width: 2.3em; height: 2.3em; }
.colorido .app > img, .app:hover > img { filter: none; }
.app:hover { background: color-mix(in srgb, var(--blocos) 20%, transparent); transform: translateY(-.2em); z-index: 5; }
.app:active { transform: scale(.95); }
.app .nome {
    position: absolute; bottom: calc(100% + .5em); left: 50%; transform: translateX(-50%);
    padding: .35em .75em; border-radius: .6em; background: var(--texto); color: var(--fundo);
    font-size: .9375em; font-weight: 600; opacity: 0; pointer-events: none; transition: opacity .12s;
}
.app:hover .nome { opacity: 1; }
.app.quebrado > img, .app.quebrado > svg { opacity: .35; }
.app.quebrado::after {
    content: '!'; position: absolute; right: -.35em; bottom: -.35em; width: 1.5em; height: 1.5em;
    display: grid; place-items: center; border-radius: 50%; background: var(--destaque); color: var(--fundo); font-weight: 800;
}
.app.abrindo { background: var(--destaque); animation: abrir .7s ease-in-out infinite alternate; }
@keyframes abrir { to { transform: scale(.9); } }
.editando .app { cursor: grab; }
.editando .app:hover .tirar { display: inline-flex; }
.mudar { right: auto; left: -8px; }
.editor { display: flex; flex-wrap: wrap; align-items: center; gap: 28px; margin-top: 24px; font-size: 24px; }
.editor .app { cursor: default; }
.editor .app > img { filter: none; }
.editor .acoes { display: grid; justify-items: start; gap: 8px; font-size: 16px; }
.editor p { flex-basis: 100%; margin: 0; font-size: 16px; color: var(--secundario); }`,
    iniciar() { if (DEMO) cache = { versao: '', atalhos: DEMO_APPS }; },
    montar(el) {
        return {
            atualizar(d) {
                acolherSoltos();
                const porId = new Map(cache.atalhos.map(a => [a.id, a]));
                $$('[data-peca]', el).forEach(x => x.remove());
                el.style.gridTemplateColumns = `repeat(${d.cols}, 4.75em)`;
                el.prepend(...d.apps.filter(id => porId.has(id)).map(id => desenharApp(porId.get(id))));
            },
        };
    },
    ferramentas: (d, alterar) => ferramentasDeColunas(d, 20, alterar),
    podeTirar: () => !TELA.mostraTodos || doTipo('doca').length > 1,
    aoTirar(d) { if (TELA.mostraTodos) doTipo('doca')[0].apps.push(...d.apps); },
    aoVoltarAoPadrao(antigo) {
        const apps = antigo.componentes.filter(d => d.tipo === 'doca').flatMap(d => d.apps), [doca] = doTipo('doca');
        if (doca) doca.apps = apps;
        else if (apps.length) layout.componentes.push({ id: 'doca-1', tipo: 'doca', x: TELA.margem, y: TELA.altura * .75, s: 1, r: 0, cols: 5, apps });
    },
    soltarPecas(d, naTela) {
        const visiveis = new Set(cache.atalhos.map(a => a.id));
        d.apps = [...naTela, ...d.apps.filter(id => !visiveis.has(id))];
    },
});
