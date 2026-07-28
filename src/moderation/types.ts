export type VerificationStatus = "pending" | "verified" | "removed";
export type SpamAction = "warn" | "mute" | "kick";

export interface Member {
  id: number;
  username?: string;
  join_time: number;
  trust_flag: boolean;
  verification_status: VerificationStatus;
}

export interface ModerationAction {
  type: string;
  actor: string;
  target: number;
  reason: string;
  timestamp: number;
}

export interface GroupSettings {
  welcome_message: string;
  rules: string[];
  verify_timeout: number;
  spam_thresholds: { max_links: number; repeat_characters: number; action: SpamAction };
  trusted_users: number[];
}

export interface GroupRecord {
  settings: GroupSettings;
  members: Record<string, Member>;
  member_ids: number[];
  actions: ModerationAction[];
  analytics: { joins: number; verifications: number; removals: number; spam: number };
}

export const DEFAULT_SETTINGS: GroupSettings = {
  welcome_message: "Welcome. Verify your membership within three minutes to remain in this group.",
  rules: ["Links are limited and repeated spam is removed."],
  verify_timeout: 3 * 60 * 1000,
  spam_thresholds: { max_links: 2, repeat_characters: 12, action: "warn" },
  trusted_users: [],
};

export function emptyGroup(): GroupRecord {
  return {
    settings: structuredClone(DEFAULT_SETTINGS),
    members: {},
    member_ids: [],
    actions: [],
    analytics: { joins: 0, verifications: 0, removals: 0, spam: 0 },
  };
}
