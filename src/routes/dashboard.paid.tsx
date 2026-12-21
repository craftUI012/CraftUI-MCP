import { createFileRoute } from "@tanstack/react-router";

import { loadPaid, scopeFrom } from "@/components/dashboard/api";
import { count, moment } from "@/components/dashboard/format";
import { DataTable, Figures, ItemName, Page, Section } from "@/components/dashboard/ui";
import type { PaidData } from "@/src/server/dashboard-data";

const Paid = () => {
  const data = Route.useLoaderData() as PaidData | null;
  const { days } = scopeFrom(Route.useSearch());
  if (!data) {
    return null;
  }
  return (
    <Page>
      <Figures
        figures={[
          { label: "Pitches shown", value: count(data.pitches) },
          { label: "Callers shown a pitch", value: count(data.callers) },
          { label: "Buyers took the code", value: count(data.taken) },
        ]}
      />
      <Section
        title="Paid items asked for"
        description="Clicks on the buy links are in PostHog: campaign craftui-mcp, content the item's name."
      >
        <DataTable
          caption="Paid items asked for"
          rows={data.rows}
          rowKey={(row) => row.name}
          empty={`No paid items asked for in these ${days} days.`}
          columns={[
            {
              grow: true,
              header: "Item",
              render: (row) => <ItemName name={row.name} title={row.title} />,
            },
            { header: "Pitches", numeric: true, render: (row) => count(row.pitches) },
            { header: "Callers", numeric: true, render: (row) => count(row.callers) },
            { header: "Buyers took it", numeric: true, render: (row) => count(row.taken) },
            { header: "Last", numeric: true, render: (row) => moment(row.last) },
          ]}
        />
      </Section>
    </Page>
  );
};

export const Route = createFileRoute("/dashboard/paid")({
  component: Paid,
  loader: ({ context, deps }) => (context.session ? loadPaid({ data: deps }) : null),
  loaderDeps: ({ search }) => scopeFrom(search),
});
