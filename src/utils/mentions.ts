import type BroClient from "../bro/client.ts";
import type { Server, User } from "../bro/types.ts";
import { getEnv } from "./runtime.ts";

/** Finds someone by @username, user ID or name. Only looks at the people in `server` if it's given. */
export function findUser(client: BroClient, query: string, server?: Server | null): User | undefined {
  const wanted = query.trim().replace(/^@/, "").toLowerCase();
  if (!wanted) return;
  const { users } = client.cache;
  const byId = users.get(query.trim());
  if (byId) return byId;
  const people = server ? server.members.map((m) => users.get(m.userId)).filter((u) => !!u) : [...users.values()];
  return (
    people.find((u) => u.username === wanted) ??
    people.find((u) => u.displayName.toLowerCase() === wanted) ??
    people.find((u) => u.username.startsWith(wanted) || u.displayName.toLowerCase().startsWith(wanted)) ??
    client.cache.userByName(wanted)
  );
}

/** The people in the OWNER setting, as they're written there: user IDs, or usernames with an @. */
function ownerList() {
  return (getEnv("OWNER") ?? "")
    .split(",")
    .map((v) => v.trim())
    .filter((v) => !!v);
}

/** Whether someone runs this bot. */
export function isOwner(user: User) {
  return ownerList().some((v) => v === user.id || v.toLowerCase() === `@${user.username}`);
}

/** The person to show as running this bot. */
export function getOwner(client: BroClient): User | undefined {
  const [first] = ownerList();
  if (!first) return;
  return first.startsWith("@") ? client.cache.userByName(first.slice(1)) : client.cache.users.get(first);
}
