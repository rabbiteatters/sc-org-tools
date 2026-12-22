import { LocationSelectorDemo } from "@/components/location-selector-demo";
import { PageHeader } from "@/components/page-header";
import { Panel } from "@/components/panel";
import { SiteNav } from "@/components/site-nav";
import type { LocationsPayload } from "@/lib/location-types";

type LocationsDemoViewProps = {
  payload: LocationsPayload;
};

export function LocationsDemoView({ payload }: LocationsDemoViewProps) {
  return (
    <div className="app-shell">
      <SiteNav />

      <PageHeader
        title="Location selector"
        description="Reusable picker for ASOP, admin, cargo elevator, and POI flows — filter, sort, single or multi select."
      />

      <Panel
        id="demo"
        headingId="demo-heading"
        title="Try the selector"
        description="Same component the mining form uses, with context filters and multi-select enabled for this demo."
        narrow
      >
        <LocationSelectorDemo
          locations={payload.locations}
          statusMessage={payload.statusMessage}
          source={payload.source}
        />
      </Panel>
    </div>
  );
}
