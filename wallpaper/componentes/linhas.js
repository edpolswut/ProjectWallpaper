/* Linhas de velocidade: o gato cai, então elas sobem. Cada uma responde a uma faixa do som. */
componente('linhas', {
    cores: { linhas: 'Linhas de velocidade' },
    nome: 'Linhas de velocidade', icone: 'chuva', classe: 'com-rotulo', cheio: true,
    css: `
:root { --linhas: #cfdadc; }
.linhas { z-index: 0; pointer-events: none; }
.linhas canvas { position: absolute; left: 0; top: 0; }
.editando .item.linhas { outline: 0; }
.editando .linhas .rotulo { position: absolute; left: 50%; top: 16px; transform: translateX(-50%); pointer-events: auto; cursor: pointer; }`,
    montar(el) {
        const { largura, altura } = TELA, tela = criar('canvas'), ctx = tela.getContext('2d');
        tela.width = largura;
        tela.height = altura;
        el.append(tela);
        const sorte = n => { const v = Math.sin(n * 127.1) * 43758.5453; return v - Math.floor(v); };
        const quantas = Math.floor(largura / 20);
        const linhas = Array.from({ length: quantas }, (_, i) => ({
            x: 12 + i * 19.9, y: sorte(i) * altura, perto: .35 + sorte(i + 99) * .65,
            banda: Math.floor(sorte(i + 7) * 40), canal: i < quantas / 2 ? 'esq' : 'dir',
        }));
        const ritmo = ritmoCalmo();
        let cor;
        return {
            cores() { cor = lerCor('linhas'); },
            quadro(dt, agora) {
                if (!(dt = ritmo(dt))) return;
                ctx.clearRect(0, 0, largura, altura);
                ctx.fillStyle = cor;
                for (const l of linhas) {
                    const forca = audio[l.canal][l.banda];
                    const comprimento = 70 * l.perto + forca * 620;
                    l.y -= dt * (.07 + audio.volume * 2.4) * l.perto;
                    if (l.y + comprimento < 0) l.y = altura + sorte(agora + l.x) * 300;
                    ctx.globalAlpha = Math.min(.75, .1 * l.perto + forca * .8);
                    const w = 1.5 + l.perto * 2 + forca * 4;
                    ctx.beginPath();
                    ctx.roundRect(l.x - w / 2, l.y, w, comprimento, w / 2);
                    ctx.fill();
                }
                ctx.globalAlpha = 1;
            },
        };
    },
});
