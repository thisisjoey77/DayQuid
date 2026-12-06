import { clientAuth } from "./firebase";

const BASE = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";

export type User = {
  id: number;
  username: string;
  email: string | null;
  first_name: string | null;
  last_name: string | null;
  created_at: string;
  needs_profile_setup?: boolean;
};

export class ApiError extends Error {
  constructor(message: string, public status: number) {
    super(message);
  }
}

export async function api<T = void>(
  path: string,
  opts: { uid: string; method?: string; body?: unknown },
): Promise<T> {
  const auth = clientAuth();
  const user = auth.currentUser;
  if (!user || user.uid !== opts.uid) throw new ApiError("Sign in again", 401);
  const body = opts.body === undefined ? undefined : JSON.stringify(opts.body);
  async function send(token: string) {
    if (auth.currentUser !== user) throw new ApiError("Account changed", 401);
    try {
      return await fetch(BASE + path, {
        method: opts.method ?? (body ? "POST" : "GET"),
        headers: {
          ...(body ? { "Content-Type": "application/json" } : {}),
          Authorization: `Bearer ${token}`,
        },
        body,
      });
    } catch {
      throw new ApiError("Cannot reach the server", 0);
    }
  }
  let res = await send(await user.getIdToken());
  if (res.status === 401) res = await send(await user.getIdToken(true));
  if (res.status === 204) return undefined as T;
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    const d = data?.detail;
    const msg = typeof d === "string" ? d : Array.isArray(d) ? d[0]?.msg?.replace(/^Value error, /, "") : "Request failed";
    throw new ApiError(msg ?? "Request failed", res.status);
  }
  return data as T;
}
