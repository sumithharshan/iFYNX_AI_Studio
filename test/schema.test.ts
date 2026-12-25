import { getTableConfig } from "drizzle-orm/pg-core";
import { expect, it } from "vitest";
import { chats, messages, profiles, usageEvents, userProviderKeys, userSettings } from "../lib/db/schema";

it("stores a single provider key per owner and provider with the encrypted value required", () => {
  const keys = getTableConfig(userProviderKeys);
  expect(keys.uniqueConstraints.map(c => c.columns.map(col => col.name))).toContainEqual(["user_id", "provider"]);
  expect(userProviderKeys.encryptedKey.notNull).toBe(true);
  expect(userProviderKeys.keyHint.notNull).toBe(false);
});

it("assigns the free plan and requires one settings record per user", () => {
  expect(profiles.plan.default).toBe("free");
  expect(userSettings.userId.primary).toBe(true);
  expect(userSettings.settings.hasDefault).toBe(true);
  expect(chats.title.default).toBe("New chat");
  expect(messages.content.default).toBe("");
});

it.each([
  [chats, ["user_id"]],
  [messages, ["chat_id"]],
  [usageEvents, ["user_id", "kind", "created_at"]],
] as const)("indexes workspace lookups in query order", (table, expected) => {
  expect(table.userId.notNull).toBe(true);
  const indexes = getTableConfig(table).indexes.map(index =>
    index.config.columns.map(column => "name" in column ? column.name : null)
  );
  expect(indexes).toContainEqual(expected);
});
