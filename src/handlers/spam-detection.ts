import { Composer } from "grammy";
import type { Ctx } from "../bot.js";
import { now } from "../moderation/clock.js";
import { updateGroup } from "../moderation/store.js";

const composer = new Composer<Ctx>();

function spamReasons(text: string, maxLinks: number, repeatLimit: number): string[] {
  const links = text.match(/https?:\/\/\S+|t\.me\/\S+/gi)?.length ?? 0;
  const repeated = /(.)\1{11,}/u.test(text) || new RegExp(`(.)\\1{${Math.max(1, repeatLimit - 1)},}`, "u").test(text);
  const reasons: string[] = [];
  if (links > maxLinks) reasons.push("too many links");
  if (repeated) reasons.push("repeated characters");
  return reasons;
}

composer.on("message:text", async (ctx, next) => {
  if (!ctx.chat || !ctx.from || ctx.chat.type === "private" || ctx.message.pinned_message) return next();
  let membership;
  try { membership = await ctx.api.getChatMember(ctx.chat.id, ctx.from.id); } catch { return next(); }
  if (["administrator", "creator", "owner"].includes(membership.status)) return next();
  const result = await updateGroup(ctx, ctx.chat.id, (group) => {
    const member = group.members[String(ctx.from!.id)];
    if (member?.trust_flag || group.settings.trusted_users.includes(ctx.from!.id)) return undefined;
    const reasons = spamReasons(ctx.message.text, group.settings.spam_thresholds.max_links, group.settings.spam_thresholds.repeat_characters);
    if (reasons.length === 0) return undefined;
    group.analytics.spam += 1;
    group.actions = [...group.actions, { type: `spam_${group.settings.spam_thresholds.action}`, actor: "bot", target: ctx.from!.id, reason: reasons.join(" and "), timestamp: now() }].slice(-500);
    return { reasons, action: group.settings.spam_thresholds.action };
  });
  if (!result) return next();
  const reason = result.reasons.join(" and ");
  try {
    if (result.action === "mute") await ctx.api.restrictChatMember(ctx.chat.id, ctx.from.id, { can_send_messages: false });
    if (result.action === "kick") await ctx.api.banChatMember(ctx.chat.id, ctx.from.id);
  } catch {
    await ctx.reply("Spam was detected, but I couldn't apply the configured action. Check my group permissions.");
    return;
  }
  const action = result.action === "warn" ? "A warning was issued" : result.action === "mute" ? "The member was muted" : "The member was removed";
  await ctx.reply(`${action} for ${reason}.`);
});

export default composer;
