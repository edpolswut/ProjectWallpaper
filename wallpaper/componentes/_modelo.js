/* Modelo: copie com outro nome, ajuste e inclua o nome em carregar.js.
   Este vira um texto com a hora que pulsa com o grave da música. */
componente('modelo', {
    nome: 'Modelo', icone: 'relogio',
    padrao: { negrito: true },
    css: `.modelo { font-size: 2em; color: var(--texto); }`,
    montar(el) {
        const texto = criar('span');
        el.append(texto);
        return {
            atualizar(d) { texto.style.fontWeight = d.negrito ? 700 : 400; },
            minuto(agora) { texto.textContent = agora.toLocaleTimeString('pt-BR'); },
            quadro() { texto.style.opacity = 1 - audio.grave * .5; },
        };
    },
    ferramentas: (d, alterar) => [botao('editar', d.negrito ? 'Negrito' : 'Normal', () => alterar(x => { x.negrito = !x.negrito; }), 'largo')],
});
