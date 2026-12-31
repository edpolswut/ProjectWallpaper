/* Tempo de agora, do open-meteo. O lugar também serve à lua. */
const lugar = { latitude: -25.4284, longitude: -49.2733, nome: '' };

const CLIMAS = [
    [[0], 'sol', 'Céu limpo'], [[1], 'solnuvem', 'Quase limpo'], [[2], 'solnuvem', 'Parcialmente nublado'], [[3], 'nuvem', 'Nublado'],
    [[45, 48], 'neblina', 'Neblina'], [[51, 53, 55, 56, 57], 'chuva', 'Garoa'], [[61, 66], 'chuva', 'Chuva leve'],
    [[63], 'chuva', 'Chuva'], [[65, 67], 'chuva', 'Chuva forte'], [[71, 73, 75, 77, 85, 86], 'neve', 'Neve'],
    [[80, 81], 'chuva', 'Pancadas de chuva'], [[82], 'chuva', 'Temporal'], [[95, 96, 99], 'raio', 'Trovoada'],
];

const graus = v => `${Math.round(v)}°`;
const casas = (v, n = 1) => v.toFixed(n).replace('.', ',').replace(/,0+$/, '');
const ROSA = ['norte', 'nordeste', 'leste', 'sudeste', 'sul', 'sudoeste', 'oeste', 'noroeste'];
/* Cada dado: nome no painel e texto na tela, a partir da resposta { current, daily, elevation }. */
const DADOS_CLIMA = {
    umidade: ['Umidade', r => `umidade ${r.current.relative_humidity_2m}%`],
    vento: ['Vento', r => `vento ${Math.round(r.current.wind_speed_10m)} km/h`],
    sensacao: ['Sensação', r => `sensação ${graus(r.current.apparent_temperature)}`],
    orvalho: ['Ponto de orvalho', r => `orvalho ${graus(r.current.dew_point_2m)}`],
    direcao: ['Direção do vento', r => `vento de ${ROSA[Math.round(r.current.wind_direction_10m / 45) % 8]}`],
    rajadas: ['Rajadas', r => `rajadas ${Math.round(r.current.wind_gusts_10m)} km/h`],
    precipitacao: ['Precipitação', r => `precipitação ${casas(r.current.precipitation)} mm`],
    chuva: ['Chuva', r => `chuva ${casas(r.current.rain)} mm`],
    pancadas: ['Pancadas', r => `pancadas ${casas(r.current.showers)} mm`],
    neve: ['Neve', r => `neve ${casas(r.current.snowfall)} cm`],
    nuvens: ['Nuvens', r => `nuvens ${r.current.cloud_cover}%`],
    pressao: ['Pressão ao nível do mar', r => `pressão ${Math.round(r.current.pressure_msl)} hPa`],
    pressao_local: ['Pressão local', r => `pressão local ${Math.round(r.current.surface_pressure)} hPa`],
    visibilidade: ['Visibilidade', r => `visibilidade ${Math.round(r.current.visibility / 1000)} km`],
    uv: ['Índice UV', r => `UV ${casas(r.current.uv_index)}`],
    radiacao: ['Radiação solar', r => `radiação ${Math.round(r.current.shortwave_radiation)} W/m²`],
    periodo: ['Dia ou noite', r => r.current.is_day ? 'dia' : 'noite'],
    nascer: ['Nascer do sol', r => `sol nasce ${r.daily.sunrise[0].slice(11)}`],
    por: ['Pôr do sol', r => `sol se põe ${r.daily.sunset[0].slice(11)}`],
    altitude: ['Altitude', r => `altitude ${Math.round(r.elevation)} m`],
    cidade: ['Cidade', () => lugar.nome],
};
const CAMPOS_AGORA = ['temperature_2m', 'relative_humidity_2m', 'weather_code', 'wind_speed_10m', 'apparent_temperature', 'dew_point_2m',
    'is_day', 'precipitation', 'rain', 'showers', 'snowfall', 'cloud_cover', 'pressure_msl', 'surface_pressure', 'wind_direction_10m',
    'wind_gusts_10m', 'visibility', 'uv_index', 'shortwave_radiation'];

/* Um dado que faltar na resposta some da linha em vez de derrubar as outras. */
function textoClima(id) {
    try { return tempoAgora && DADOS_CLIMA[id][1](tempoAgora) || ''; } catch { return ''; }
}

let tempoAgora = null, climaAgendado, cidadeAgendada;
async function buscarClima() {
    clearTimeout(climaAgendado);
    let proxima = 30 * 60000;
    try {
        const r = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${lugar.latitude}&longitude=${lugar.longitude}&timezone=auto&forecast_days=1&daily=sunrise,sunset&current=${CAMPOS_AGORA}`);
        if (!r.ok) throw new Error(r.status);
        const { current, daily, elevation } = await r.json();
        tempoAgora = { current, daily, elevation };
        local.gravar('wallpaper.clima', { quando: Date.now(), dados: tempoAgora });
        emitir('clima');
    } catch { proxima = 20000; }
    clearTimeout(climaAgendado);
    climaAgendado = setTimeout(buscarClima, proxima);
}

/* Aceita "Curitiba", "Curitiba, Paraná" ou coordenadas "-25.43, -49.27". */
async function definirCidade(texto) {
    texto = texto.trim();
    if (!texto) return;
    clearTimeout(cidadeAgendada);
    const coordenadas = texto.match(/^(-?\d+(?:\.\d+)?)\s*[,;]\s*(-?\d+(?:\.\d+)?)$/);
    let achado = coordenadas ? { latitude: +coordenadas[1], longitude: +coordenadas[2], name: '' } : null;
    const guardado = local.ler('wallpaper.cidade');
    if (!achado && guardado?.texto === texto && guardado.name) achado = guardado;
    if (!achado) {
        const [nome, ...resto] = texto.split(',').map(t => t.trim());
        const simples = t => (t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
        try {
            const r = await fetch(`https://geocoding-api.open-meteo.com/v1/search?count=20&language=pt&name=${encodeURIComponent(nome)}`);
            const { results = [] } = await r.json();
            const regiao = simples(resto.join(' '));
            achado = results.find(c => regiao && [c.admin1, c.country, c.country_code].some(v => simples(v) === regiao)) || results[0];
        } catch {
            cidadeAgendada = setTimeout(() => definirCidade(texto), 20000);
            return;
        }
        if (!achado) return avisar(`Não encontrei a cidade "${texto}"`);
        const { latitude, longitude, name } = achado;
        local.gravar('wallpaper.cidade', { texto, latitude, longitude, name });
    }
    const mudou = achado.latitude !== lugar.latitude || achado.longitude !== lugar.longitude;
    Object.assign(lugar, { latitude: achado.latitude, longitude: achado.longitude, nome: achado.name });
    emitir('clima');
    if (mudou) { emitir('lugar'); buscarClima(); }
}

componente('clima', {
    nome: 'Clima', icone: 'solnuvem', classe: 'linha',
    padrao: { dados: ['umidade', 'vento'] },
    css: `.temperatura { font: 600 3.6em/1 Bahnschrift, sans-serif; font-stretch: 80%; }`,
    iniciar() {
        const guardado = local.ler('wallpaper.clima');
        if (guardado?.dados && Date.now() - guardado.quando < 6 * 36e5) tempoAgora = guardado.dados;
        buscarClima();
    },
    montar(el, id) {
        el.innerHTML = '<div class="figura"></div><div class="temperatura">--°</div><div><strong>Buscando o clima</strong><small></small></div>';
        const pintar = () => {
            if (!tempoAgora) return;
            const agora = tempoAgora.current;
            const [, icone, nome] = CLIMAS.find(([codigos]) => codigos.includes(agora.weather_code)) || [0, 'nuvem', 'Tempo indefinido'];
            $('.figura', el).innerHTML = svg(icone);
            $('.temperatura', el).textContent = graus(agora.temperature_2m);
            $('strong', el).textContent = nome;
            const textos = dadosDe(id).dados.map(textoClima).filter(Boolean);
            const linhas = [];   // até três dados por linha
            while (textos.length) { const l = textos.splice(0, 3).join(', '); linhas.push(l[0].toUpperCase() + l.slice(1)); }
            $('small', el).replaceChildren(...linhas.map(l => criar('div', '', l)));
        };
        return { clima: pintar, atualizar: pintar };
    },
    ferramentas: (d, alterar) => [botao('editar', 'Dados', () => alternarPainel('Dados do clima', () => abrirEscolha('Dados do clima',
        Object.entries(DADOS_CLIMA).map(([id, [nome]]) => ({ id, nome, valor: textoClima(id).replace(/^.*? (?=[\d-])/, '') })),
        () => dadosDe(d.id).dados, id => alterar(x => { x.dados = comOuSem(x.dados, id); }))), 'largo')],
    propriedades(p) { if (p.cidade) definirCidade(p.cidade.value); },
});
