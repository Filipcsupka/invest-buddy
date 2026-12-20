export class RateLimitLockout extends Error {}
export const ALLOWED_HOSTS: readonly string[] = ["www.sec.gov", "data.sec.gov", "www.globenewswire.com", "www.prnewswire.com", "api.stlouisfed.org"];
export type Fetcher = (url: string, init?: RequestInit) => Promise<Response>;

let nextSecRequest = 0;
let queue = Promise.resolve();
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export async function secSlot(now = () => Date.now(), wait = sleep): Promise<void> {
  const turn = queue.then(async () => {
    const delay = Math.max(0, nextSecRequest - now());
    if (delay) await wait(delay);
    nextSecRequest = now() + 250;
  });
  queue = turn.catch(() => {});
  await turn;
}

export function resetSecLimiter() { nextSecRequest = 0; queue = Promise.resolve(); }

export function assertAllowedUrl(target: URL, kind = "URL", hosts: readonly string[] = ALLOWED_HOSTS): void {
  const shown = `${target.origin}${target.pathname}`;
  if (target.protocol !== "https:") throw new Error(`Insecure ${kind}: ${shown}`);
  if (target.username || target.password || (target.port && target.port !== "443")) throw new Error(`Disallowed ${kind} (port or credentials): ${shown}`);
  if (!hosts.includes(target.hostname.toLowerCase())) throw new Error(`Disallowed host in ${kind}: ${target.hostname}`);
}
