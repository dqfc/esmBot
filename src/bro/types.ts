// The shapes Bro app sends and accepts. See https://github.com/dqfc/bro-app/blob/HEAD/docs/API.md

export type Role = "owner" | "admin" | "member";
export type Status = "online" | "idle" | "dnd" | "bro";

export interface User {
  id: string;
  username: string;
  displayName: string;
  avatarUrl: string | null;
  bannerUrl: string | null;
  statusText: string;
  isBot: boolean;
}

export interface Channel {
  id: string;
  serverId: string | null;
  type: "text" | "voice" | "dm";
  name: string;
  topic: string;
  /** DMs only */
  memberIds?: string[];
  /** DMs only */
  group?: boolean;
}

export interface Member {
  userId: string;
  role: Role;
}

export interface CustomEmoji {
  id: string;
  name: string;
  url: string;
}

export interface Server {
  id: string;
  name: string;
  iconUrl: string | null;
  ownerId: string;
  channels: Channel[];
  members: Member[];
  emojis: CustomEmoji[];
}

export interface Attachment {
  id: string;
  name: string;
  type: string;
  size: number;
  /** Either a full address, or a path starting with /api/files/ */
  url: string;
}

export interface Reaction {
  emoji: string;
  userIds: string[];
}

/** An embed as Bro app takes it. */
export interface BroEmbed {
  title?: string;
  url?: string;
  description?: string;
  color?: string;
  imageUrl?: string;
  fields?: { name: string; value: string; inline?: boolean }[];
  footer?: string;
}

export interface Message {
  id: number;
  channelId: string;
  authorId: string;
  content: string;
  createdAt: number;
  editedAt: number | null;
  pinned: boolean;
  /** The message this replies to. */
  replyTo: number | { id: number } | null;
  replyDeleted: boolean;
  attachments: Attachment[];
  reactions: Reaction[];
  mentions: string[];
  mentionsEveryone: boolean;
  embeds: BroEmbed[];
  webhook: { name: string; avatarUrl: string | null } | null;
  system: string | null;
  forwarded: { authorId: string | null; name: string } | null;
}

export interface VoiceState {
  connId: string;
  userId: string;
  channelId: string;
  muted: boolean;
  deafened: boolean;
  camera: boolean;
  screen: boolean;
}

export interface Ready {
  connId: string;
  me: User;
  users: User[];
  servers: Server[];
  dms: Channel[];
  emojis: CustomEmoji[];
  voice: VoiceState[];
  fileTicket: string;
}

export interface SignalData {
  description?: { type: "offer" | "answer"; sdp: string };
  candidate?: { candidate?: string; sdpMid?: string | null; sdpMLineIndex?: number | null } | null;
  streams?: Record<string, "mic" | "camera" | "screen">;
}

export interface BotCommand {
  name: string;
  usage: string;
  description: string;
}

/** An embed as the bot's commands write it. {@link BroEmbed} is what gets sent. */
export interface RichEmbed {
  title?: string;
  url?: string;
  description?: string;
  color?: number | string;
  author?: { name: string; url?: string };
  thumbnail?: { url: string };
  image?: { url: string };
  fields?: { name: string; value: string; inline?: boolean }[];
  footer?: { text: string };
  timestamp?: Date | number | string;
}

export interface OutgoingFile {
  name: string;
  contents: Buffer;
  type?: string;
}

/** What commands return, and what the client can send. */
export interface OutgoingMessage {
  content?: string;
  embeds?: RichEmbed[];
  files?: OutgoingFile[];
}
