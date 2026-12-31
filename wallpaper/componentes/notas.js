/* Bloco de notas: clicar escreve. O texto fica no layout desta tela, com cópia na API. */
componente('notas', {
    nome: 'Bloco de notas', icone: 'notas', varios: true,
    padrao: { largura: 20, texto: '' },
    cores: { blocos: 'Blocos dos atalhos' },
    css: `
.notas { z-index: 3; padding: 1.1em 1.25em; border-radius: 1.25em; background: color-mix(in srgb, var(--blocos) 8%, transparent); transition: background .15s; }
body:not(.editando) .notas:hover, .notas:has(.escrevendo) { background: color-mix(in srgb, var(--blocos) 14%, transparent); }
.notas .folha { min-height: 6.75em; line-height: 1.35; white-space: pre-wrap; overflow-wrap: anywhere; color: var(--texto); }
.notas .folha { font-size: 1.125em; }
body:not(.editando) .notas { cursor: text; }`,
    montar(el, id) {
        const folha = criar('div', 'folha');
        folha.dataset.vazio = 'Clique para escrever';
        el.append(folha);
        el.addEventListener('click', e => {
            if (editando || folha.classList.contains('escrevendo')) return;
            const texto = dadosDe(id).texto, onde = e.target === folha ? posicaoNoTexto(folha, e) : texto.length;
            const guardar = novo => { const d = dadosDe(id); if (d && d.texto !== novo) { d.texto = novo; salvarLayout(); } };
            escrever(folha, { texto, variasLinhas: true, limite: 5000, inicio: onde, fim: onde, aoMudar: guardar, aoFim: guardar });
        });
        return {
            atualizar(d) {
                el.style.width = `${d.largura}em`;
                if (!folha.classList.contains('escrevendo')) folha.textContent = d.texto;
            },
        };
    },
    ferramentas(d, alterar) {
        const passo = n => () => alterar(x => { x.largura = limitar(x.largura + n, 10, 80); });
        return [botao('estreitar', '', passo(-2)), botaoNumero(d, alterar, { chave: 'largura', min: 10, max: 80, antes: 'Largura\u00a0', titulo: 'Digitar a largura' }), botao('alargar', '', passo(2))];
    },
});
