/* Botão que abre o controle de volume: o geral do Windows e o de cada programa com som aberto. */

const VOLUME_POR_PAGINA = 7;
const enviosDeVolume = new Map();   // id -> o que falta mandar; enquanto um pedido não volta, só o último vale
let ultimoToqueNoVolume = 0;

async function mandarVolume(id, corpo) {
    ultimoToqueNoVolume = performance.now();
    if (DEMO) return;
    const esperando = enviosDeVolume.get(id);
    enviosDeVolume.set(id, { ...esperando, ...corpo });
    if (esperando) return;
    try {
        while (Object.keys(enviosDeVolume.get(id)).length) {
            const agora = enviosDeVolume.get(id);
            enviosDeVolume.set(id, {});
            await pedir('PUT', `/volume/${id}`, agora);
        }
    } catch (e) { avisar(explicar(e)); }
    enviosDeVolume.delete(id);
    ultimoToqueNoVolume = performance.now();
}

const VOLUME_DEMO = {
    geral: { volume: 60, mudo: false },
    apps: [['Navegador', 80, true], ['Discord', 45, true], ['Jogo', 100, false], ['Sons do sistema', 30, false]]
        .map(([nome, volume, tocando]) => ({ id: nome, nome, volume, tocando, mudo: false, icone: null })),
};

function linhaDeVolume(app) {
    const el = criar('div', 'volume-app'), figura = criar('button', 'redondo'), meio = criar('div'), numero = criar('output');
    const barraVolume = deslizante(0, 100, v => {
        app.volume = Math.round(v);
        app.mudo = false;
        mandarVolume(app.id, { volume: app.volume, mudo: false });
        pintar();
    }, false);
    figura.addEventListener('click', () => { app.mudo = !app.mudo; mandarVolume(app.id, { mudo: app.mudo }); pintar(); });
    if (app.icone) { const img = criar('img'); img.src = app.icone; img.draggable = false; figura.append(img); }
    meio.append(criar('span', '', app.nome), barraVolume);
    el.append(figura, meio, numero);
    function pintar() {
        if (!app.icone) figura.innerHTML = svg(app.mudo ? 'mudo' : 'som');
        figura.title = app.mudo ? 'Ligar o som' : 'Silenciar';
        el.classList.toggle('mudo', app.mudo);
        el.classList.toggle('tocando', !!app.tocando && !app.mudo);
        numero.textContent = app.mudo ? 'mudo' : `${app.volume}%`;
        barraVolume.pintar(app.volume, `linear-gradient(90deg, var(--detalhes) ${app.volume}%, var(--trilho) ${app.volume}%)`);
    }
    pintar();
    return { el, receber(novo) { Object.assign(app, novo); pintar(); } };
}

async function abrirVolume(ancora) {
    const lista = criar('div', 'volumes'), rodape = criar('footer');
    lista.append(criar('p', '', 'Carregando…'));
    const meu = abrirFolha('Volume', [lista, rodape], undefined, ancora);
    let linhas = new Map(), desenhada = '', pagina = 0, som;

    function desenhar() {
        const paginas = Math.max(1, Math.ceil(som.apps.length / VOLUME_POR_PAGINA));
        pagina = Math.min(pagina, paginas - 1);
        const visiveis = [
            { id: 'geral', nome: 'Volume geral', icone: null, ...som.geral },
            ...som.apps.slice(pagina * VOLUME_POR_PAGINA, (pagina + 1) * VOLUME_POR_PAGINA),
        ];
        const chave = `${paginas}/${visiveis.map(a => a.id).join()}`;
        if (chave === desenhada) { for (const a of visiveis) linhas.get(a.id).receber(a); return; }
        desenhada = chave;
        linhas = new Map(visiveis.map(a => [a.id, linhaDeVolume({ ...a })]));
        lista.replaceChildren(...[...linhas.values()].map(l => l.el));
        if (!som.apps.length) lista.append(criar('p', '', 'Nenhum programa com som aberto.'));
        const ir = n => () => { pagina += n; desenhar(); };
        const antes = botao('antes', '', ir(-1), 'redondo'), depois = botao('depois', '', ir(1), 'redondo');
        antes.disabled = !pagina;
        depois.disabled = pagina >= paginas - 1;
        rodape.hidden = paginas < 2;
        rodape.replaceChildren(criar('i'), antes, criar('output', '', `${pagina + 1} de ${paginas}`), depois);
        ancorarPainel(ancora);
    }

    while (meu === pedidoAtual) {
        try {
            const novo = DEMO ? som || clonar(VOLUME_DEMO) : await pedir('GET', '/volume');
            if (meu !== pedidoAtual) return;
            // Uma leitura que cruzou com um ajuste traria o valor antigo e a barra pularia.
            if (!som || (!deslizando && !enviosDeVolume.size && performance.now() - ultimoToqueNoVolume > 400)) {
                som = novo;
                if (som.geral) desenhar();
                else { desenhada = ''; lista.replaceChildren(criar('p', '', 'Nenhuma saída de som ligada.')); }
            }
        } catch (e) {
            if (meu === pedidoAtual && !som) lista.replaceChildren(criar('p', '', explicar(e)));
        }
        await esperar(1000);
    }
}

componente('volume', {
    nome: 'Volume por programa', icone: 'som',
    css: `
.volume { width: 4.75em; height: 4.75em; display: grid; place-items: center; z-index: 3; border-radius: 1.25em; cursor: pointer;
    background: color-mix(in srgb, var(--blocos) 8%, transparent); color: var(--detalhes); transition: background .15s; }
.volume:hover { background: color-mix(in srgb, var(--blocos) 20%, transparent); }
.volume > svg { width: 2.3em; height: 2.3em; }
.volumes { display: grid; gap: 6px; margin-top: 16px; }
.volumes p { margin: 8px 0; color: var(--secundario); }
.volume-app { display: grid; grid-template-columns: 52px minmax(0, 1fr) 58px; align-items: center; gap: 10px; min-height: 64px; }
.volume-app:first-child { padding-bottom: 8px; border-bottom: 1px solid var(--trilho); }
.volume-app .redondo { width: 52px; height: 52px; }
.volume-app .redondo svg { width: 26px; height: 26px; }
.volume-app img { width: 34px; height: 34px; object-fit: contain; }
.volume-app span { display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--secundario); }
.volume-app.tocando span { color: var(--texto); }
.volume-app .deslizante { height: 32px; }
.volume-app .deslizante i { top: 11px; height: 10px; }
.volume-app .deslizante b { top: 4px; width: 24px; height: 24px; margin-left: -12px; }
.volume-app.mudo img, .volume-app.mudo .deslizante { opacity: .35; }`,
    cores: { blocos: 'Blocos dos atalhos' },
    montar(el) {
        el.innerHTML = svg('som');
        el.title = 'Volume';
        el.addEventListener('click', () => { if (!editando) alternarPainel('Volume', () => abrirVolume(el)); });
    },
});
