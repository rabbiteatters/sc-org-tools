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
      <div class="inner clearfix"><div class="info">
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

/** members: [{ nick, rank, main = true, hidden = false }] */
export function membersHtml(sid, members) {
  return members
    .map((m) =>
      m.hidden
        ? `<li class="member-item js-member-item  org-visibility-H" data-org-sid="${sid}"><a class="membercard js-edit-member" ><span class="name-wrap"><span class="trans-03s name data4">&nbsp;&nbsp;&nbsp;</span><span class="trans-03s nick data1">&nbsp;&nbsp;&nbsp;&nbsp;</span></span></a></li>`
        : `<li class="member-item js-member-item ${m.main === false ? "org-affiliate" : "org-main"} org-visibility-V" data-org-sid="${sid}">
  <a class="membercard js-edit-member" href="/citizens/${esc(m.nick)}"><span class="name-wrap"><span class="trans-03s name data2">${esc(m.nick)}</span><span class="trans-03s nick data3">${esc(m.nick)}</span></span><span class="rank">${esc(m.rank ?? "Member")}</span></a></li>`,
    )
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
