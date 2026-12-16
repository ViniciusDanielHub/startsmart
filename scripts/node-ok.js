// Sai com código 0 se este Node.js serve para o projeto (22.9 ou mais novo).
const [maior, menor] = process.versions.node.split('.').map(Number);
process.exit(maior > 22 || (maior === 22 && menor >= 9) ? 0 : 1);
