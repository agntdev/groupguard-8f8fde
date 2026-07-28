import { Composer } from "grammy";
import type { Ctx } from "../bot.js";
import { inlineButton, inlineKeyboard } from "../toolkit/index.js";
import { now } from "../moderation/clock.js";
import { updateGroup } from "../moderation/store.js";
import { verifyExpiryAt } from "../toolkit/session/durable.js";

const composer = new Composer<Ctx>();

function isAdminStatus(status: string | undefined): boolean {
  return status === "administrator" || status === "creator" || status === "owner";
}

composer.on("message:new_chat_members", async (ctx) => {
  const groupId = ctx.chat.id;
  const members = ctx.message.new_chat_members;
  for (const user of members) {
    if (user.is_bot) continue;
    try {
      const membership = await ctx.api.getChatMember(groupId, user.id);
      if (isAdminStatus(membership.status)) continue;
    } catch {
      await ctx.reply("I couldn't check a new member's role, so no moderation action was taken.");
      continue;
    }
    const joinedAt = now();
    const settings = await updateGroup(ctx, groupId, (group) => {
      group.members[String(user.id)] = { id: user.id, username: user.username, join_time: joinedAt, trust_flag: false, verification_status: "pending" };
      if (!group.member_ids.includes(user.id)) group.member_ids.push(user.id);
      group.analytics.joins += 1;
      group.actions = [...group.actions, { type: "joined", actor: "bot", target: user.id, reason: "Verification requested.", timestamp: joinedAt }].slice(-500);
      return group.settings;
    });
    if (!settings) {
      await ctx.reply("Verification storage is not set up yet. No member was removed.");
      continue;
    }
    const env = (ctx as Ctx & { env?: Parameters<typeof verifyExpiryAt>[0] }).env;
    if (env?.CHAT_DO) await verifyExpiryAt(env, groupId, user.id, joinedAt + settings.verify_timeout);
    await ctx.reply(settings.welcome_message, { reply_markup: inlineKeyboard([[inlineButton("Verify", "verification:start")]]) });
  }
});

export default composer;
