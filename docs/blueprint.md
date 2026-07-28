# GroupGuard Moderation Bot — Bot specification

**Archetype:** custom

**Voice:** professional and concise — write every user-facing message, button label, error, and empty state in this voice.

Automated group moderation bot that verifies new members, enforces anti-spam rules with configurable actions, provides admin tools for manual moderation, and maintains audit logs with analytics for joins/verifications/removals.

> This is the complete contract for the bot. Implement EVERY entry point, flow, feature, integration, and edge case below. The completeness review checks the bot against this document after each build pass.

## Primary audience

- Telegram group admins
- Moderators

## Success criteria

- Automated removal of unverified members within timeout
- Configurable spam detection rules with transparent explanations
- Admin-accessible audit logs and analytics
- Manual moderation commands with in-group or private chat interface

## Entry points

Every feature must be reachable from the bot's command/button surface (button-first; only /start and /help are slash commands).

- **/start** (command, actor: user, command: /start) — Open main moderation dashboard for admins or welcome message for new members
- **Verify** (button, actor: user, callback: verification:start) — Initiate verification flow for new members
  - inputs: user id, join time
  - outputs: verification status
- **/verify** (command, actor: admin, command: /verify) — Force-verify a user manually
  - inputs: user id
  - outputs: trust flag
- **View Log** (button, actor: admin, callback: log:view) — Display recent moderation actions
  - inputs: group id
  - outputs: action log summary

## Flows

### New Member Verification
_Trigger:_ user joins group

1. Send welcome message with verification button
2. Track verification timeout
3. Auto-remove if not verified
4. Log action with explanation

_Data touched:_ Member, ModerationAction

### Spam Detection
_Trigger:_ message posted

1. Check message content against spam rules
2. Apply configured action (warn/mute/kick)
3. Post automated explanation
4. Update analytics counters

_Data touched:_ Member, ModerationAction, GroupSettings

### Admin Moderation
_Trigger:_ /moderation command

1. Display moderation menu
2. Execute selected action
3. Update group settings
4. Log admin action

_Data touched:_ GroupSettings, ModerationAction

## Data entities

Durable data (must survive a restart) uses the toolkit's persistent store, never in-memory maps.

- **Member** _(retention: persistent)_ — Group member tracking and verification status
  - fields: id, username, join_time, trust_flag, verification_status
- **ModerationAction** _(retention: persistent)_ — Record of automated or manual moderation decisions
  - fields: type, actor, target, reason, timestamp
- **GroupSettings** _(retention: persistent)_ — Configurable moderation rules and thresholds
  - fields: welcome_message, rules, verify_timeout, spam_thresholds, trusted_users
- **ActionLog** _(retention: persistent)_ — Rotating history of recent moderation actions
  - fields: action_type, user_id, timestamp, reason

## Integrations

- **Telegram** (required) — Bot API messaging and admin status checks
Call external APIs against their real contract (correct endpoints, ids, params); credentials from env. Do not fake responses.

## Owner controls

- Configure verification timeout
- Edit welcome message and rules
- Manage trusted users list
- Adjust spam detection thresholds
- View moderation analytics

## Notifications

- Automated action explanations in group chat
- Optional critical alerts to designated admin via DM

## Permissions & privacy

- Never act on Telegram admins or pinned content
- Only store data relevant to moderation functions
- Respect user privacy in audit logs (store only necessary identifiers)

## Edge cases

- Rapid verification timeout expiration during high join volume
- Conflicting manual/admin vs automated actions
- Message content matching multiple spam rules simultaneously

## Required tests

- End-to-end verification flow with timeout expiration
- Spam rule triggering with transparent explanation posting
- Admin command execution with proper permissions checks

## Assumptions

- Default 3-minute verification timeout balances bot and human needs
- Admin status detection via Telegram API is reliable
- Action log retention of 500 entries is sufficient for most use cases
