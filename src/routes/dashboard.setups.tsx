import { createFileRoute } from "@tanstack/react-router";

import { loadSetups, scopeFrom } from "@/components/dashboard/api";
import { BarList } from "@/components/dashboard/bar-list";
import { count } from "@/components/dashboard/format";
import { Figures, Page, Section } from "@/components/dashboard/ui";
import type { SetupShare, SetupsData } from "@/src/server/dashboard-data";

const UNIT = "callers, each counted once a day";

const rowsOf = (shares: SetupShare[]) =>
  shares.map((share) => ({ label: share.value, value: share.callers }));

const Setups = () => {
  const data = Route.useLoaderData() as SetupsData | null;
  const { days } = scopeFrom(Route.useSearch());
  if (!data) {
    return null;
  }
  const empty = `No setups reported in these ${days} days.`;
  return (
    <Page>
      <Figures
        figures={[
          {
            label: "Callers who sent their setup",
            note: "Each counted once a day",
            value: count(data.reported),
          },
        ]}
      />
      <div className="grid gap-10 lg:grid-cols-3">
        <Section title="Framework">
          <BarList rows={rowsOf(data.framework)} unit={UNIT} empty={empty} />
        </Section>
        <Section title="Tailwind">
          <BarList rows={rowsOf(data.tailwind)} unit={UNIT} empty={empty} />
        </Section>
        <Section title="shadcn base">
          <BarList rows={rowsOf(data.shadcnBase)} unit={UNIT} empty={empty} />
        </Section>
      </div>
    </Page>
  );
};

export const Route = createFileRoute("/dashboard/setups")({
  component: Setups,
  loader: ({ context, deps }) => (context.session ? loadSetups({ data: deps }) : null),
  loaderDeps: ({ search }) => scopeFrom(search),
});
