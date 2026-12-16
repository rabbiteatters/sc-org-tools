/**
 * HTML / JSON builders that mirror the public RSI markup (checked against the
 * live site), shared by the parser smoke test and the mock RSI + Discord
 * server used by the account e2e.
 */

const esc = (text) =>
  String(text).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/**
 * mainOrg: null (no main org) | { sid, name, rank } | { hidden: true }
 */
export function profileHtml({ handle, bio = null, mainOrg = null }) {
  let org = "";
  if (mainOrg && mainOrg.hidden) {
    org = `<div class="main-org right-col visibility-R">
      <span class="title">Main organization </span>
      <div class="inner clearfix"><div class="info"><p class="entry"><span class="value">REDACTED</span></p></div></div>
    </div>`;
  } else if (mainOrg) {
    org = `<div class="main-org right-col visibility-V">
      <span class="title">Main organization </span>
      <div class="inner clearfix">
        <div class="thumb"><a href="/orgs/${esc(mainOrg.sid)}"><img src="/x.png" /></a></div>
        <div class="info">
          <p class="entry"><a href="/orgs/${esc(mainOrg.sid)}" class="value data13" style="background-position:-94px center">${esc(mainOrg.name ?? mainOrg.sid)}</a></p>
          <p class="entry"><span class="label data1">Spectrum Identification (SID)</span><strong class="value data12">${esc(mainOrg.sid)}</strong></p>
          <p class="entry"><span class="label data6">Organization rank</span><strong class="value data3">${esc(mainOrg.rank ?? "Member")}</strong></p>
        </div>
      </div>
    </div>`;
  }
  const bioHtml =
    bio === null
      ? ""
      : `<div class="entry bio"><span class="label">Bio</span><div class="value">${esc(bio)}</div></div>`;
  return `<!doctype html><html><body>
  <div class="profile-content profile-wrapper clearfix"><div class="inner-bg clearfix">
    <div class="profile left-col">
      <span class="title">Profile </span>
      <div class="inner clearfix">
        <div class="thumb"><img src="https://cdn.robertsspaceindustries.com/static/images/account/avatar_default_big.jpg" alt="" /></div>
        <div class="info">
        <p class="entry"><strong class="value">${esc(handle)}</strong></p>
        <p class="entry"><span class="label">Handle name</span><strong class="value">${esc(handle)}</strong></p>
      </div></div>
    </div>
    ${org}
  </div>
  <div class="left-col"><div class="inner"><p class="entry"><span class="label">Enlisted</span><strong class="value">Nov 17, 2013</strong></p></div></div>
  <div class="right-col"><div class="inner">${bioHtml}</div></div>
  </div></body></html>`;
}

/** members: [{ nick, rank, rankLevel?, main = true, hidden = false }] */
export function membersHtml(sid, members) {
  return members
    .map((m) => {
      if (m.hidden) {
        return `<li class="member-item js-member-item  org-visibility-H" data-org-sid="${sid}"><a class="membercard js-edit-member" ><span class="name-wrap"><span class="trans-03s name data4">&nbsp;&nbsp;&nbsp;</span><span class="trans-03s nick data1">&nbsp;&nbsp;&nbsp;&nbsp;</span></span></a></li>`;
      }
      const level =
        typeof m.rankLevel === "number" && Number.isFinite(m.rankLevel)
          ? Math.max(0, Math.min(5, Math.round(m.rankLevel)))
          : null;
      const stars =
        level == null
          ? ""
          : `<span class="ranking-stars data4"><span class="stars" style="width: ${level * 20}%;"></span></span>`;
      return `<li class="member-item js-member-item ${m.main === false ? "org-affiliate" : "org-main"} org-visibility-V" data-org-sid="${sid}">
  <a class="membercard js-edit-member" href="/citizens/${esc(m.nick)}"><span class="name-wrap"><span class="trans-03s name data2">${esc(m.nick)}</span><span class="trans-03s nick data3">${esc(m.nick)}</span></span>${stars}<span class="rank">${esc(m.rank ?? "Member")}</span></a></li>`;
    })
    .join("\n");
}

export function membersResponse(sid, members) {
  return JSON.stringify({
    success: 1,
    code: "OK",
    msg: "OK",
    data: { totalrows: members.length, html: membersHtml(sid, members) },
  });
}

/**
 * orgs: [{ sid, name, rank, main? }] — first with main:true (or first) is Main organization.
 */
export function organizationsHtml(orgs = []) {
  return `<!doctype html><html><body><div class="profile-content orgs-content clearfix">
${orgs
  .map((org, index) => {
    const main = org.main === true || (org.main !== false && index === 0 && orgs.every((o) => !o.main));
    const kind = main ? "main" : "affiliation";
    const title = main ? "Main organization" : "Affiliation";
    return `<div class="box-content org ${kind} visibility-V">
  <div class="inner-bg clearfix">
    <div class="title">${title} </div>
    <div class="left-col"><div class="inner clearfix">
      <div class="thumb"><a href="/orgs/${esc(org.sid)}"><img src="/x.png" /></a></div>
      <div class="info">
        <p class="entry${main ? "" : " orgtitle"}"><a href="/orgs/${esc(org.sid)}" class="value">${esc(org.name ?? org.sid)}</a></p>
        <p class="entry"><span class="label">Spectrum Identification (SID)</span><strong class="value">${esc(org.sid)}</strong></p>
        <p class="entry"><span class="label">Organization rank</span><strong class="value">${esc(org.rank ?? "Member")}</strong></p>
      </div>
    </div></div>
  </div>
</div>`;
  })
  .join("\n")}
</div></body></html>`;
}

/**
 * Public `/orgs/{SID}` profile page.
 * opts: { sid, name, memberCount, model, commitment, focus[], intro, history, manifesto, charter }
 */
export function orgPageHtml(opts = {}) {
  const sid = opts.sid ?? "TESTORG";
  const name = opts.name ?? "Test Organization";
  const count = opts.memberCount ?? 3;
  const model = opts.model ?? "Organization";
  const commitment = opts.commitment ?? "Casual";
  const focus = opts.focus ?? ["Social"];
  const intro = opts.intro ?? `${name} welcomes test pilots.`;
  const history = opts.history ?? `${name} history blurb.`;
  const manifesto = opts.manifesto ?? `${name} manifesto blurb.`;
  const charter = opts.charter ?? `${name} charter blurb.`;
  const focusHtml = focus
    .map(
      (label, index) =>
        `<li class="${index === 0 ? "primary" : "secondary"} tooltip-wrap"><img src="/x.png" alt="${esc(label)}" /></li>`,
    )
    .join("");
  return `<!doctype html><html><body>
<div id="contentbody" class="public profile">
<div id="organization" class="public">
  <div class="wrapper"><div class="content-wrapper">
    <div class="heading ">
      <div class="inner">
        <div class="logo noshadow">
          <img src="/media/logo/${esc(sid)}.png" />
          <span class="count">${count} members</span>
        </div>
        <h1>${esc(name)} / <span class="symbol">${esc(sid)}</span></h1>
        <ul class="tags clearfix">
          <li class="model">${esc(model)}</li>
          <li class="commitment">${esc(commitment)}</li>
        </ul>
        <ul class="focus clearfix">${focusHtml}</ul>
      </div>
      <hr />
    </div>
    <div class="content join-us clearfix">
      <div class="body markitup-text"><p>${esc(intro)}</p></div>
      <hr />
    </div>
    <div class="content block description">
      <div class="content-tab-wrapper">
        <div class="content-tab active" id="tab-history">
          <h2 class="tab-title">History</h2>
          <div class="markitup-text"><p>${esc(history)}</p></div>
        </div>
        <div class="content-tab" id="tab-manifesto">
          <h2 class="tab-title">Manifesto</h2>
          <div class="markitup-text"><p>${esc(manifesto)}</p></div>
        </div>
        <div class="content-tab" id="tab-charter">
          <h2 class="tab-title">Charter</h2>
          <div class="markitup-text"><p>${esc(charter)}</p></div>
        </div>
      </div>
    </div>
  </div></div>
</div>
</div>
</body></html>`;
}
