import { createFileRoute } from "@tanstack/react-router";

import { loadProblems, scopeFrom } from "@/components/dashboard/api";
import { count, moment } from "@/components/dashboard/format";
import { DataTable, ItemName, Page, Section } from "@/components/dashboard/ui";
import type { ProblemsData } from "@/src/server/dashboard-data";

const KINDS: Record<string, string> = {
  server_error: "This server failed",
  site_unavailable: "craftUI's site didn't answer",
};

const orNone = (value: string) =>
  value || <span className="text-muted-foreground">Not given</span>;

const Problems = () => {
  const data = Route.useLoaderData() as ProblemsData | null;
  const { days } = scopeFrom(Route.useSearch());
  if (!data) {
    return null;
  }
  return (
    <Page>
      <Section
        title="Reported problems"
        description="Grouped by item and setup, so a broken item reads apart from a setup that doesn't fit."
      >
        <DataTable
          caption="Reported problems"
          rows={data.reports}
          rowKey={(row) =>
            [row.item, row.stage, row.framework, row.tailwind, row.shadcnBase].join("|")
          }
          empty={`No problems reported in these ${days} days.`}
          columns={[
            {
              grow: true,
              header: "Item and error",
              render: (row) => (
                <div className="flex max-w-[36rem] flex-col gap-1">
                  <ItemName name={row.item} title={row.title} />
                  {row.error ? (
                    <span className="line-clamp-2 text-muted-foreground">{row.error}</span>
                  ) : null}
                </div>
              ),
            },
            { header: "Stage", render: (row) => orNone(row.stage) },
            { header: "Framework", render: (row) => orNone(row.framework) },
            { header: "Tailwind", render: (row) => orNone(row.tailwind) },
            { header: "shadcn", render: (row) => orNone(row.shadcnBase) },
            { header: "Times", numeric: true, render: (row) => count(row.times) },
            { header: "Last", numeric: true, render: (row) => moment(row.last) },
          ]}
        />
      </Section>
      <Section title="Server errors">
        <DataTable
          caption="Server errors"
          rows={data.serverErrors}
          rowKey={(row) => `${row.tool}|${row.kind}`}
          empty={`No server errors in these ${days} days.`}
          columns={[
            { header: "Tool", render: (row) => <span className="font-mono">{row.tool}</span> },
            { grow: true, header: "What failed", render: (row) => KINDS[row.kind] ?? row.kind },
            { header: "Times", numeric: true, render: (row) => count(row.times) },
            { header: "Last", numeric: true, render: (row) => moment(row.last) },
          ]}
        />
      </Section>
    </Page>
  );
};

export const Route = createFileRoute("/dashboard/problems")({
  component: Problems,
  loader: ({ context, deps }) => (context.session ? loadProblems({ data: deps }) : null),
  loaderDeps: ({ search }) => scopeFrom(search),
});
