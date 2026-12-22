import { PageHeader } from "@/components/page-header";
import { Panel } from "@/components/panel";
import { ProfilePictureDisplay } from "@/components/profile-picture";
import { SiteNav } from "@/components/site-nav";
import type { PublicProfile } from "@/lib/auth/profile-access";
import { avatarSourceLabel } from "@/lib/auth/profile-prefs";

export function PublicProfileUnavailable() {
  return (
    <div className="app-shell">
      <SiteNav active="profile" />
      <PageHeader title="Profile" description="This profile is private or unavailable." />
      <Panel headingId="public-profile-unavailable" title="Profile" narrow>
        <p className="form-hint" data-testid="public-profile-unavailable">
          This profile is private or unavailable.
        </p>
      </Panel>
    </div>
  );
}

export function PublicProfileView({ profile }: { profile: PublicProfile }) {
  const title = profile.handle ?? "Profile";
  const pictureName = profile.handle ?? "Profile";
  const showPicture = profile.fields.picture;
  const showHandle = profile.fields.handle && Boolean(profile.handle);
  const showOrgs = profile.fields.orgs;
  const showDiscord = profile.fields.discord && Boolean(profile.discordName);
  const sharesNothing = !showPicture && !showHandle && !showOrgs && !showDiscord;

  return (
    <div className="app-shell">
      <SiteNav active="profile" />
      <PageHeader title={title} description="Profile." />
      <Panel headingId="public-profile-heading" title="Profile" narrow>
        <div className="profile-rsi-main" data-testid="public-profile">
          {showPicture ? (
            <div className="profile-picture-cycle">
              <ProfilePictureDisplay src={profile.pictureSrc} name={pictureName} />
              {profile.avatarSource ? (
                <span className="profile-picture-source" data-testid="profile-picture-source">
                  {avatarSourceLabel(profile.avatarSource)}
                </span>
              ) : null}
            </div>
          ) : null}
          <div className="profile-rsi-copy">
            {showHandle ? (
              <strong className="account-rsi-handle" data-testid="public-profile-handle">
                {profile.handle}
              </strong>
            ) : null}
            {showDiscord ? (
              <span className="account-sub" data-testid="public-profile-discord">
                Discord: {profile.discordName}
              </span>
            ) : null}
            {profile.owner ? (
              <span className="form-hint" data-testid="public-profile-owner-note">
                {profile.visibility === "private"
                  ? "Only you can open this profile."
                  : profile.visibility === "org"
                    ? "Org / friends can open this profile."
                    : "Anyone with the link can open this profile."}
              </span>
            ) : null}
          </div>
        </div>
        {sharesNothing ? (
          <p className="form-hint" data-testid="public-profile-no-details">
            This profile shares no details.
          </p>
        ) : null}
        {showOrgs ? (
          profile.orgs.length ? (
            <ul className="profile-org-memberships" data-testid="public-profile-orgs">
              {profile.orgs.map((org) => (
                <li key={org.sid} data-testid={`public-profile-org-${org.sid}`}>
                  {org.name ?? org.sid}
                  {org.rank ? ` · ${org.rank}` : ""}
                  {org.main ? " · Main" : ""}
                </li>
              ))}
            </ul>
          ) : (
            <p className="form-hint">No public organisations listed on RSI.</p>
          )
        ) : null}
      </Panel>
    </div>
  );
}
