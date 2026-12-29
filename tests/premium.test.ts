import { test } from "node:test";
import assert from "node:assert/strict";
import type { Guild } from "discord.js";
import { prisma } from "@oasis/database";
import { purchasePremium } from "../apps/bot/src/helpers/premium";
import { oasisPremiumId } from "../apps/bot/src/helpers/generalConstants";

test("Premium charges once, extends from expiry and rolls back an unavailable Discord role", async t => {
  const add = t.mock.fn(async (_id: string) => {});
  const roles = new Map([[oasisPremiumId, { position: 1 }]]);
  const guild = {
    id: "guild", roles: { cache: roles },
    members: { fetch: async () => ({ roles: { add } }), me: { roles: { highest: { position: 2 } } } },
  } as unknown as Guild;
  let account = { cookies: 150, oasisPremiumExpiration: new Date(0) };
  const original = prisma.$transaction;
  t.after(() => { prisma.$transaction = original; });
  Object.assign(prisma, { $transaction: async (run: Function) => {
    const copy = { ...account };
    const result = await run({ cookiesUser: {
      updateMany: ({ where, data }: any) => {
        assert.equal(where.userId, "buyer");
        assert.equal(where.guildId, guild.id);
        if (+where.oasisPremiumExpiration !== +copy.oasisPremiumExpiration || copy.cookies < where.cookies.gte) return { count: 0 };
        copy.cookies -= data.cookies.decrement;
        return { count: 1 };
      },
      findUnique: () => copy,
      update: ({ data }: any) => Object.assign(copy, data),
    } });
    account = copy;
    return result;
  } });
  const buy = (expiry = +account.oasisPremiumExpiration) => purchasePremium(guild, "buyer", "buyer", expiry);
  assert.equal((await buy()).canBuy, true);
  assert.equal(account.cookies, 100);
  assert.ok(+account.oasisPremiumExpiration > Date.now());
  assert.deepEqual(add.mock.calls[0].arguments, [oasisPremiumId]);
  assert.equal((await buy(0)).canBuy, false);
  assert.equal(account.cookies, 100);
  account.oasisPremiumExpiration = new Date(2099, 0, 31);
  assert.equal((await buy()).canBuy, true);
  assert.deepEqual(account.oasisPremiumExpiration, new Date(2099, 1, 28));
  assert.equal(account.cookies, 50);
  roles.clear();
  assert.equal((await buy()).canBuy, false);
  assert.equal(account.cookies, 50);
  assert.deepEqual(account.oasisPremiumExpiration, new Date(2099, 1, 28));
  account.cookies = 49;
  assert.equal((await buy()).canBuy, false);
  assert.equal(account.cookies, 49);
  assert.equal(add.mock.callCount(), 2);
});
