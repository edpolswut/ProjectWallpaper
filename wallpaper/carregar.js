/* Um componente novo é um arquivo em componentes/ e uma linha aqui. Veja componentes/_modelo.js. */
const COMPONENTES = [
    'linhas', 'visual', 'gato', 'relogio', 'clima', 'lua', 'musica', 'doca', 'medidores', 'volume', 'notas', 'imagem',
];
for (const arquivo of ['telas', 'config.local', 'gato/camadas', 'nucleo', ...COMPONENTES.map(nome => `componentes/${nome}`)]) {
    document.write(`<script src="${arquivo}.js"><\/script>`);
}
document.write('<script>iniciar()<\/script>');
