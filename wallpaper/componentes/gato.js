/* O gato de "13 Lentes de um Final Feliz", em camadas: cada elo da corrente se move sozinho. */
componente('gato', {
    nome: 'Gato', icone: 'imagem',
    css: `
.gato { z-index: 1; width: 67.5em; height: 67.5em; }
.gato img { position: absolute; will-change: transform; }
/* A imagem é quase toda vazia: só o desenho pode ser arrastado. */
#palco > .gato { pointer-events: none; }
.editando .gato img { pointer-events: auto; }`,
    montar(el) {
        const camadas = (window.CAMADAS_GATO || []).map((c, i) => {
            const img = criar('img');
            img.src = `gato/${c.nome}.webp`;
            img.draggable = false;
            Object.assign(img.style, { left: `${c.x * 100}%`, top: `${c.y * 100}%`, width: `${c.w * 100}%` });
            if (c.nome === 'corrente') img.style.transformOrigin = '0 100%';
            el.append(img);
            // Cada elo se afasta do ponto onde a corrente arrebentou.
            const dx = c.x + c.w / 2 - .27, dy = c.y + c.h / 2 - .71, d = Math.hypot(dx, dy) || 1;
            return { img, nome: c.nome, dx: dx / d, dy: dy / d, fase: i * 1.7 };
        });
        const ritmo = ritmoCalmo();
        return {
            quadro(dt, agora) {
                if (!ritmo(dt)) return;
                const t = agora / 1000, g = audio.grave;
                for (const c of camadas) {
                    const onda = Math.sin(t * .7 + c.fase);
                    c.img.style.transform =
                        c.nome === 'gato' ? `translateY(${Math.sin(t * .6) * 14 - g * 16}px) rotate(${Math.sin(t * .43) * 1.6}deg)`
                        : c.nome === 'corrente' ? `rotate(${Math.sin(t * .5) * 1.5 - g * 3}deg)`
                        : `translate(${c.dx * g * 46 + onda * 5}px, ${c.dy * g * 46 + Math.cos(t * .8 + c.fase) * 7}px) rotate(${onda * 9 + g * 24 * c.dx}deg)`;
                }
            },
        };
    },
    ferramentas: d => [botaoTrocarImagem(d)],
});
