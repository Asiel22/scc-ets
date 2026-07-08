/** Backend Cloud Run (producción). Sin localhost en build de producción. */
const DEFAULT_API_URL =
  'https://scc-backend-878420104051.us-central1.run.app/api';

const configured = import.meta.env.VITE_API_URL?.trim();

export const API_URL = (configured || DEFAULT_API_URL).replace(/\/$/, '');
