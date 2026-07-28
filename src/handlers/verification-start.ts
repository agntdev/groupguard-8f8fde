import { Composer } from "grammy";
import type { Ctx } from "../bot.js";
import { inlineButton, inlineKeyboard, registerMainMenuItem } from "../toolkit/index.js";
import { now } from "../moderation/clock.js";
import { updateGroup } from "../moderation/store.js";

// SCAFFOLD — generated from the bot blueprint BEFORE the agent runs.
// Keep a LIVE registration (.command / .callbackQuery / …) so this feature is
// never an empty stub. Replace the reply body with real logic + copy; if you
// change the user-facing text, update tests/specs to match EXACTLY.
// Do NOT rewrite src/bot.ts — buildBot() already auto-loads this module.
// Menu: wire this into /start via registerMainMenuItem({ label: "Verify", data: "verification:start" }) if the toolkit exposes it.

registerMainMenuItem({ label: "Verify", data: "verification:start", order: 10 });
const composer = new Composer<Ctx>();

composer.callbackQuery("verification:start", async (ctx) => {
  await ctx.answerCallbackQuery();
  const groupId = ctx.callbackQuery.message?.chat.id;
  const user = ctx.from;
  if (!groupId || !user) {
    await ctx.reply("Open verification from the group welcome message.");
    return;
  }
  const changed = await updateGroup(ctx, groupId, (group) => {
    const member = group.members[String(user.id)];
    if (!member) return false;
    member.verification_status = "verified";
    member.trust_flag = true;
    if (!group.settings.trusted_users.includes(user.id)) group.settings.trusted_users.push(user.id);
    group.analytics.verifications += 1;
    group.actions = [...group.actions, { type: "verified", actor: String(user.id), target: user.id, reason: "Member completed verification.", timestamp: now() }].slice(-500);
    return true;
  });
  if (changed === undefined) {
    await ctx.editMessageText("Verification is not set up yet. Ask an admin to check the bot storage.");
  } else if (!changed) {
    await ctx.editMessageText("There is no pending verification for you.");
  } else {
    await ctx.editMessageText("You’re verified. You can take part in the group.");
  }
});

export default composer;
