/**
 * Mock Discord (OAuth2 + API) and mock RSI (citizen profile + org members)
 * on one local port, for the account e2e. Tests mutate `state` to script
 * what the "external" services say.
 */
import http from "node:http";
import {
  membersResponse,
  orgPageHtml,
  organizationsHtml,
  profileHtml,
} from "./rsi-fixtures.mjs";

export function createMockState() {
  return {
    loginAs: "alice",
    lastScope: null,
    lastAuthorizeParams: null,
    users: {
      alice: { id: "1001", username: "alice", global_name: "Alice", avatar: null, guilds: ["guild-1"] },
      bob: { id: "1002", username: "bob", global_name: "Bob", avatar: null, guilds: ["guild-1"] },
      carol: { id: "1003", username: "carol", global_name: "Carol", avatar: null, guilds: [] },
    },
    /** lower-case handle -> { handle, bio, mainOrg } */
    profiles: new Map(),
    /** SID -> members for getOrgMembers */
    orgMembers: { TESTORG: [] },
    /** "ok" | "blocked" | "down" */
    rsiMode: "ok",
    rsiHits: { profile: 0, members: 0, organizations: 0 },
  };
}

export async function startMock(state, port = 0) {
  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, "http://mock");
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    const body = Buffer.concat(chunks).toString();
    const send = (status, payload, type = "application/json") => {
      res.writeHead(status, { "content-type": type });
      res.end(typeof payload === "string" ? payload : JSON.stringify(payload));
    };

    if (url.pathname === "/oauth2/authorize") {
      state.lastScope = url.searchParams.get("scope");
      state.lastAuthorizeParams = Object.fromEntries(url.searchParams);
      const target = new URL(url.searchParams.get("redirect_uri"));
      target.searchParams.set("code", `code-${state.loginAs}`);
      target.searchParams.set("state", url.searchParams.get("state"));
      res.writeHead(302, { location: target.toString() });
      return res.end();
    }
    if (url.pathname === "/api/v10/oauth2/token" && req.method === "POST") {
      const form = new URLSearchParams(body);
      if (
        form.get("client_id") !== "test-client" ||
        form.get("client_secret") !== "test-secret" ||
        form.get("grant_type") !== "authorization_code" ||
        !form.get("code")?.startsWith("code-")
      ) {
        return send(400, { error: "invalid_grant" });
      }
      return send(200, { access_token: `tok-${form.get("code").slice(5)}`, token_type: "Bearer" });
    }
    const bearer = req.headers.authorization?.replace(/^Bearer tok-/, "");
    const user = bearer ? state.users[bearer] : null;
    if (url.pathname === "/api/v10/users/@me") {
      return user ? send(200, user) : send(401, { message: "401: Unauthorized" });
    }
    const guild = url.pathname.match(/^\/api\/v10\/users\/@me\/guilds\/([^/]+)\/member$/);
    if (guild) {
      if (!user) return send(401, { message: "401: Unauthorized" });
      return user.guilds.includes(guild[1])
        ? send(200, { roles: ["role-a", "role-b"], nick: null, user })
        : send(404, { message: "Unknown Guild", code: 10004 });
    }

    if (url.pathname.startsWith("/citizens/") || url.pathname.startsWith("/api/orgs/")) {
      if (state.rsiMode === "blocked") return send(403, "<title>Attention Required! | Cloudflare</title>", "text/html");
      if (state.rsiMode === "down") return send(503, "unavailable", "text/html");
    }
    const citizenOrgs = url.pathname.match(/^\/citizens\/([^/]+)\/organizations\/?$/);
    if (citizenOrgs) {
      state.rsiHits.organizations += 1;
      const profile = state.profiles.get(decodeURIComponent(citizenOrgs[1]).toLowerCase());
      if (!profile) return send(404, "<html>404</html>", "text/html");
      const orgs = [];
      if (profile.mainOrg && !profile.mainOrg.hidden) {
        orgs.push({
          sid: profile.mainOrg.sid,
          name: profile.mainOrg.name ?? profile.mainOrg.sid,
          rank: profile.mainOrg.rank ?? "Member",
          main: true,
        });
      }
      for (const affiliation of profile.affiliations ?? []) {
        orgs.push({
          sid: affiliation.sid,
          name: affiliation.name ?? affiliation.sid,
          rank: affiliation.rank ?? "Member",
          main: false,
        });
      }
      return send(200, organizationsHtml(orgs), "text/html");
    }
    const citizen = url.pathname.match(/^\/citizens\/([^/]+)$/);
    if (citizen) {
      state.rsiHits.profile += 1;
      const profile = state.profiles.get(decodeURIComponent(citizen[1]).toLowerCase());
      return profile
        ? send(200, profileHtml(profile), "text/html")
        : send(404, "<html>404</html>", "text/html");
    }
    if (url.pathname === "/api/orgs/getOrgMembers" && req.method === "POST") {
      state.rsiHits.members += 1;
      const { symbol, search } = JSON.parse(body);
      const members = state.orgMembers[symbol];
      if (!members) {
        return send(200, { success: 0, code: "ErrInvalidOrganization", msg: "Invalid Organization.", data: null });
      }
      const matches = members.filter(
        (m) => m.hidden || !search || m.nick.toLowerCase().includes(String(search).toLowerCase()),
      );
      return send(200, membersResponse(symbol, matches));
    }
    const orgPage = url.pathname.match(/^\/orgs\/([^/]+)\/?$/);
    if (orgPage) {
      const sid = decodeURIComponent(orgPage[1]).toUpperCase();
      const members = state.orgMembers[sid];
      if (!members) return send(404, "<html>404</html>", "text/html");
      const visible = members.filter((m) => !m.hidden);
      return send(
        200,
        orgPageHtml({
          sid,
          name: sid === "TESTORG" ? "Test Organization" : sid === "OTHERORG" ? "Other Org" : sid,
          memberCount: visible.length,
          intro: `${sid} public description.`,
          history: `${sid} history.`,
          manifesto: `${sid} manifesto.`,
          charter: `${sid} charter.`,
        }),
        "text/html",
      );
    }
    return send(404, { error: "not found" });
  });
  await new Promise((resolve) => server.listen(port, "127.0.0.1", resolve));
  return {
    url: `http://127.0.0.1:${server.address().port}`,
    close: () => new Promise((resolve) => server.close(resolve)),
  };
}
