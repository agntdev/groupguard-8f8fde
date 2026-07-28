import { Composer } from "grammy";
import type { Ctx } from "../bot.js";
import { now } from "../moderation/clock.js";
import { updateGroup } from "../moderation/store.js";

// SCAFFOLD — generated from the bot blueprint BEFORE the agent runs.
// Keep a LIVE registration (.command / .callbackQuery / …) so this feature is
// never an empty stub. Replace the reply body with real logic + copy; if you
// change the user-facing text, update tests/specs to match EXACTLY.
// Do NOT rewrite src/bot.ts — buildBot() already auto-loads this module.

const composer = new Composer<Ctx>();

async function admin(ctx: Ctx): Promise<boolean> {
  if (!ctx.chat || !ctx.from) return false;
  try {
    const member = await ctx.api.getChatMember(ctx.chat.id, ctx.from.id);
    return member.status === "administrator" || member.status === "creator";
  } catch { return false; }
}

composer.command("verify", async (ctx) => {
  if (!ctx.chat || !ctx.from || !(await admin(ctx))) {
    await ctx.reply("Only group admins can verify a member.");
    return;
  }
  const supplied = ctx.message?.text?.split(/\s+/)[1];
  const target = ctx.message?.reply_to_message?.from?.id ?? (supplied && /^\d+$/.test(supplied) ? Number(supplied) : undefined);
  if (!target) {
    await ctx.reply("Reply to a member with /verify, or add their numeric user ID.");
    return;
  }
  const updated = await updateGroup(ctx, ctx.chat.id, (group) => {
    const member = group.members[String(target)];
    if (!member) return false;
    member.verification_status = "verified";
    member.trust_flag = true;
    if (!group.settings.trusted_users.includes(target)) group.settings.trusted_users.push(target);
    group.analytics.verifications += 1;
    group.actions = [...group.actions, { type: "manual_verify", actor: String(ctx.from!.id), target, reason: "Verified by an admin.", timestamp: now() }].slice(-500);
    return true;
  });
  if (updated === undefined) await ctx.reply("Moderation storage is not set up yet.");
  else if (!updated) await ctx.reply("That member has no pending verification record.");
  else await ctx.reply("The member is verified and marked trusted.");
});

export default composer;
