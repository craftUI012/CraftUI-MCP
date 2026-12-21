import { createFileRoute } from "@tanstack/react-router";

import { loadTweaks, scopeFrom } from "@/components/dashboard/api";
import { count, moment } from "@/components/dashboard/format";
import { DataTable, ItemName, Page, Section } from "@/components/dashboard/ui";
import type { TweakRow } from "@/src/server/dashboard-data";

const Tweaks = () => {
  const rows = Route.useLoaderData() as TweakRow[] | null;
  const { days } = scopeFrom(Route.useSearch());
  if (!rows) {
    return null;
  }
  return (
    <Page>
      <Section
        title="Changes asked for"
        description="What people change in an item: the variants worth shipping."
      >
        <DataTable
          caption="Changes asked for"
          rows={rows}
          rowKey={(row) => `${row.item}|${row.change}`}
          empty={`No changes asked for in these ${days} days.`}
          columns={[
            { grow: true, header: "Change", render: (row) => row.change },
            {
              header: "Item",
              render: (row) => <ItemName name={row.item} title={row.title} />,
            },
            { header: "Times", numeric: true, render: (row) => count(row.times) },
            { header: "Last", numeric: true, render: (row) => moment(row.last) },
          ]}
        />
      </Section>
    </Page>
  );
};

export const Route = createFileRoute("/dashboard/tweaks")({
  component: Tweaks,
  loader: ({ context, deps }) => (context.session ? loadTweaks({ data: deps }) : null),
  loaderDeps: ({ search }) => scopeFrom(search),
});
