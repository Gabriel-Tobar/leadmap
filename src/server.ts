import { HOST, PORTA } from './ambiente.ts';
import { criarApp } from './app.ts';
import { fecharBanco } from './dados/banco.ts';

const app = await criarApp();
const fechar = async () => { app.server.closeAllConnections(); await app.close(); await fecharBanco(); process.exit(0); };
process.on('SIGINT', fechar);
process.on('SIGTERM', fechar);
await app.listen({ host: HOST, port: PORTA });
console.log(`LeadMap em http://127.0.0.1:${PORTA}`);
