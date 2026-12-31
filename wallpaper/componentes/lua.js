const FASES = ['Lua nova', 'Lua crescente', 'Quarto crescente', 'Crescente gibosa', 'Lua cheia', 'Minguante gibosa', 'Quarto minguante', 'Lua minguante'];

componente('lua', {
    cores: { lua: 'Lua' },
    nome: 'Lua', icone: 'lua', classe: 'linha',
    css: `
.lua svg { width: 3.2em; height: 3.2em; stroke: none; }
.lua circle { fill: var(--trilho); }
.lua .luz { fill: var(--lua); }`,
    montar(el) {
        el.innerHTML = '<div class="figura"><svg viewBox="-10 -10 20 20"><circle r="10"/><path class="luz"/></svg></div><div><strong></strong><small></small></div>';
        const pintar = agora => {
            const ciclo = 29.530588853;
            const fase = (((agora - Date.UTC(2000, 0, 6, 18, 14)) / 864e5 / ciclo) % 1 + 1) % 1;
            const rx = Math.abs(Math.cos(2 * Math.PI * fase)) * 10;
            // No hemisfério sul a lua crescente é iluminada pela esquerda.
            const esquerda = (fase < .5) === (lugar.latitude < 0);
            const gibosa = fase > .25 && fase < .75;
            $('.luz', el).setAttribute('d', `M0-10A10 10 0 0 ${esquerda ? 0 : 1} 0 10A${rx} 10 0 0 ${esquerda !== gibosa ? 1 : 0} 0-10`);
            $('strong', el).textContent = FASES[Math.round(fase * 8) % 8];
            $('small', el).textContent = `${Math.round((1 - Math.cos(2 * Math.PI * fase)) * 50)}% iluminada`;
        };
        pintar(new Date());
        return { minuto: pintar, lugar: () => pintar(new Date()) };
    },
});
