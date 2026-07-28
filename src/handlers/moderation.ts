import { Composer } from "grammy";
import type { Ctx } from "../bot.js";
import { inlineButton, inlineKeyboard, registerMainMenuItem } from "../toolkit/index.js";
import { now } from "../moderation/clock.js";
import { updateGroup } from "../moderation/store.js";

registerMainMenuItem({ label: "Moderation settings", data: "moderation:open", order: 20 });
const composer = new Composer<Ctx>();

async function isAdmin(ctx: Ctx): Promise<boolean> {
  if (!ctx.chat || !ctx.from) return false;
  try {
    const member = await ctx.api.getChatMember(ctx.chat.id, ctx.from.id);
    return ["administrator", "creator", "owner"].includes(member.status);
  } catch { return false; }
}

function menu() {
  return inlineKeyboard([
    [inlineButton("Verification timeout", "moderation:timeout"), inlineButton("Spam action", "moderation:spam")],
    [inlineButton("Welcome message", "moderation:welcome"), inlineButton("Rules", "moderation:rules")],
    [inlineButton("Analytics", "moderation:analytics")], [inlineButton("Back to menu", "menu:main")],
  ]);
}

async function open(ctx: Ctx): Promise<void> {
  if (!(await isAdmin(ctx))) { await ctx.reply("Only group admins can change moderation settings."); return; }
  await ctx.reply("Choose a moderation setting.", { reply_markup: menu() });
}

composer.callbackQuery("moderation:open", async (ctx) => { await ctx.answerCallbackQuery(); await open(ctx); });
composer.command("moderation", open);

composer.callbackQuery("moderation:timeout", async (ctx) => {
  await ctx.answerCallbackQuery();
  if (!(await isAdmin(ctx)) || !ctx.chat) { await ctx.editMessageText("Only group admins can change moderation settings."); return; }
  await ctx.editMessageText("Choose the verification timeout.", { reply_markup: inlineKeyboard([[inlineButton("1 minute", "timeout:60000"), inlineButton("3 minutes", "timeout:180000")], [inlineButton("10 minutes", "timeout:600000")], [inlineButton("Back", "moderation:open")]]) });
});
composer.callbackQuery(/^timeout:(60000|180000|600000)$/, async (ctx) => {
  await ctx.answerCallbackQuery();
  if (!ctx.chat || !(await isAdmin(ctx))) { await ctx.editMessageText("Only group admins can change moderation settings."); return; }
  const minutes = Number(ctx.match[1]) / 60000;
  const saved = await updateGroup(ctx, ctx.chat.id, (group) => { group.settings.verify_timeout = Number(ctx.match[1]); group.actions = [...group.actions, { type: "settings", actor: String(ctx.from!.id), target: 0, reason: "Verification timeout updated.", timestamp: now() }].slice(-500); });
  await ctx.editMessageText(saved === undefined ? "Moderation storage is not set up yet." : `Verification timeout is now ${minutes} minute${minutes === 1 ? "" : "s"}.`, { reply_markup: menu() });
});
composer.callbackQuery("moderation:spam", async (ctx) => {
  await ctx.answerCallbackQuery();
  if (!(await isAdmin(ctx))) { await ctx.editMessageText("Only group admins can change moderation settings."); return; }
  await ctx.editMessageText("Choose what happens when spam is detected.", { reply_markup: inlineKeyboard([[inlineButton("Warn", "spam:warn"), inlineButton("Mute", "spam:mute"), inlineButton("Remove", "spam:kick")], [inlineButton("Back", "moderation:open")]]) });
});
composer.callbackQuery(/^spam:(warn|mute|kick)$/, async (ctx) => {
  await ctx.answerCallbackQuery();
  if (!ctx.chat || !(await isAdmin(ctx))) { await ctx.editMessageText("Only group admins can change moderation settings."); return; }
  const action = ctx.match[1] as "warn" | "mute" | "kick";
  const saved = await updateGroup(ctx, ctx.chat.id, (group) => { group.settings.spam_thresholds.action = action; group.actions = [...group.actions, { type: "settings", actor: String(ctx.from!.id), target: 0, reason: "Spam action updated.", timestamp: now() }].slice(-500); });
  await ctx.editMessageText(saved === undefined ? "Moderation storage is not set up yet." : `Spam action is now ${action}.`, { reply_markup: menu() });
});
composer.callbackQuery("moderation:welcome", async (ctx) => { await ctx.answerCallbackQuery(); if (!ctx.chat || !(await isAdmin(ctx))) { await ctx.editMessageText("Only group admins can change moderation settings."); return; } ctx.session.step = "welcome"; ctx.session.groupId = ctx.chat.id; ctx.session.flowExpiresAt = now() + 5 * 60 * 1000; await ctx.editMessageText("Send the welcome message you want new members to see."); });
composer.callbackQuery("moderation:rules", async (ctx) => { await ctx.answerCallbackQuery(); if (!ctx.chat || !(await isAdmin(ctx))) { await ctx.editMessageText("Only group admins can change moderation settings."); return; } ctx.session.step = "rules"; ctx.session.groupId = ctx.chat.id; ctx.session.flowExpiresAt = now() + 5 * 60 * 1000; await ctx.editMessageText("Send the group rules as one short message."); });
composer.callbackQuery("moderation:analytics", async (ctx) => {
  await ctx.answerCallbackQuery();
  if (!ctx.chat || !(await isAdmin(ctx))) { await ctx.editMessageText("Only group admins can view analytics."); return; }
  const values = await updateGroup(ctx, ctx.chat.id, (group) => group.analytics);
  await ctx.editMessageText(values === undefined ? "Moderation storage is not set up yet." : `Group activity:\nJoins: ${values.joins}\nVerified: ${values.verifications}\nRemoved: ${values.removals}\nSpam actions: ${values.spam}`, { reply_markup: menu() });
});
composer.on("message:text", async (ctx, next) => {
  if (!ctx.session.step || !ctx.session.groupId) return next();
  if (ctx.session.flowExpiresAt && now() > ctx.session.flowExpiresAt) {
    ctx.session.step = undefined; ctx.session.groupId = undefined; ctx.session.flowExpiresAt = undefined;
    await ctx.reply("That settings update timed out. Open Moderation settings to try again.");
    return;
  }
  if (!(await isAdmin(ctx))) { ctx.session.step = undefined; return next(); }
  const text = ctx.message.text.trim();
  if (!text || text.length > 1000) { await ctx.reply("Keep it between 1 and 1,000 characters."); return; }
  const step = ctx.session.step; const groupId = ctx.session.groupId;
  const saved = await updateGroup(ctx, groupId, (group) => {
    if (step === "welcome") group.settings.welcome_message = text;
    else group.settings.rules = [text];
    group.actions = [...group.actions, { type: "settings", actor: String(ctx.from!.id), target: 0, reason: step === "welcome" ? "Welcome message updated." : "Rules updated.", timestamp: now() }].slice(-500);
  });
  ctx.session.step = undefined; ctx.session.groupId = undefined; ctx.session.flowExpiresAt = undefined;
  await ctx.reply(saved === undefined ? "Moderation storage is not set up yet." : step === "welcome" ? "Welcome message updated." : "Rules updated.", { reply_markup: menu() });
});

export default composer;
