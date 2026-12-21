import { createFileRoute } from "@tanstack/react-router";

import { loadGoals, scopeFrom } from "@/components/dashboard/api";
import { count, moment } from "@/components/dashboard/format";
import { DataTable, Page, Section } from "@/components/dashboard/ui";
import type { GoalRow } from "@/src/server/dashboard-data";

const Goals = () => {
  const rows = Route.useLoaderData() as GoalRow[] | null;
  const { days } = scopeFrom(Route.useSearch());
  if (!rows) {
    return null;
  }
  return (
    <Page>
      <Section
        title="What people are building"
        description="The goal editors pass with a search or an item, and the items opened for it."
      >
        <DataTable
          caption="Goals"
          rows={rows}
          rowKey={(row) => row.text}
          empty={`No goals in these ${days} days.`}
          columns={[
            {
              grow: true,
              header: "Goal, and the items opened for it",
              render: (row) => (
                <div className="flex max-w-[48rem] flex-col gap-1">
                  <span>{row.text}</span>
                  <span className="text-muted-foreground">
                    {row.items.length
                      ? row.items.map((item) => item.title).join(", ")
                      : "No item opened yet"}
                  </span>
                </div>
              ),
            },
            { header: "Times", numeric: true, render: (row) => count(row.times) },
            { header: "Callers", numeric: true, render: (row) => count(row.callers) },
            { header: "Last", numeric: true, render: (row) => moment(row.last) },
          ]}
        />
      </Section>
    </Page>
  );
};

export const Route = createFileRoute("/dashboard/goals")({
  component: Goals,
  loader: ({ context, deps }) => (context.session ? loadGoals({ data: deps }) : null),
  loaderDeps: ({ search }) => scopeFrom(search),
});
