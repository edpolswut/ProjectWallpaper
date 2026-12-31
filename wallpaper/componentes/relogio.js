componente('relogio', {
    cores: { minutos: 'Minutos' },
    nome: 'Relógio', icone: 'relogio',
    padrao: { tamanhoHora: 15, tamanhoData: 2, folga: .75 },   // em relação ao tamanho do componente
    css: `
.relogio { font-family: Bahnschrift, 'Segoe UI Variable Display', sans-serif; }
.hora { display: flex; line-height: .82; font-weight: 600; font-stretch: 75%; letter-spacing: -.02em; margin-left: -.03em; font-variant-numeric: tabular-nums; }
.minuto { color: var(--minutos); font-weight: 300; margin-left: .1em; }
.data { font: 500 2em/1.2 'Segoe UI Variable Display', 'Segoe UI', sans-serif; color: var(--detalhes); }
.data::first-letter { text-transform: uppercase; }`,
    montar(el) {
        el.innerHTML = '<div class="hora"><span></span><span class="minuto"></span></div><div class="data"></div>';
        const [hora, minuto] = $$('span', el), data = $('.data', el), dois = n => String(n).padStart(2, '0');
        const pintar = agora => {
            hora.textContent = dois(agora.getHours());
            minuto.textContent = dois(agora.getMinutes());
            data.textContent = agora.toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' });
        };
        pintar(new Date());
        return {
            minuto: pintar,
            atualizar(d) {
                $('.hora', el).style.fontSize = `${d.tamanhoHora}em`;
                data.style.fontSize = `${d.tamanhoData}em`;
                data.style.marginTop = `${d.folga}em`;
            },
        };
    },
});
