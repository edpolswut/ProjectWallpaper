/* Espectro espelhado no eixo: canal esquerdo para cima, direito para baixo. O plano claro começa no eixo e gira junto. */
componente('visual', {
    cores: { plano: 'Fundo do visualizador', barras_inicio: 'Barras: início', barras_fim: 'Barras: fim' },
    nome: 'Visualizador', icone: 'barras', classe: 'com-rotulo', eixo: true,
    padrao: { plano: true },
    css: `
:root { --barras_inicio: #f6fafa; --barras_fim: #5d7a84; }
.visual { z-index: 0; width: 180px; height: 48px; display: grid; place-items: center; }
.plano { position: absolute; left: 50%; top: 50%; width: 7000px; height: 5000px; margin-left: -3500px; background: var(--plano); pointer-events: none; }
.visual canvas { position: absolute; left: 50%; top: 50%; transform: translate(-50%, -50%); pointer-events: none; }
#palco > .visual { pointer-events: none; }
.editando #palco > .visual { pointer-events: auto; }
.editando .item.visual { outline: 0; }`,
    montar(el) {
        const N = 64, PASSO = 46, LARGURA = 22, ALTURA = 460;
        const plano = criar('div', 'plano'), tela = criar('canvas'), ctx = tela.getContext('2d');
        tela.width = N * PASSO;
        tela.height = ALTURA * 2;
        el.append(plano, tela);
        const picos = new Float32Array(N * 2);
        let cor, destaque, parado = false;
        return {
            atualizar(d) {
                tela.style.width = `${tela.width * d.s}px`;
                plano.hidden = !d.plano;
                parado = false;
            },
            cores() {
                destaque = lerCor('destaque');
                cor = ctx.createLinearGradient(0, 0, tela.width, 0);
                cor.addColorStop(0, lerCor('barras_inicio'));
                cor.addColorStop(1, lerCor('barras_fim'));
                parado = false;
            },
            quadro(dt) {
                const mudo = audio.volume < .0005;
                if (mudo && parado) return;
                ctx.clearRect(0, 0, tela.width, tela.height);
                ctx.fillStyle = cor;
                ctx.beginPath();
                for (let i = 0; i < N; i++) {
                    const x = i * PASSO + (PASSO - LARGURA) / 2;
                    const cima = LARGURA / 2 + audio.esq[i] * (ALTURA - 60), baixo = LARGURA / 2 + audio.dir[i] * (ALTURA - 60);
                    ctx.roundRect(x, ALTURA - cima, LARGURA, cima + baixo, LARGURA / 2);
                }
                ctx.fill();
                ctx.fillStyle = destaque;
                let algumPico = false;
                for (let i = 0; i < N * 2; i++) {
                    const n = i % N, acima = i < N, valor = (acima ? audio.esq : audio.dir)[n];
                    picos[i] = Math.max(valor, picos[i] - dt * .00045);
                    if (picos[i] < .04) continue;
                    algumPico = true;
                    const d = LARGURA / 2 + picos[i] * (ALTURA - 60) + 12;
                    ctx.fillRect(n * PASSO + (PASSO - LARGURA) / 2 + 3, ALTURA + (acima ? -d - 4 : d), LARGURA - 6, 4);
                }
                parado = mudo && !algumPico;
            },
        };
    },
    ferramentas: (d, alterar) => [botao('camadas', d.plano ? 'Com fundo' : 'Sem fundo', () => alterar(x => { x.plano = !x.plano; }), 'largo')],
});
