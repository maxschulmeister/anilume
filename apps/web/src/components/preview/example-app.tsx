import { CircleAlertIcon, CircleCheckIcon, InfoIcon, PlusIcon, TriangleAlertIcon, type LucideIcon } from "lucide-react";
import { memo, useId, type CSSProperties, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { PreviewRoles } from "@/lib/roles";
import type { SemanticRole } from "@/lib/status";
import { cn } from "@/lib/utils";
import { Chart } from "./chart";

const icons: Record<SemanticRole, LucideIcon> = {
  negative: CircleAlertIcon,
  warning: TriangleAlertIcon,
  positive: CircleCheckIcon,
  info: InfoIcon,
};

/** The variables of one semantic role, under names that do not depend on the role. */
const tone = (role: SemanticRole) =>
  ({
    "--tone-subtle": `var(--pv-${role}-subtle)`,
    "--tone-border": `var(--pv-${role}-border)`,
    "--tone-solid": `var(--pv-${role}-solid)`,
    "--tone-on-solid": `var(--pv-${role}-on-solid)`,
    "--tone-text": `var(--pv-${role}-text)`,
  }) as CSSProperties;

interface Has {
  readonly has: (role: SemanticRole) => boolean;
}

/** A status with an icon and a word. Without a palette for the role, it uses the neutral colors. */
function Status({ role, has, children }: Has & { role: SemanticRole; children: ReactNode }) {
  const Icon = icons[role];
  return (
    <span
      style={has(role) ? tone(role) : undefined}
      className={cn(
        "inline-flex h-5 items-center gap-1 rounded-full border px-1.5 text-xs font-medium whitespace-nowrap",
        has(role) ? "border-(--tone-border) bg-(--tone-subtle) text-(--tone-text)" : "border-border bg-secondary text-secondary-foreground",
      )}
    >
      <Icon aria-hidden="true" className="size-3" />
      {children}
    </span>
  );
}

const notices: readonly { role: SemanticRole; title: string; text: string }[] = [
  { role: "negative", title: "Payment failed", text: "Update the card to keep the workspace active." },
  { role: "warning", title: "Storage is almost full", text: "You use 92% of 50 GB." },
  { role: "positive", title: "Backup complete", text: "All 18 projects are safe." },
  { role: "info", title: "Version 4.2 is available", text: "Read the release notes before you update." },
];

const stats: readonly { label: string; value: string; change: string; role: SemanticRole }[] = [
  { label: "Revenue", value: "$48,120", change: "+12.4%", role: "positive" },
  { label: "Active users", value: "3,204", change: "+3.1%", role: "positive" },
  { label: "Open incidents", value: "7", change: "+2", role: "negative" },
];

const deployments: readonly { service: string; region: string; duration: string; role: SemanticRole; status: string }[] = [
  { service: "api-gateway", region: "eu-west", duration: "1 min 42 s", role: "positive", status: "Live" },
  { service: "billing", region: "us-east", duration: "3 min 05 s", role: "warning", status: "Slow" },
  { service: "search-index", region: "eu-west", duration: "48 s", role: "negative", status: "Failed" },
  { service: "web-app", region: "ap-south", duration: "—", role: "info", status: "Queued" },
];

/** An example interface that uses the colors of the scope around it: the shadcn/ui variables and the semantic variables. */
export const ExampleApp = memo(function ExampleApp({ roles }: { roles: PreviewRoles }) {
  const id = useId();
  const has = (role: SemanticRole) => roles.semantic[role] !== undefined;
  const shown = notices.filter((notice) => has(notice.role));

  return (
    <div className="@container flex flex-col">
      <div className="flex items-center gap-1 border-b bg-sidebar px-3 py-2">
        <span aria-hidden="true" className="mr-1.5 flex size-6 items-center justify-center rounded-md bg-primary text-xs font-semibold text-primary-foreground">
          A
        </span>
        <span className="mr-2 text-sm font-semibold">Acme</span>
        <Button variant="secondary" size="sm">
          Overview
        </Button>
        <Button variant="ghost" size="sm" className="hidden @md:inline-flex">
          Projects
        </Button>
        <Button variant="ghost" size="sm" className="hidden @md:inline-flex">
          Incidents
          {has("negative") && (
            <span style={tone("negative")} className="rounded-full bg-(--tone-solid) px-1.5 text-[0.6875rem] leading-4 text-(--tone-on-solid) tabular-nums">
              7
            </span>
          )}
        </Button>
        <Button size="sm" className="ml-auto">
          <PlusIcon aria-hidden="true" />
          New project
        </Button>
      </div>

      <div className="flex flex-col gap-4 p-4">
        <div className="flex flex-col gap-0.5">
          <h4 className="text-lg font-semibold tracking-tight">Overview</h4>
          <p className="text-sm text-muted-foreground">
            The status of your workspace. <a href="#preview" className="font-medium text-(--pv-primary-text) underline underline-offset-3">Read the weekly report</a>
          </p>
        </div>

        {shown.length > 0 && (
          <ul className="grid gap-2 @xl:grid-cols-2">
            {shown.map(({ role, title, text }) => {
              const Icon = icons[role];
              return (
                <li key={role} style={tone(role)} className="flex gap-2 rounded-lg border border-(--tone-border) bg-(--tone-subtle) px-3 py-2 text-sm">
                  <Icon aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-(--tone-text)" />
                  <div className="flex flex-col">
                    <span className="font-medium text-(--tone-text)">{title}</span>
                    <span className="text-foreground">{text}</span>
                  </div>
                </li>
              );
            })}
          </ul>
        )}

        <div className="grid gap-3 @md:grid-cols-3">
          {stats.map((stat) => (
            <Card key={stat.label} size="sm">
              <CardHeader>
                <CardDescription>{stat.label}</CardDescription>
                <CardTitle className="text-xl tabular-nums">{stat.value}</CardTitle>
              </CardHeader>
              <CardContent>
                <Status role={stat.role} has={has}>
                  {stat.change}
                </Status>
              </CardContent>
            </Card>
          ))}
        </div>

        <div className="grid gap-3 @2xl:grid-cols-2">
          <Card size="sm">
            <CardHeader>
              <CardTitle>Requests</CardTitle>
              <CardDescription>For each month, by series.</CardDescription>
            </CardHeader>
            <CardContent>
              <Chart palettes={roles.charts} />
            </CardContent>
          </Card>

          <Card size="sm">
            <CardHeader>
              <CardTitle>Invite a member</CardTitle>
              <CardDescription>The member gets an email with a link.</CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-3">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor={`${id}-email`}>Email</Label>
                <Input id={`${id}-email`} type="email" placeholder="name@example.com" autoComplete="off" />
              </div>
              <div className="flex items-center gap-2">
                <Checkbox id={`${id}-welcome`} defaultChecked />
                <Label htmlFor={`${id}-welcome`}>Send a welcome email</Label>
              </div>
              <div className="flex items-center gap-2">
                <Switch id={`${id}-admin`} defaultChecked />
                <Label htmlFor={`${id}-admin`}>Admin access</Label>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button>Send invite</Button>
                <Button variant="outline">Cancel</Button>
                <Button variant="secondary">Save draft</Button>
                <Button variant="destructive">Remove member</Button>
              </div>
              <span className="self-start rounded-md bg-(--pv-primary-subtle) px-2 py-1 text-xs font-medium text-(--pv-primary-text)">3 invites left</span>
            </CardContent>
          </Card>
        </div>

        <Card size="sm">
          <CardHeader>
            <CardTitle>Deployments</CardTitle>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Service</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="hidden @md:table-cell">Region</TableHead>
                  <TableHead className="text-right">Duration</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {deployments.map((row) => (
                  <TableRow key={row.service}>
                    <TableCell className="font-medium">{row.service}</TableCell>
                    <TableCell>
                      <Status role={row.role} has={has}>
                        {row.status}
                      </Status>
                    </TableCell>
                    <TableCell className="hidden text-muted-foreground @md:table-cell">{row.region}</TableCell>
                    <TableCell className="text-right tabular-nums">{row.duration}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      </div>
    </div>
  );
});
