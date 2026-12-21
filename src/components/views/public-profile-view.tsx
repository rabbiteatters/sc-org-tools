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
  return (
    <div className="app-shell">
      <SiteNav active="profile" />
      <PageHeader title={profile.handle} description="RSI profile." />
      <Panel headingId="public-profile-heading" title="Profile" narrow>
        <div className="profile-rsi-main" data-testid="public-profile">
          <div className="profile-picture-cycle">
            <ProfilePictureDisplay src={profile.pictureSrc} name={profile.handle} />
            <span className="profile-picture-source" data-testid="profile-picture-source">
              {avatarSourceLabel(profile.avatarSource)}
            </span>
          </div>
          <div className="profile-rsi-copy">
            <strong className="account-rsi-handle" data-testid="public-profile-handle">
              {profile.handle}
            </strong>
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
        {profile.orgs.length ? (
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
        )}
      </Panel>
    </div>
  );
}
