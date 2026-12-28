import type { IncomingMessage, ServerResponse } from 'node:http';
import { criarApp } from './app.ts';

const app = await criarApp();
await app.ready();
export default (req: IncomingMessage, res: ServerResponse): void => { app.server.emit('request', req, res); };
