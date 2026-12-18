import { randomUUID } from "node:crypto";
import { sql } from "@/lib/db";
import { SID_PATTERN } from "@/lib/rsi/parse";

export type OrgAnnouncement = {
  id: string;
  orgSid: string;
  title: string;
  body: string;
  createdBy: string;
  updatedBy: string | null;
  createdAt: string;
  updatedAt: string;
  published: boolean;
  pinned: boolean;
};

type AnnouncementRow = {
  id: string;
  org_sid: string;
  title: string;
  body: string;
  created_by: string;
  updated_by: string | null;
  created_at: string;
  updated_at: string;
  published: boolean;
  pinned: boolean;
};

function mapRow(row: AnnouncementRow): OrgAnnouncement {
  return {
    id: row.id,
    orgSid: row.org_sid,
    title: row.title,
    body: row.body,
    createdBy: row.created_by,
    updatedBy: row.updated_by,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    published: row.published,
    pinned: row.pinned,
  };
}

export async function listOrgAnnouncements(
  orgSid: string,
  opts?: { includeUnpublished?: boolean },
): Promise<OrgAnnouncement[]> {
  const sid = orgSid.trim().toUpperCase();
  if (!SID_PATTERN.test(sid)) return [];
  const rows = opts?.includeUnpublished
    ? await sql<AnnouncementRow>(
        `select id, org_sid, title, body, created_by, updated_by,
                created_at, updated_at, published, pinned
         from org_announcements
         where org_sid = $1
         order by pinned desc, updated_at desc`,
        [sid],
      )
    : await sql<AnnouncementRow>(
        `select id, org_sid, title, body, created_by, updated_by,
                created_at, updated_at, published, pinned
         from org_announcements
         where org_sid = $1 and published = true
         order by pinned desc, updated_at desc`,
        [sid],
      );
  return rows.map(mapRow);
}

export async function getOrgAnnouncement(
  id: string,
): Promise<OrgAnnouncement | null> {
  const rows = await sql<AnnouncementRow>(
    `select id, org_sid, title, body, created_by, updated_by,
            created_at, updated_at, published, pinned
     from org_announcements where id = $1`,
    [id],
  );
  return rows[0] ? mapRow(rows[0]) : null;
}

export async function createOrgAnnouncement(opts: {
  orgSid: string;
  title: string;
  body: string;
  createdBy: string;
  published?: boolean;
  pinned?: boolean;
}): Promise<{ ok: true; announcement: OrgAnnouncement } | { ok: false; error: string }> {
  const sid = opts.orgSid.trim().toUpperCase();
  if (!SID_PATTERN.test(sid)) {
    return { ok: false, error: "Invalid organisation SID." };
  }
  const title = opts.title.trim();
  const body = opts.body.trim();
  if (!title) return { ok: false, error: "Title is required." };
  if (!body) return { ok: false, error: "Body is required." };
  if (title.length > 200) return { ok: false, error: "Title is too long (max 200)." };
  if (body.length > 4000) return { ok: false, error: "Body is too long (max 4000)." };

  const org = await sql<{ sid: string }>(`select sid from app_orgs where sid = $1`, [sid]);
  if (!org[0]) {
    return { ok: false, error: "Initialize the organisation before posting announcements." };
  }

  const id = randomUUID();
  const rows = await sql<AnnouncementRow>(
    `insert into org_announcements
       (id, org_sid, title, body, created_by, published, pinned)
     values ($1, $2, $3, $4, $5, $6, $7)
     returning id, org_sid, title, body, created_by, updated_by,
               created_at, updated_at, published, pinned`,
    [
      id,
      sid,
      title,
      body,
      opts.createdBy,
      opts.published !== false,
      Boolean(opts.pinned),
    ],
  );
  return { ok: true, announcement: mapRow(rows[0]) };
}

export async function updateOrgAnnouncement(opts: {
  id: string;
  title?: string;
  body?: string;
  published?: boolean;
  pinned?: boolean;
  updatedBy: string;
}): Promise<{ ok: true; announcement: OrgAnnouncement } | { ok: false; error: string }> {
  const existing = await getOrgAnnouncement(opts.id);
  if (!existing) return { ok: false, error: "Announcement not found." };

  const title = opts.title != null ? opts.title.trim() : existing.title;
  const body = opts.body != null ? opts.body.trim() : existing.body;
  if (!title) return { ok: false, error: "Title is required." };
  if (!body) return { ok: false, error: "Body is required." };
  if (title.length > 200) return { ok: false, error: "Title is too long (max 200)." };
  if (body.length > 4000) return { ok: false, error: "Body is too long (max 4000)." };

  const published = opts.published ?? existing.published;
  const pinned = opts.pinned ?? existing.pinned;

  const rows = await sql<AnnouncementRow>(
    `update org_announcements
     set title = $2, body = $3, published = $4, pinned = $5,
         updated_by = $6, updated_at = now()
     where id = $1
     returning id, org_sid, title, body, created_by, updated_by,
               created_at, updated_at, published, pinned`,
    [opts.id, title, body, published, pinned, opts.updatedBy],
  );
  return { ok: true, announcement: mapRow(rows[0]) };
}

export async function deleteOrgAnnouncement(
  id: string,
): Promise<{ ok: true; notice: string } | { ok: false; error: string }> {
  const rows = await sql<{ id: string }>(
    `delete from org_announcements where id = $1 returning id`,
    [id],
  );
  if (!rows[0]) return { ok: false, error: "Announcement not found." };
  return { ok: true, notice: "Announcement deleted." };
}
