import { waitUntil } from '@vercel/functions';
import { NUVEM } from '../ambiente.ts';

/** Continua um trabalho depois de responder. Na nuvem, avisa a Vercel para não encerrar antes do fim. */
export function depoisDaResposta(f: () => Promise<void>): void {
  // Espera o pedido atual terminar, para não herdar a transação dele.
  const p = new Promise<void>((ok) => setTimeout(ok, 0)).then(f).catch((e: Error) => console.error('Trabalho em segundo plano:', e.message));
  if (NUVEM) waitUntil(p);
}
