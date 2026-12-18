/**
 * Pure parsers for the public RSI pages. They have no imports so scripts can
 * load them directly. RSI has no official API for any of this: the markup was
 * checked against the live site and every parser returns null / empty rather
 * than throwing when the page shape is not recognised.
 */

export const HANDLE_PATTERN = /^[A-Za-z0-9][A-Za-z0-9_-]{2,29}$/;
export const SID_PATTERN = /^[A-Za-z0-9_-]{2,20}$/;

export type RsiMainOrg = {
  /** "V" is public. Anything else (H, R, ...) is redacted by the citizen. */
  visibility: string;
  hidden: boolean;
  sid: string | null;
  name: string | null;
  rank: string | null;
};

export type RsiProfile = {
  handle: string | null;
  bio: string | null;
  /** Citizen profile thumbnail URL from the public RSI page, when present. */
  imageUrl: string | null;
  mainOrg: RsiMainOrg | null;
};

/** One row from `/citizens/{handle}/organizations` (main or affiliation). */
export type RsiOrgMembership = {
  sid: string | null;
  name: string | null;
  rank: string | null;
  main: boolean;
  visibility: string;
  hidden: boolean;
};

export type RsiOrgMember = {
  nick: string;
  rank: string | null;
  /**
   * RSI `rank.level` (0–5). Scraped from `.stars` width on the member card
   * (`20%` per level) or legacy `.ranking-stars` pixel width (`14px` per level).
   */
  rankLevel: number | null;
  visibility: string;
  hidden: boolean;
  main: boolean;
};

/**
 * Reads RSI rank.level from member-card star markup.
 * Live pages use `<span class="stars" style="width: N%;">` (N = level × 20).
 * Older templates used `ranking-stars` width in px (level × 14).
 */
export function parseRankStarLevel(fragment: string): number | null {
  const percent = fragment.match(
    /class="stars"[^>]*style="[^"]*width:\s*([\d.]+)\s*%/i,
  );
  if (percent) {
    const level = Math.round(Number(percent[1]) / 20);
    if (!Number.isFinite(level)) return null;
    return Math.max(0, Math.min(5, level));
  }
  const pixels = fragment.match(
    /ranking-stars[^>]*style="[^"]*width:\s*([\d.]+)\s*px/i,
  );
  if (pixels) {
    const level = Math.round(Number(pixels[1]) / 14);
    if (!Number.isFinite(level)) return null;
    return Math.max(0, Math.min(5, level));
  }
  return null;
}

const ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
  // RSI rank / org copy often uses Latin-1 named entities.
  eacute: "é",
  Eacute: "É",
  egrave: "è",
  Egrave: "È",
  ecirc: "ê",
  aacute: "á",
  agrave: "à",
  acirc: "â",
  ccedil: "ç",
  Ccedil: "Ç",
  iacute: "í",
  igrave: "ì",
  oacute: "ó",
  ograve: "ò",
  uacute: "ú",
  ugrave: "ù",
  uuml: "ü",
  ouml: "ö",
  auml: "ä",
  szlig: "ß",
};

export function decodeEntities(text: string): string {
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (match, body: string) => {
    if (body[0] === "#") {
      const code =
        body[1]?.toLowerCase() === "x"
          ? Number.parseInt(body.slice(2), 16)
          : Number.parseInt(body.slice(1), 10);
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff
        ? String.fromCodePoint(code)
        : match;
    }
    return ENTITIES[body.toLowerCase()] ?? match;
  });
}

export function htmlToText(html: string): string {
  return decodeEntities(
    html
      .replace(/<(script|style)[\s\S]*?<\/\1>/gi, " ")
      .replace(/<br\s*\/?>/gi, "\n")
      .replace(/<[^>]*>/g, " "),
  )
    .replace(/[ \t\r\f\v\u00a0]+/g, " ")
    .replace(/ *\n */g, "\n")
    .trim();
}

function labelled(block: string, label: RegExp): string | null {
  const match = block.match(
    new RegExp(
      `<span class="label[^"]*">\\s*${label.source}\\s*</span>\\s*<(?:strong|span) class="value[^"]*">([\\s\\S]*?)</(?:strong|span)>`,
      "i",
    ),
  );
  const text = match ? htmlToText(match[1]) : "";
  return text || null;
}

function parseBio(html: string): string | null {
  const start = html.search(/<div class="entry bio"/i);
  if (start < 0) return null;
  const value = html
    .slice(start)
    .match(/<div class="value[^"]*">([\s\S]*?)<\/div>/i);
  const text = value ? htmlToText(value[1]) : "";
  return text || null;
}

function parseMainOrg(html: string): RsiMainOrg | null {
  const open = html.match(
    /<div class="[^"]*\bmain-org\b[^"]*\bvisibility-(\w+)[^"]*">/i,
  ) ?? html.match(/<div class="[^"]*\borg main\b[^"]*\bvisibility-(\w+)[^"]*">/i);
  if (!open || open.index === undefined) return null;
  const block = html.slice(open.index, open.index + 6000);
  const visibility = open[1].toUpperCase();
  const redacted = /\bREDACTED\b/.test(htmlToText(block.slice(0, 2500)));
  const hidden = visibility !== "V" || redacted;
  const sid = labelled(block, /Spectrum Identification \(SID\)/);
  const name = block.match(
    /<a href="\/orgs\/[^"]*" class="value[^"]*"[^>]*>([\s\S]*?)<\/a>/i,
  );
  return {
    visibility,
    hidden,
    sid: hidden ? null : sid,
    name: !hidden && name ? htmlToText(name[1]) || null : null,
    rank: hidden ? null : labelled(block, /Organization rank/),
  };
}

function parseProfileImage(html: string): string | null {
  const left =
    html.match(/<div class="profile left-col">([\s\S]*?)<div class="main-org/i)?.[1] ??
    html;
  const thumb = left.match(
    /<div class="thumb"[^>]*>[\s\S]*?<img[^>]+src=["']([^"']+)["']/i,
  );
  const src = thumb?.[1]?.trim();
  if (!src) return null;
  if (src.startsWith("//")) return `https:${src}`;
  if (src.startsWith("/")) return `https://robertsspaceindustries.com${src}`;
  if (/^https?:\/\//i.test(src)) return src;
  return null;
}

export function parseProfile(html: string): RsiProfile {
  const info = html.match(/<div class="profile left-col">([\s\S]*?)<div class="main-org/i);
  return {
    handle: labelled(info ? info[1] : html, /Handle name/),
    bio: parseBio(html),
    imageUrl: parseProfileImage(html),
    mainOrg: parseMainOrg(html),
  };
}

/**
 * Parses `/citizens/{handle}/organizations` (main org + affiliations).
 * Redacted / non-visible rows keep `hidden` and null sid/name/rank.
 */
export function parseOrganizations(html: string): RsiOrgMembership[] {
  const orgs: RsiOrgMembership[] = [];
  for (const chunk of html.split(/<div class="box-content org\b/i).slice(1)) {
    const head = chunk.match(/^([^"]*)"/)?.[1] ?? "";
    const visibility = head.match(/visibility-(\w+)/i)?.[1]?.toUpperCase() ?? "V";
    const main = /\bmain\b/i.test(head);
    const block = chunk.slice(0, 5000);
    const redacted = /\bREDACTED\b/.test(htmlToText(block.slice(0, 1500)));
    const hidden = visibility !== "V" || redacted;
    const sid =
      labelled(block, /Spectrum Identification \(SID\)/) ??
      block.match(/href="\/orgs\/([^"]+)"/i)?.[1] ??
      null;
    const nameLink =
      block.match(/<p class="entry orgtitle">[\s\S]*?<a[^>]*>([\s\S]*?)<\/a>/i) ??
      block.match(/<p class="entry">\s*<a href="\/orgs\/[^"]*"[^>]*>([\s\S]*?)<\/a>/i);
    const name = nameLink ? htmlToText(nameLink[1]) || null : null;
    orgs.push({
      sid: hidden ? null : sid ? sid.toUpperCase() : null,
      name: hidden ? null : name,
      rank: hidden ? null : labelled(block, /Organization rank/),
      main,
      visibility,
      hidden,
    });
  }
  return orgs;
}

/** Parses the `data.html` of the getOrgMembers response. */
export function parseOrgMembers(html: string): RsiOrgMember[] {
  const members: RsiOrgMember[] = [];
  for (const item of html.split(/<li class="member-item/i).slice(1)) {
    const visibility = item.match(/\borg-visibility-(\w+)/i)?.[1]?.toUpperCase() ?? "V";
    const nick = item.match(/<span class="[^"]*\bnick\b[^"]*">([\s\S]*?)<\/span>/i);
    const rank = item.match(/<span class="rank">([\s\S]*?)<\/span>/i);
    members.push({
      nick: nick ? htmlToText(nick[1]) : "",
      rank: rank ? htmlToText(rank[1]) || null : null,
      rankLevel: parseRankStarLevel(item),
      visibility,
      hidden: visibility !== "V",
      main: /\borg-main\b/.test(item.slice(0, 200)),
    });
  }
  return members;
}

/**
 * One defined org rank from `/orgs/{SID}/members` filter radios.
 * Includes titles with zero public members (they never appear on roster cards).
 */
export type RsiOrgRank = {
  name: string;
  /** RSI filter `value` (1 = highest / most stars). */
  index: number;
  /**
   * Star level 0–5. RSI setRank uses `width% = 20 * (6 - rankIndex)`,
   * so level = clamp(6 - index, 0, 5).
   */
  level: number;
};

/** RSI members UI: filter index 1 → 5 stars, 6 → 0 stars. */
export function rankLevelFromFilterIndex(index: number): number {
  if (!Number.isFinite(index)) return 0;
  return Math.max(0, Math.min(5, 6 - Math.round(index)));
}

/**
 * Parses the Rank filter on `/orgs/{SID}/members` — the public rank catalog
 * (every title the org defined, empty ranks included).
 */
export function parseOrgRankCatalog(html: string): RsiOrgRank[] {
  const section =
    html.match(
      /<div class="filter-members\s+filter-rank">([\s\S]*?)(?:<div class="filter-members\s+filter-(?:role|membership)">|$)/i,
    )?.[1] ?? "";
  if (!section) return [];

  const ranks: RsiOrgRank[] = [];
  const seen = new Set<string>();
  for (const match of section.matchAll(
    /<input\b[^>]*\bname="rank"[^>]*\bvalue="(\d+)"[^>]*>\s*<span>([\s\S]*?)<\/span>/gi,
  )) {
    const index = Number(match[1]);
    const name = htmlToText(match[2] || "").trim();
    if (!name || !Number.isFinite(index) || index < 1) continue;
    const key = name.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    ranks.push({
      name,
      index,
      level: rankLevelFromFilterIndex(index),
    });
  }
  return ranks.sort((a, b) => a.index - b.index || a.name.localeCompare(b.name));
}

/** Public organisation profile page (`/orgs/{SID}`). */
export type RsiOrgPage = {
  sid: string | null;
  name: string | null;
  memberCount: number | null;
  model: string | null;
  commitment: string | null;
  focus: string[];
  logoUrl: string | null;
  /** Short intro under Description. */
  introText: string | null;
  historyText: string | null;
  manifestoText: string | null;
  charterText: string | null;
};

function absoluteRsiUrl(src: string | null | undefined): string | null {
  const raw = src?.trim();
  if (!raw) return null;
  if (raw.startsWith("//")) return `https:${raw}`;
  if (raw.startsWith("/")) return `https://robertsspaceindustries.com${raw}`;
  if (/^https?:\/\//i.test(raw)) return raw;
  return null;
}

function tabText(html: string, tabId: string): string | null {
  const block = html.match(
    new RegExp(
      `<div class="content-tab[^"]*" id="${tabId}">[\\s\\S]*?<div class="markitup-text">([\\s\\S]*?)<\\/div>`,
      "i",
    ),
  );
  const text = block ? htmlToText(block[1]) : "";
  return text || null;
}

/** Parses `/orgs/{SID}` public organisation profile markup. */
export function parseOrgPage(html: string): RsiOrgPage {
  const orgStart = html.search(/<div id="organization"/i);
  const orgBlock = orgStart >= 0 ? html.slice(orgStart) : html;
  const heading = orgBlock.match(/<div class="heading[^"]*">([\s\S]*?)<hr\s*\/?>/i)?.[1] ?? orgBlock;
  const title = heading.match(/<h1>([\s\S]*?)<\/h1>/i);
  const symbol = title?.[1]?.match(/<span class="symbol">([\s\S]*?)<\/span>/i);
  const sid = symbol ? htmlToText(symbol[1]).toUpperCase() || null : null;
  let name: string | null = null;
  if (title) {
    const raw = htmlToText(title[1].replace(/<span class="symbol">[\s\S]*?<\/span>/i, ""));
    name = raw.replace(/\s*\/\s*$/, "").trim() || null;
  }
  const countRaw = heading.match(/<span class="count">([\s\S]*?)<\/span>/i);
  const countDigits = countRaw ? htmlToText(countRaw[1]).replace(/[^\d]/g, "") : "";
  const memberCount = countDigits ? Number(countDigits) : null;
  const model = heading.match(/<li class="model">([\s\S]*?)<\/li>/i);
  const commitment = heading.match(/<li class="commitment">([\s\S]*?)<\/li>/i);
  const focus: string[] = [];
  for (const focusItem of heading.matchAll(
    /<li class="(?:primary|secondary)[^"]*"[\s\S]*?<img[^>]+alt=["']([^"']+)["']/gi,
  )) {
    const label = focusItem[1]?.trim();
    if (label) focus.push(label);
  }
  const logo = heading.match(
    /<div class="logo[^"]*">[\s\S]*?<img[^>]+src=["']([^"']+)["']/i,
  );
  const intro =
    orgBlock.match(
      /<div class="content join-us[\s\S]*?<div class="body markitup-text">([\s\S]*?)<\/div>/i,
    ) ??
    orgBlock.match(/<div class="body markitup-text">([\s\S]*?)<\/div>/i);
  return {
    sid,
    name,
    memberCount: Number.isFinite(memberCount) ? memberCount : null,
    model: model ? htmlToText(model[1]) || null : null,
    commitment: commitment ? htmlToText(commitment[1]) || null : null,
    focus,
    logoUrl: absoluteRsiUrl(logo?.[1]),
    introText: intro ? htmlToText(intro[1]) || null : null,
    historyText: tabText(orgBlock, "tab-history"),
    manifestoText: tabText(orgBlock, "tab-manifesto"),
    charterText: tabText(orgBlock, "tab-charter"),
  };
}

/** Cloudflare and similar challenge pages come back as HTML with a 200/403/503. */
export function looksBlocked(html: string): boolean {
  return /cf-browser-verification|cf-challenge|Just a moment\.\.\.|Attention Required! \| Cloudflare|id="challenge-form"/i.test(
    html,
  );
}
