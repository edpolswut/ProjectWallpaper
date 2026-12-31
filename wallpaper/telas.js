/* O mesmo wallpaper serve a qualquer monitor: em pé ou deitado, ele escolhe um formato e se adapta à proporção.
   Posições em pixels do tamanho base de cada formato. */
const FORMATOS_DE_TELA = {
    principal: {
        id: 'principal', largura: 2560, altura: 1440, margem: 80,
        variaveis: { '--painel-largura': '920px', '--barra-base': '76px' },
        padrao: [
            { id: 'visual', tipo: 'visual', x: 1651, y: 955, s: 1, r: 315 },
            { id: 'relogio', tipo: 'relogio', x: 80, y: 88, s: 1.6 },
            { id: 'clima', tipo: 'clima', x: 80, y: 552, s: 1.25 },
            { id: 'lua', tipo: 'lua', x: 640, y: 552, s: 1.25 },
            { id: 'musica', tipo: 'musica', x: 1920, y: 1250, s: 1.25 },
            { id: 'barra', tipo: 'barra', x: 2230, y: 72, s: 1 },
            { id: 'doca-1', tipo: 'doca', x: 80, y: 720, s: 1.2, cols: 8, apps: [] },
            { id: 'painel-1', tipo: 'medidores', x: 80, y: 1290, s: 1.25 },
        ],
    },
    vertical: {
        id: 'vertical', largura: 1080, altura: 1920, margem: 64,
        variaveis: { '--painel-largura': '960px', '--barra-base': '160px', '--fundo': '#1b2f36' },
        padrao: [
            { id: 'linhas', tipo: 'linhas', x: 0, y: 0, s: 1 },
            { id: 'gato', tipo: 'gato', x: 0, y: 400, s: 1.15 },
            { id: 'relogio', tipo: 'relogio', x: 64, y: 88, s: 1, tamanhoHora: 28.5, tamanhoData: 2.4, folga: .9 },
            { id: 'clima', tipo: 'clima', x: 64, y: 1776, s: 1 },
            { id: 'lua', tipo: 'lua', x: 720, y: 1776, s: 1 },
            { id: 'musica', tipo: 'musica', x: 560, y: 1580, s: 1 },
            { id: 'barra', tipo: 'barra', x: 752, y: 1690, s: 1 },
            { id: 'painel-1', tipo: 'medidores', x: 937, y: 88, s: .62, formato: 'redondo', cols: 1 },
        ],
    },
};

/* Quem está na metade direita ou de baixo mantém a distância até aquela borda. */
function adaptarPosicoes(componentes, de, para) {
    const dx = para.largura - de.largura, dy = para.altura - de.altura;
    return componentes.map(d => ({ ...d, x: d.x > de.largura / 2 ? d.x + dx : d.x, y: d.y > de.altura / 2 ? d.y + dy : d.y }));
}

window.TELA = (() => {
    const w = innerWidth || screen.width, h = innerHeight || screen.height;
    const base = FORMATOS_DE_TELA[h > w ? 'vertical' : 'principal'];
    // O lado menor é fixo; o outro acompanha a proporção do monitor.
    const tamanho = h > w ? { largura: base.largura, altura: Math.round(base.largura * h / w) }
        : { largura: Math.round(base.altura * w / h), altura: base.altura };
    return { ...base, ...tamanho, base: { largura: base.largura, altura: base.altura }, padrao: adaptarPosicoes(base.padrao, base, tamanho) };
})();

/* Cada formato tem quatro layouts, para dois monitores iguais não dividirem o mesmo.
   O número escolhido fica no armazenamento, que o Wallpaper Engine separa por monitor. */
const LAYOUTS = 4;
TELA.formato = TELA.id;
function usarLayout(numero) {
    TELA.numero = numero >= 1 && numero <= LAYOUTS ? numero : 1;
    TELA.id = TELA.numero === 1 ? TELA.formato : `${TELA.formato}-${TELA.numero}`;
    TELA.mostraTodos = TELA.id === 'principal';   // nele, todo atalho cadastrado aparece em alguma doca
}
usarLayout(Number(localStorage.getItem('wallpaper.tela')) || 1);
