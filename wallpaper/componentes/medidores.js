/* Uso do PC: painéis de medidores em linha, redondos ou em pé. */
const gb = bytes => bytes / 2 ** 30;
const virgula = (v, n = 1) => v.toFixed(n).replace('.', ',');
const parte = (v, total) => total ? 100 * v / total : null;
const tamanhoDisco = bytes => gb(bytes) >= 1000 ? `${virgula(gb(bytes) / 1024)} TB` : `${Math.round(gb(bytes))} GB`;
/* Só mostra o medidor quando a máquina informa o dado. */
const se = (v, montar) => v === null || v === undefined ? null : montar(v);
const clock = (campo, maximo) => r => se(r.gpu?.[campo], v => [parte(v, r.gpu[maximo]), virgula(v / 1000, 2), ' GHz', r.gpu[maximo] ? `de ${virgula(r.gpu[maximo] / 1000, 2)}` : '']);
const transferencia = campo => r => se(r.pcie?.[campo], v => [null, Math.round(v / 1024), ' MB/s', 'PCIe']);

/* ler(r, outros) devolve [porcentagem ou null, número, unidade, segunda leitura do formato redondo].
   alerta: muda de cor ao passar do limite das propriedades. */
const MEDIDORES = {
    cpu: { nome: 'CPU', alerta: true, ler: (r, outros) => [r.cpu, r.cpu, '%', outros.includes('memoria') ? '' : `RAM ${r.ram.uso}%`] },
    cpu_graus: { nome: 'Temp. CPU', opcao: 'Temperatura da CPU', falta: 'Temperatura da CPU (abra o HWiNFO)', alerta: true, ler: r => se(r.cpu_graus, v => [v, v, '°', 'CPU']) },
    memoria: { nome: 'Memória', alerta: true, ler: r => [r.ram.uso, r.ram.uso, '%', `${Math.round(gb(r.ram.usada))} de ${Math.round(gb(r.ram.total))} GB`] },
    paginacao: { nome: 'Virtual', opcao: 'Memória virtual', alerta: true, ler: r => { const v = Math.round(parte(r.paginacao.usada, r.paginacao.total)); return [v, v, '%', `${Math.round(gb(r.paginacao.usada))} de ${Math.round(gb(r.paginacao.total))} GB`]; } },
    gpu: { nome: 'GPU', alerta: true, ler: (r, outros) => r.gpu && [r.gpu.uso, r.gpu.uso, '%', outros.includes('temperatura') ? '' : `${r.gpu.graus}°`] },
    vram: { nome: 'Vídeo', opcao: 'Memória de vídeo', alerta: true, ler: r => r.gpu && [parte(r.gpu.memoria_usada, r.gpu.memoria_total), virgula(gb(r.gpu.memoria_usada)), ' GB', `de ${Math.round(gb(r.gpu.memoria_total))} GB`] },
    temperatura: { nome: 'Temp.', opcao: 'Temperatura da GPU', alerta: true, ler: r => r.gpu && [r.gpu.graus, r.gpu.graus, '°', 'GPU'] },
    potencia: { nome: 'Energia', opcao: 'Energia da GPU', ler: r => se(r.gpu?.miliwatts, v => [parte(v, r.gpu.limite_miliwatts), Math.round(v / 1000), ' W', r.gpu.limite_miliwatts ? `de ${Math.round(r.gpu.limite_miliwatts / 1000)} W` : '']) },
    ventoinha: { nome: 'Ventoinha', opcao: 'Ventoinha da GPU', ler: r => se(r.gpu?.ventoinha, v => [v, v, '%', 'GPU']) },
    clock: { nome: 'Clock', opcao: 'Clock da GPU', ler: clock('mhz', 'mhz_max') },
    clock_memoria: { nome: 'Clock mem.', opcao: 'Clock da memória de vídeo', ler: clock('mhz_memoria', 'mhz_memoria_max') },
    clock_video: { nome: 'Clock vídeo', opcao: 'Clock do motor de vídeo', ler: clock('mhz_video', 'mhz_video_max') },
    controlador: { nome: 'Barramento', opcao: 'Uso do barramento de vídeo', ler: r => se(r.gpu?.controlador, v => [v, v, '%', 'GPU']) },
    codificador: { nome: 'Codificar', opcao: 'Codificação de vídeo', ler: r => se(r.gpu?.codificador, v => [v, v, '%', 'GPU']) },
    decodificador: { nome: 'Decodificar', opcao: 'Decodificação de vídeo', ler: r => se(r.gpu?.decodificador, v => [v, v, '%', 'GPU']) },
    estado: { nome: 'Estado', opcao: 'Estado de energia da GPU', ler: r => se(r.gpu?.estado, v => [null, `P${v}`, '', 'GPU']) },
    pcie_envio: { nome: 'Envio', opcao: 'PCIe: envio da GPU', pcie: true, ler: transferencia('envio') },
    pcie_recepcao: { nome: 'Recepção', opcao: 'PCIe: recepção da GPU', pcie: true, ler: transferencia('recepcao') },
    processos: { nome: 'Processos', ler: r => se(r.sistema?.processos, v => [null, v, '', 'abertos']) },
    threads: { nome: 'Threads', ler: r => se(r.sistema?.threads, v => [null, v.toLocaleString('pt-BR'), '', 'abertas']) },
    alcas: { nome: 'Handles', ler: r => se(r.sistema?.alcas, v => [null, Math.round(v / 1000), ' mil', 'abertos']) },
    cache: { nome: 'Cache', opcao: 'Cache do sistema', ler: r => se(r.sistema?.cache, v => [parte(v, r.ram.total), virgula(gb(v)), ' GB', 'sistema']) },
    ligado: { nome: 'Ligado', opcao: 'Tempo ligado', ler: r => se(r.sistema?.ligado, v => [null, `${Math.floor(v / 3600)}:${String(Math.floor(v / 60) % 60).padStart(2, '0')}`, ' h', '']) },
    bateria: { nome: 'Bateria', ler: r => r.bateria && [r.bateria.carga, r.bateria.carga, '%', r.bateria.tomada ? 'na tomada' : ''] },
};
/* Os discos dependem da máquina: disco_C, disco_D… */
function medidor(id) {
    if (!id.startsWith('disco_')) return MEDIDORES[id];
    const letra = id.slice(6);
    return { nome: `Disco ${letra}`, alerta: true, ler: r => se(r.discos?.[letra], d => { const v = Math.round(parte(d.usado, d.total)); return [v, v, '%', `de ${tamanhoDisco(d.total)}`]; }) };
}

const FORMATOS = { linha: ['Em linha', 'menos'], redondo: ['Redondo', 'medidor'], pe: ['Em pé', 'barras'] };
const medicao = { ultima: null, intervalo: 2, alerta: 90, agendada: 0, tudo: false };
const ARCO = classe => `<circle class="${classe}" cx="50" cy="50" r="36" pathLength="360" transform="rotate(135 50 50)"/>`;

async function medirRecursos() {
    clearTimeout(medicao.agendada);
    const usados = doTipo('medidores').flatMap(d => d.medidores);
    if (usados.length || medicao.tudo) {
        const pcie = medicao.tudo || usados.some(id => medidor(id)?.pcie);
        try {
            medicao.ultima = DEMO ? { cpu: 23, ram: { uso: 46, usada: 15 * 2 ** 30, total: 32 * 2 ** 30 }, paginacao: { usada: 20 * 2 ** 30, total: 40 * 2 ** 30 }, gpu: { uso: 16, graus: 53, memoria_usada: 2.1 * 2 ** 30, memoria_total: 6 * 2 ** 30 } }
                : await pedir('GET', pcie ? '/recursos?pcie=1' : '/recursos');
        } catch { medicao.ultima = null; /* a API volta sozinha; até lá, traços */ }
        emitir('recursos');
    }
    clearTimeout(medicao.agendada);
    medicao.agendada = setTimeout(medirRecursos, medicao.intervalo * 1000);
}

/* Quem estava numa fila só continua numa fila só quando entra ou sai um medidor. */
function definirMedidores(d, lista) {
    const filaUnica = d.cols > 1 && d.cols >= d.medidores.length;
    d.medidores = lista;
    d.cols = Math.max(1, filaUnica ? lista.length : Math.min(d.cols, lista.length));
}

async function escolherMedidores(d, alterar) {
    medicao.tudo = true;   // inclui os dados que só são lidos quando alguém mostra
    await medirRecursos();
    medicao.tudo = false;
    const r = medicao.ultima, ids = [...Object.keys(MEDIDORES), ...Object.keys(r?.discos || {}).map(letra => `disco_${letra}`)];
    const opcoes = ids.map(id => ({ id, m: medidor(id), v: r && medidor(id).ler(r, []) }))
        .filter(o => !r || o.v || o.m.falta || dadosDe(d.id).medidores.includes(o.id))
        .map(({ id, m, v }) => ({ id, nome: r && !v && m.falta || m.opcao || m.nome, valor: v && v[1] + v[2] }));
    abrirEscolha('Escolher medidores', opcoes, () => dadosDe(d.id).medidores,
        id => alterar(x => definirMedidores(x, comOuSem(x.medidores, id))));
}

function desenharMedidor(id, d) {
    const el = criar('div', `medidor em-${d.formato}`), valor = criar('strong'), grafico = criar('div', 'grafico');
    el.dataset.peca = id;
    valor.append(criar('span', 'numero', '--'), criar('span', 'unidade'));
    if (d.formato === 'redondo') grafico.innerHTML = `<svg viewBox="0 0 100 100" aria-hidden="true">${ARCO('fundo')}${ARCO('nivel')}</svg>`;
    else grafico.append(criar('div', 'nivel'));
    const tirar = botao('fechar', '', () => mudar(() => {
        const atual = dadosDe(d.id);
        definirMedidores(atual, atual.medidores.filter(m => m !== id));
    }), 'tirar');
    tirar.title = 'Tirar';
    el.append(grafico, criar('span', 'titulo', medidor(id).nome), valor, criar('small'), tirar);
    return el;
}

componente('medidores', {
    nome: 'Uso do PC', icone: 'medidor', varios: true,
    padrao: { formato: 'linha', cols: 5, medidores: ['cpu', 'memoria', 'gpu', 'vram', 'temperatura'] },
    css: `
/* --nivel vai de 0 a 1 em cada medidor */
.medidores { display: grid; gap: 1.75em; z-index: 3; }
.medidores.juntos { gap: 1.25em; }
.editando .medidores { min-width: 6em; min-height: 3em; }
.editando .medidores::before { content: 'Arraste o painel'; }
.medidor { position: relative; display: grid; color: var(--secundario); }
.medidor.sumido { display: none; }
.medidor strong { color: var(--texto); font: 600 1.7em/1.1 Bahnschrift, sans-serif; font-stretch: 80%; font-variant-numeric: tabular-nums; }
.medidor .unidade { white-space: pre; }
.medidor .titulo { font-size: 1.0625em; }
.medidor small { display: none; }
.medidor .grafico { overflow: hidden; background: var(--trilho); }
.medidor .nivel { background: var(--detalhes); transition: transform .6s, stroke-dashoffset .6s; }
.medidor.alto .nivel { background: var(--destaque); }

.em-linha { min-width: 7.5em; grid-template-columns: 1fr auto; column-gap: .6em; align-items: baseline; }
.em-linha .grafico { grid-area: 2 / 1 / 3 / 3; height: 3px; margin-top: .6em; border-radius: 2px; }
.em-linha .nivel { height: 100%; transform: scaleX(var(--nivel)); transform-origin: 0 0; }

.em-pe { min-width: 5em; justify-items: center; gap: .5em; }
.em-pe strong { order: -1; }
.em-pe .grafico { width: 1.1em; height: 9em; border-radius: .55em; }
.em-pe .nivel { height: 100%; border-radius: .55em; transform: translateY(calc((1 - var(--nivel)) * 100%)); }

.em-redondo { width: 11em; height: 11em; place-content: center; justify-items: center; }
.em-redondo .grafico { position: absolute; inset: 0; background: none; }
.em-redondo svg { display: block; width: 100%; height: 100%; }
.em-redondo circle { stroke-width: 4.7; stroke-dasharray: 270 360; }
.em-redondo .fundo { stroke: var(--trilho); }
.em-redondo .nivel { stroke: var(--detalhes); stroke-dashoffset: calc(270 - var(--nivel) * 270); }
.em-redondo.alto .nivel { stroke: var(--destaque); }
.em-redondo strong { font-size: 3em; line-height: 1; }
.em-redondo.longo strong { font-size: 2.3em; line-height: 1.3; }
.em-redondo .unidade { font-size: .45em; font-weight: 400; color: var(--secundario); }
.em-redondo small { display: block; min-height: 1.35em; font-size: .9375em; }`,
    iniciar: medirRecursos,
    montar(el, id) {
        const pintar = () => {
            const r = medicao.ultima, { medidores } = dadosDe(id);
            for (const peca of $$('[data-peca]', el)) {
                const m = medidor(peca.dataset.peca), valor = r && m.ler(r, medidores);
                peca.classList.toggle('sumido', !!r && !valor && !m.falta);
                peca.classList.toggle('alto', !!(valor && m.alerta && valor[0] >= medicao.alerta));
                peca.classList.toggle('longo', !!valor && String(valor[1]).length > 3);
                $('.numero', peca).textContent = valor ? valor[1] : '--';
                $('.unidade', peca).textContent = valor ? valor[2] : '';
                $('small', peca).textContent = valor ? valor[3] : '';
                peca.style.setProperty('--nivel', valor ? Math.max(0, Math.min(1, (valor[0] || 0) / 100)) : 0);
            }
        };
        return {
            recursos: pintar,
            atualizar(d) {
                $$('[data-peca]', el).forEach(x => x.remove());
                el.classList.toggle('juntos', d.formato === 'redondo');
                el.style.gridTemplateColumns = `repeat(${d.cols}, auto)`;
                el.prepend(...d.medidores.filter(medidor).map(m => desenharMedidor(m, d)));
                pintar();
            },
        };
    },
    ferramentas: (d, alterar) => [
        botao(FORMATOS[d.formato][1], FORMATOS[d.formato][0], () => alterar(x => {
            const nomes = Object.keys(FORMATOS);
            x.formato = nomes[(nomes.indexOf(x.formato) + 1) % nomes.length];
        }), 'largo'),
        botao('editar', 'Medidores', () => alternarPainel('Escolher medidores', () => escolherMedidores(d, alterar)), 'largo'),
        ...ferramentasDeColunas(d, Math.max(1, d.medidores.length), alterar),
    ],
    adicionar: () => adicionar('medidores', { formato: 'redondo', cols: 3, medidores: ['cpu', 'memoria', 'gpu'] }),
    soltarPecas: definirMedidores,
    propriedades(p) {
        if (p.medir_intervalo) medicao.intervalo = p.medir_intervalo.value;
        if (p.medir_alerta) { medicao.alerta = p.medir_alerta.value; emitir('recursos'); }
    },
});
