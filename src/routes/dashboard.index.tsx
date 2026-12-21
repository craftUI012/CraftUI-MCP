import { createFileRoute } from "@tanstack/react-router";

import { loadOverview, scopeFrom } from "@/components/dashboard/api";
import { change, count, decimal, percent } from "@/components/dashboard/format";
import { LineChart } from "@/components/dashboard/line-chart";
import type { SeriesKey } from "@/components/dashboard/line-chart";
import { DataTable, Figures, Page, Section } from "@/components/dashboard/ui";
import type { OverviewData } from "@/src/server/dashboard-data";

const SERIES_FOR: Record<string, SeriesKey[]> = {
  all: ["open", "pro"],
  open: ["open"],
  pro: ["pro"],
};

const Overview = () => {
  const data = Route.useLoaderData() as OverviewData | null;
  const scope = scopeFrom(Route.useSearch());
  if (!data) {
    return null;
  }
  const delta = change(data.calls, data.callsBefore);
  const range = `${scope.days} days`;
  return (
    <Page>
      <Figures
        figures={[
          {
            label: "Calls",
            note: delta ? `${delta.text} on the ${range} before` : `None in the ${range} before`,
            value: count(data.calls),
          },
          {
            label: "Callers a day",
            note: "On average",
            value: decimal(data.callersPerDay),
          },
          {
            label: "Buyers signed in",
            note: "On craftUI-Pro",
            value: count(data.buyers),
          },
          {
            label: "Code handed out",
            note: "Items opened with their files",
            value: count(data.codeGiven),
          },
          {
            label: "Pitches shown",
            note: "Paid items, no access",
            value: count(data.pitches),
          },
        ]}
      />
      <Section title="Calls a day">
        <LineChart data={data.days} series={SERIES_FOR[scope.server]} title="Calls a day" />
      </Section>
      <div className="grid gap-10 xl:grid-cols-2">
        <Section title="Editors">
          <DataTable
            caption="Calls by editor"
            rows={data.editors}
            rowKey={(row) => row.name}
            empty={`No calls in these ${range}.`}
            minWidth="24rem"
            columns={[
              {
                grow: true,
                header: "Editor",
                render: (row) =>
                  row.name || <span className="text-muted-foreground">Didn't say</span>,
              },
              { header: "Calls", numeric: true, render: (row) => count(row.calls) },
              { header: "Callers", numeric: true, render: (row) => count(row.callers) },
            ]}
          />
        </Section>
        <Section title="Tools">
          <DataTable
            caption="Calls by tool"
            rows={data.tools}
            rowKey={(row) => row.name}
            empty={`No calls in these ${range}.`}
            minWidth="30rem"
            columns={[
              {
                grow: true,
                header: "Tool",
                render: (row) => <span className="font-mono">{row.name}</span>,
              },
              { header: "Calls", numeric: true, render: (row) => count(row.calls) },
              {
                header: "Median time",
                numeric: true,
                render: (row) => `${count(row.medianMs)} ms`,
              },
              {
                header: "Errors",
                numeric: true,
                render: (row) => (row.errors ? percent(row.errors, row.calls) : "None"),
              },
            ]}
          />
        </Section>
      </div>
    </Page>
  );
};

export const Route = createFileRoute("/dashboard/")({
  component: Overview,
  loader: ({ context, deps }) => (context.session ? loadOverview({ data: deps }) : null),
  loaderDeps: ({ search }) => scopeFrom(search),
});
