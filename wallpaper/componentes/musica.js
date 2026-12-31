/* O que está tocando no Windows, pela integração de mídia do Wallpaper Engine. */
const midia = { titulo: DEMO ? 'Nome da música' : '', artista: DEMO ? 'Artista' : '', capa: '', posicao: 0, duracao: 0, quando: 0, tocando: DEMO };

// O player só avisa a posição de vez em quando; entre um aviso e outro ela avança sozinha.
const posicaoDaMusica = () => Math.min(midia.duracao || Infinity, midia.posicao + (midia.tocando ? (performance.now() - midia.quando) / 1000 : 0));
const marcarPosicao = (posicao, duracao) => Object.assign(midia, { posicao, duracao, quando: performance.now() });
const minutos = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
if (DEMO) marcarPosicao(70, 200);

window.wallpaperRegisterMediaPropertiesListener?.(e => {
    if (midia.titulo !== e.title || midia.artista !== e.artist) marcarPosicao(0, 0);
    Object.assign(midia, {
        titulo: e.title, artista: e.artist, subtitulo: e.subTitle, album: e.albumTitle,
        artista_album: e.albumArtist, genero: e.genres, formato: e.contentType,
    });
    emitir('midia');
});
window.wallpaperRegisterMediaThumbnailListener?.(e => { midia.capa = e.thumbnail; emitir('midia'); });
window.wallpaperRegisterMediaPlaybackListener?.(e => {
    marcarPosicao(posicaoDaMusica(), midia.duracao);
    midia.tocando = e.state === window.wallpaperMediaIntegration.PLAYBACK_PLAYING;
    emitir('midia');
});
window.wallpaperRegisterMediaTimelineListener?.(e => { marcarPosicao(e.position, e.duration); emitir('tempo'); });

const FORMATOS_MIDIA = { music: 'música', video: 'vídeo', image: 'imagem' };
const DADOS_MUSICA = {
    artista: ['Artista', () => midia.artista],
    album: ['Álbum', () => midia.album],
    artista_album: ['Artista do álbum', () => midia.artista_album],
    subtitulo: ['Subtítulo', () => midia.subtitulo],
    genero: ['Gênero', () => midia.genero],
    formato: ['Tipo de mídia', () => FORMATOS_MIDIA[midia.formato] || midia.formato],
    tempo: ['Tempo', () => midia.duracao ? `${minutos(posicaoDaMusica())} de ${minutos(midia.duracao)}` : ''],
};

componente('musica', {
    cores: { musica: 'Música: título e botões', artista: 'Música: artista' },
    nome: 'Música', icone: 'nota', classe: 'linha',
    padrao: { dados: ['artista'] },
    css: `
.musica .figura { width: 5em; height: 5em; border-radius: .75em; overflow: hidden; background: var(--trilho); }
.musica img { width: 100%; height: 100%; object-fit: cover; }
.musica .textos { width: 13.5em; }
.musica strong, .musica .controles button, .musica .figura { color: var(--musica); }
.musica small { color: var(--artista); }
.musica .textos > * { overflow: hidden; text-overflow: ellipsis; }
.musica .tempo { height: 100%; background: var(--destaque); transform: scaleX(0); transform-origin: 0 0; }
.controles { display: flex; margin-left: -.4em; }
.controles button { width: 2.4em; min-height: 2.4em; padding: 0; border-radius: .75em; font-size: 1em; }
.controles svg { width: 1.5em; height: 1.5em; }
.controles .cheio { fill: currentColor; }
.editando .controles button { pointer-events: none; }
.musica.vazia { visibility: hidden; }
.editando .musica.vazia { visibility: visible; }`,
    montar(el, id) {
        el.innerHTML = '<div class="figura"></div><div class="textos"><strong></strong><small></small><div class="trilho"><div class="tempo"></div></div></div>';
        const comandar = acao => async () => {
            if (DEMO) { if (acao === 'alternar') { marcarPosicao(posicaoDaMusica(), midia.duracao); midia.tocando = !midia.tocando; emitir('midia'); } return; }
            try { await pedir('POST', `/midia/${acao}`); } catch (e) { avisar(explicar(e)); }
        };
        const alternar = botao('tocar', '', comandar('alternar')), controles = criar('div', 'controles');
        controles.append(botao('anterior', '', comandar('anterior')), alternar, botao('proxima', '', comandar('proxima')));
        el.append(controles);

        const pintarTempo = () => {
            $('.tempo', el).style.transform = `scaleX(${midia.duracao ? posicaoDaMusica() / midia.duracao : 0})`;
            $('small', el).textContent = dadosDe(id)?.dados.map(x => DADOS_MUSICA[x]?.[1]()).filter(Boolean).join(', ') || '';
        };
        let capa;
        const pintar = () => {
            el.classList.toggle('vazia', !midia.titulo);
            $('strong', el).textContent = midia.titulo || 'Nada tocando';
            alternar.innerHTML = svg(midia.tocando ? 'pausar' : 'tocar');
            alternar.title = midia.tocando ? 'Pausar' : 'Tocar';
            if (!midia.tocando) $('path', alternar).classList.add('cheio');
            if (capa !== midia.capa) {
                capa = midia.capa;
                const figura = $('.figura', el), img = criar('img');
                img.src = capa;
                if (capa) figura.replaceChildren(img); else figura.innerHTML = svg('nota');
            }
            pintarTempo();
        };
        const relogio = setInterval(pintarTempo, 1000);
        return { midia: pintar, atualizar: pintar, tempo: pintarTempo, desmontar: () => clearInterval(relogio) };
    },
    ferramentas: (d, alterar) => [botao('editar', 'Dados', () => alternarPainel('Dados da música', () => abrirEscolha('Dados da música',
        Object.entries(DADOS_MUSICA).map(([id, [nome, ler]]) => ({ id, nome, valor: ler() })),
        () => dadosDe(d.id).dados, id => alterar(x => { x.dados = comOuSem(x.dados, id); }))), 'largo')],
});
