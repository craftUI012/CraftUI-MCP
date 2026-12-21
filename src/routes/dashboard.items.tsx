import { createFileRoute } from "@tanstack/react-router";

import { loadItems, scopeFrom } from "@/components/dashboard/api";
import { count, percent } from "@/components/dashboard/format";
import { DataTable, ItemName, Page, Section } from "@/components/dashboard/ui";
import type { ItemRow } from "@/src/server/dashboard-data";

const Items = () => {
  const rows = Route.useLoaderData() as ItemRow[] | null;
  const { days } = scopeFrom(Route.useSearch());
  if (!rows) {
    return null;
  }
  return (
    <Page>
      <Section
        title="From search to code"
        description="How often each item came up in a search, was opened (code or pitch), changed, and reported broken."
      >
        <DataTable
          caption="Items, from search to code"
          rows={rows}
          rowKey={(row) => row.name}
          empty={`No items found or opened in these ${days} days.`}
          columns={[
            {
              grow: true,
              header: "Item",
              render: (row) => <ItemName name={row.name} paid={row.paid} title={row.title} />,
            },
            { header: "In searches", numeric: true, render: (row) => count(row.found) },
            { header: "Code", numeric: true, render: (row) => count(row.code) },
            { header: "Pitch", numeric: true, render: (row) => count(row.pitched) },
            {
              header: "Opened",
              numeric: true,
              render: (row) => percent(row.code + row.pitched, row.found),
            },
            { header: "Tweaks", numeric: true, render: (row) => count(row.tweaks) },
            { header: "Problems", numeric: true, render: (row) => count(row.problems) },
          ]}
        />
      </Section>
    </Page>
  );
};

export const Route = createFileRoute("/dashboard/items")({
  component: Items,
  loader: ({ context, deps }) => (context.session ? loadItems({ data: deps }) : null),
  loaderDeps: ({ search }) => scopeFrom(search),
});
