import { Composer } from "grammy";
import type { Ctx } from "../bot.js";
import { inlineButton, inlineKeyboard, registerMainMenuItem } from "../toolkit/index.js";
import { moderationStore } from "../moderation/store.js";

// SCAFFOLD — generated from the bot blueprint BEFORE the agent runs.
// Keep a LIVE registration (.command / .callbackQuery / …) so this feature is
// never an empty stub. Replace the reply body with real logic + copy; if you
// change the user-facing text, update tests/specs to match EXACTLY.
// Do NOT rewrite src/bot.ts — buildBot() already auto-loads this module.
// Menu: wire this into /start via registerMainMenuItem({ label: "View Log", data: "log:view" }) if the toolkit exposes it.

registerMainMenuItem({ label: "View log", data: "log:view", order: 30 });
const composer = new Composer<Ctx>();

composer.callbackQuery("log:view", async (ctx) => {
  await ctx.answerCallbackQuery();
  const groupId = ctx.callbackQuery.message?.chat.id;
  const store = groupId ? await moderationStore(ctx) : undefined;
  if (!store || !groupId) {
    await ctx.editMessageText("Open this from the group where you moderate.");
    return;
  }
  const group = await store.read(groupId);
  const entries = group.actions.slice(-5).reverse();
  const text = entries.length === 0
    ? "No moderation actions yet — safeguards will appear here when they run."
    : `Recent actions:\n${entries.map((entry) => `• ${entry.type.replace(/_/g, " ")}: ${entry.reason}`).join("\n")}`;
  await ctx.editMessageText(text, { reply_markup: inlineKeyboard([[inlineButton("Analytics", "moderation:analytics")], [inlineButton("Back to menu", "menu:main")]]) });
});

export default composer;
