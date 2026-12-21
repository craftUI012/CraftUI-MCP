import { createFileRoute } from "@tanstack/react-router";

import { loadSearches, scopeFrom } from "@/components/dashboard/api";
import { count, moment } from "@/components/dashboard/format";
import { DataTable, Page, Section } from "@/components/dashboard/ui";
import type { SearchesData, SearchRow } from "@/src/server/dashboard-data";

const Searches = () => {
  const data = Route.useLoaderData() as SearchesData | null;
  const { days } = scopeFrom(Route.useSearch());
  if (!data) {
    return null;
  }
  const text = { grow: true, header: "Search", render: (row: SearchRow) => row.text };
  const last = { header: "Last asked", numeric: true, render: (row: SearchRow) => moment(row.last) };
  return (
    <Page>
      <Section
        title="Found nothing"
        description="Searches that matched no craftUI item: what to build next."
      >
        <DataTable
          caption="Searches with no result"
          rows={data.nothing}
          rowKey={(row) => row.text}
          empty={`Every search in these ${days} days found something.`}
          columns={[
            text,
            { header: "Times", numeric: true, render: (row) => count(row.times) },
            { header: "Callers", numeric: true, render: (row) => count(row.callers) },
            last,
          ]}
        />
      </Section>
      <Section
        title="Top searches"
        description={`${count(data.total)} searches in these ${days} days.`}
      >
        <DataTable
          caption="The most asked searches"
          rows={data.top}
          rowKey={(row) => row.text}
          empty={`No searches in these ${days} days.`}
          columns={[
            text,
            { header: "Times", numeric: true, render: (row) => count(row.times) },
            { header: "Matches", numeric: true, render: (row) => count(row.results) },
            last,
          ]}
        />
      </Section>
    </Page>
  );
};

export const Route = createFileRoute("/dashboard/searches")({
  component: Searches,
  loader: ({ context, deps }) => (context.session ? loadSearches({ data: deps }) : null),
  loaderDeps: ({ search }) => scopeFrom(search),
});
