import type { Data } from "./store";
import { api } from "./api";

export interface LedgerRepository {
  load(userId: string, token: string): Promise<Data | null>;
  save(userId: string, token: string, data: Data): Promise<void>;
}

const key = (userId: string) => `account-site:v1:${userId}`;
let saveQueue: Promise<void> = Promise.resolve();
const sameIds = (a: string[], b: unknown) =>
  Array.isArray(b) && a.length === b.length && a.every((id, index) => id === b[index]);

export const repository: LedgerRepository = {
  async load(userId, token) {
    const remote = await api<Data | null>("/me/calendar", { token });
    if (remote) {
      if (!Array.isArray(remote.subscriptions)) {
        throw new Error("The server does not support subscriptions. Update the server and retry.");
      }
      if (
        !Array.isArray(remote.context) ||
        !Array.isArray(remote.entries) ||
        remote.entries.some((entry) => !Array.isArray(entry.context)) ||
        remote.subscriptions.some((subscription) =>
          typeof subscription.general !== "string" || !Array.isArray(subscription.context),
        )
      ) {
        throw new Error("The server does not support context tags. Update the server and retry.");
      }
      return remote;
    }

    const raw = localStorage.getItem(key(userId));
    return raw ? (JSON.parse(raw) as Data) : null;
  },
  async save(userId, token, data) {
    const saveRequest = async () => {
      const saved = await api<Data | null>("/me/calendar", { method: "PUT", body: data, token });
      if (
        !Array.isArray(saved?.subscriptions) ||
        saved.subscriptions.length !== data.subscriptions.length ||
        !data.subscriptions.every((subscription, index) => {
          const result = saved.subscriptions[index];
          return (
            result?.id === subscription.id &&
            result.general === subscription.general &&
            result.specific === subscription.specific &&
            sameIds(subscription.context, result.context) &&
            result.endsOn === subscription.endsOn &&
            Array.isArray(result.plans) &&
            result.plans.length === subscription.plans.length &&
            subscription.plans.every((plan, planIndex) => {
              const savedPlan = result.plans[planIndex];
              return (
                savedPlan?.id === plan.id &&
                savedPlan.startsOn === plan.startsOn &&
                savedPlan.amount === plan.amount &&
                savedPlan.cadence === plan.cadence
              );
            })
          );
        })
      ) {
        throw new Error("The server did not confirm the subscriptions. Update the server and retry.");
      }
      if (
        !Array.isArray(saved.context) ||
        saved.context.length !== data.context.length ||
        !data.context.every((tag, index) => {
          const result = saved.context[index];
          return result?.id === tag.id && result.name === tag.name && result.color === tag.color && result.bg === tag.bg;
        }) ||
        !Array.isArray(saved.entries) ||
        saved.entries.length !== data.entries.length ||
        !data.entries.every((entry, index) => {
          const result = saved.entries[index];
          return result?.id === entry.id && sameIds(entry.context, result.context);
        })
      ) {
        throw new Error("The server did not confirm the context tags. Update the server and retry.");
      }
    };
    const current = saveQueue.then(saveRequest, saveRequest).then(() => undefined);
    saveQueue = current.catch(() => undefined);
    await current;
    localStorage.removeItem(key(userId));
  },
};
