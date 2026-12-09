export type Thought = {
  id: string;
  createdAt: string; // ISO timestamp
  updatedAt: string;
  text: string;
  source?: string; // where it came from, free text
  promptId?: string; // set when responding to a daily prompt
  replyToThoughtId?: string; // set when replying to a resurfaced thought
  attachmentIds: string[];
};

export type Attachment = {
  id: string;
  thoughtId: string;
  kind: "audio" | "photo";
  blob: Blob;
  mimeType: string;
  durationSeconds?: number; // audio only
  createdAt: string;
};

export type Song = {
  id: string;
  title: string;
  createdAt: string;
  updatedAt: string;
  thoughtIds: string[]; // pinned thoughts, in display order
  scratch: string; // rough lines
};

export type Prompt = {
  id: string;
  text: string;
  kind: "question" | "claim" | "experiment";
  theme: string;
};

/** One row per calendar day on which a thought was resurfaced. */
export type Resurfacing = {
  date: string; // local calendar day, YYYY-MM-DD
  thoughtId: string | null; // null when nothing qualified that day
  dismissed: boolean;
};
