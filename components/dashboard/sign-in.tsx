import { LogoMark } from "@/components/logo";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

import { TEXT } from "./ui";

// The dashboard without a session: one quiet screen, one action. Problems
// from the sign-in (src/server/dashboard-auth.ts) arrive as ?problem=.

export type SignInProblem = "expired" | "failed" | "not_admin";

const PROBLEMS: Record<SignInProblem, string> = {
  expired: "That sign-in took too long or started in another browser. Try again.",
  failed: "craftUI couldn't confirm the sign-in. Try again.",
  not_admin: "This account isn't a craftUI admin. The dashboard is for the admins listed in craftUI's settings.",
};

export const isProblem = (value: unknown): value is SignInProblem =>
  typeof value === "string" && value in PROBLEMS;

export const DashboardSignIn = ({ problem }: { problem?: SignInProblem }) => (
  <main className="bg-sidebar flex min-h-svh items-center justify-center p-6">
    <div className="flex w-full max-w-sm flex-col items-start gap-6">
      <LogoMark className="size-8" />
      <div className="flex flex-col gap-2">
        <h1 className={cn(TEXT.figure)}>craftUI MCP dashboard</h1>
        <p className={cn(TEXT.body, "text-muted-foreground")}>
          For craftUI admins. Sign in with your craftUI account.
        </p>
      </div>
      {problem ? (
        <p role="alert" className={cn(TEXT.body, "text-destructive")}>
          {PROBLEMS[problem]}
        </p>
      ) : null}
      <Button
        size="lg"
        className="text-base"
        nativeButton={false}
        render={<a href="/dashboard/signin" />}
      >
        Sign in with craftUI
      </Button>
    </div>
  </main>
);
