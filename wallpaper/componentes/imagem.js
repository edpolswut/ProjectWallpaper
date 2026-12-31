/* Imagens do usuário. A API guarda uma cópia; o layout guarda o nome do arquivo. */
async function escolherImagem() {
    if (DEMO) { avisar('A janela do Windows abriria agora'); return null; }
    try {
        const r = await pedir('POST', '/imagens/procurar');
        if (!r.arquivo) return null;
        const img = new Image();
        img.src = `${API}/imagens/${r.arquivo}`;
        await img.decode();
        return { arquivo: r.arquivo, uri: r.uri, proporcao: img.naturalWidth / img.naturalHeight };
    } catch (e) {
        avisar(e instanceof DOMException ? 'Não consegui ler essa imagem' : explicar(e));
        return null;
    }
}

/* Encaixa a imagem numa caixa, centralizada, sem distorcer. */
function encaixarImagem(nova, caixa) {
    const w = Math.min(caixa.w, caixa.h * nova.proporcao), h = w / nova.proporcao;
    return { ...nova, x: Math.round(caixa.x + (caixa.w - w) / 2), y: Math.round(caixa.y + (caixa.h - h) / 2), largura: w / 16, s: 1 };
}

/* Troca a imagem, ou põe uma no lugar de outro componente, que fica oculto e pode voltar. */
async function trocarImagem(id) {
    const nova = await escolherImagem(), antigo = dadosDe(id), el = elementoDe(id);
    if (!nova || !antigo || !el) return;
    const w = el.offsetWidth, h = el.offsetHeight, margem = antigo.tipo === 'imagem' ? 0 : w * .15;
    const caixa = encaixarImagem(nova, { x: antigo.x + margem, y: antigo.y + margem, w: w - 2 * margem, h: h - 2 * margem });
    if (antigo.tipo === 'imagem') return mudar(() => Object.assign(dadosDe(id), caixa));
    mudar(() => {
        dadosDe(id).oculto = true;
        selecionado = `imagem-${Date.now()}`;
        layout.componentes.push({ id: selecionado, tipo: 'imagem', r: 0, ...caixa });
    });
}
const botaoTrocarImagem = d => botao('trocar', 'Trocar', () => trocarImagem(d.id), 'largo');

componente('imagem', {
    nome: 'Imagem', icone: 'imagem', varios: true, escala: [.1, 8],
    css: `
.imagem { z-index: 1; }
.imagem.frente { z-index: 4; }
.imagem img { display: block; width: 100%; height: 100%; }
body:not(.editando) .imagem { pointer-events: none; }`,
    montar(el) {
        const img = criar('img');
        img.draggable = false;
        el.append(img);
        let arquivo;
        return {
            atualizar(d) {
                el.style.width = `${d.largura}em`;
                el.style.aspectRatio = d.proporcao;
                el.classList.toggle('frente', !!d.frente);
                if (arquivo === d.arquivo) return;   // recarregar faria um GIF recomeçar
                arquivo = d.arquivo;
                // Lida direto do disco, aparece mesmo com a API desligada; a API é a segunda opção.
                const fontes = [d.uri, `${API}/imagens/${d.arquivo}`];
                let tentativa = 0;
                img.onerror = () => {
                    tentativa++;
                    setTimeout(() => { if (el.isConnected && arquivo === d.arquivo) img.src = fontes[tentativa % 2]; }, tentativa % 2 ? 0 : 3000);
                };
                img.src = fontes[0];
            },
        };
    },
    async adicionar() {
        const nova = await escolherImagem();
        if (!nova) return;
        const lado = Math.min(TELA.largura, TELA.altura) * .6;
        adicionar('imagem', encaixarImagem(nova, { x: (TELA.largura - lado) / 2, y: (TELA.altura - lado) / 2, w: lado, h: lado }));
    },
    ferramentas: (d, alterar) => [
        botaoTrocarImagem(d),
        botao('camadas', d.frente ? 'Na frente' : 'Atrás', () => alterar(x => { x.frente = !x.frente; }), 'largo'),
    ],
});
