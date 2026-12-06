// Per-request facts that deep code (stock moves) needs without passing the request down: the godowns this user may use.
import { AsyncLocalStorage } from 'node:async_hooks';
export type Scope = { godowns?: string[] | null };
export const scope = new AsyncLocalStorage<Scope>();
