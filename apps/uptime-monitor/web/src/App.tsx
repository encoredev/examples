import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { type FormEvent, type ReactNode, useEffect, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { APIError, client, type monitor, type notify, type site } from "@/lib/client";

// Suggestions shown when no sites are being monitored yet.
const SUGGESTIONS = ["encore.dev", "github.com", "this-site-is-down.invalid"];

// How often the page refreshes each site's status and the alerts.
const POLL_INTERVAL = 10_000;

export default function App() {
  return (
    <div className="mx-auto max-w-6xl px-5 py-10">
      <header className="mb-8">
        <h1 className="text-3xl font-semibold tracking-tight">Uptime Monitor</h1>
        <p className="mt-1 text-muted-foreground">
          Three Encore services in three languages: sites in TypeScript, checks in Go, Slack
          alerts in Python
        </p>
      </header>

      <div className="flex flex-col gap-8 lg:flex-row lg:items-start">
        <main className="min-w-0 flex-1 space-y-8">
          <SiteList />
          <AlertList />
        </main>
        <Sidebar />
      </div>
    </div>
  );
}

// useAddSite adds a site and checks it right away, so its status shows
// without waiting for the hourly check.
function useAddSite(onAdded?: () => void) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (url: string) => {
      const added = await client.site.addSite({ url });
      onAdded?.();
      await client.monitor.checkSite(added.id);
    },
    onSettled: () => queryClient.invalidateQueries(),
  });
}

function SiteList() {
  const queryClient = useQueryClient();

  const sites = useQuery({
    queryKey: ["sites"],
    queryFn: () => client.site.listSites(),
  });

  const status = useQuery({
    queryKey: ["status"],
    queryFn: () => client.monitor.status(),
    refetchInterval: POLL_INTERVAL,
  });

  const checkAll = useMutation({
    mutationFn: () => client.monitor.checkAll(),
    onSettled: () => queryClient.invalidateQueries(),
  });

  if (sites.isPending) {
    return (
      <Card>
        <CardContent className="text-sm text-muted-foreground">Loading…</CardContent>
      </Card>
    );
  }
  if (sites.isError) {
    return (
      <Card>
        <CardContent>
          <ErrorMessage error={sites.error} />
        </CardContent>
      </Card>
    );
  }

  const list = sites.data.sites;
  const statuses = new Map(status.data?.sites.map((s) => [s.id, s]));
  const up = list.filter((s) => statuses.get(s.id)?.up === true).length;
  const down = list.filter((s) => statuses.get(s.id)?.up === false).length;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg">Monitored websites</CardTitle>
        <CardDescription>
          {list.length === 0
            ? "Add a website to start monitoring it."
            : `${list.length} ${list.length === 1 ? "site" : "sites"} · ${up} up · ${down} down`}
        </CardDescription>
        {list.length > 0 && (
          <CardAction>
            <Button
              variant="outline"
              onClick={() => checkAll.mutate()}
              disabled={checkAll.isPending}
            >
              {checkAll.isPending ? "Checking…" : "Check all now"}
            </Button>
          </CardAction>
        )}
      </CardHeader>

      <CardContent>
        <AddSiteForm />

        {list.length === 0 ? (
          <EmptyState />
        ) : (
          <ul className="mt-6 divide-y border-t">
            {list.map((s) => (
              <SiteRow
                key={s.id}
                site={s}
                status={statuses.get(s.id)}
                checkingAll={checkAll.isPending}
              />
            ))}
          </ul>
        )}

        {checkAll.isError && <ErrorMessage error={checkAll.error} />}
      </CardContent>
    </Card>
  );
}

function AddSiteForm() {
  const [url, setUrl] = useState("");
  const add = useAddSite(() => setUrl(""));

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (isValidURL(url)) add.mutate(url.trim());
  };

  const invalid = url.trim() !== "" && !isValidURL(url);

  return (
    <form onSubmit={onSubmit}>
      <div className="flex gap-2">
        <Input
          type="text"
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          placeholder="example.com"
          aria-label="Website URL"
          aria-invalid={invalid}
        />
        <Button type="submit" disabled={!isValidURL(url) || add.isPending}>
          {add.isPending ? "Adding…" : "Add website"}
        </Button>
      </div>
      {invalid && (
        <p className="mt-2 text-sm text-muted-foreground">
          Enter a domain like <InlineCode>example.com</InlineCode> or a full URL.
        </p>
      )}
      {add.isError && <ErrorMessage error={add.error} />}
    </form>
  );
}

function EmptyState() {
  const add = useAddSite();

  return (
    <div className="mt-6 rounded-lg border border-dashed px-6 py-10 text-center">
      <p className="text-sm text-muted-foreground">
        Nothing to monitor yet. Add your own website above, or try one of these:
      </p>
      <div className="mt-4 flex flex-wrap justify-center gap-2">
        {SUGGESTIONS.map((url) => (
          <Button
            key={url}
            variant="outline"
            size="sm"
            disabled={add.isPending}
            onClick={() => add.mutate(url)}
          >
            + {url}
          </Button>
        ))}
      </div>
      {add.isError && <ErrorMessage error={add.error} />}
    </div>
  );
}

function SiteRow({
  site,
  status,
  checkingAll,
}: {
  site: site.Site;
  status?: monitor.SiteStatus;
  checkingAll: boolean;
}) {
  const queryClient = useQueryClient();

  const check = useMutation({
    mutationFn: () => client.monitor.checkSite(site.id),
    onSettled: () => queryClient.invalidateQueries(),
  });

  const remove = useMutation({
    mutationFn: () => client.site.deleteSite(site.id),
    onSettled: () => queryClient.invalidateQueries(),
  });

  const checking = check.isPending || checkingAll;

  return (
    <li className="py-4">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <StatusBadge up={checking ? undefined : status?.up} />
        <div className="min-w-0 flex-1">
          <a
            href={site.url}
            target="_blank"
            rel="noreferrer"
            className="block truncate font-medium underline-offset-4 hover:underline"
          >
            {displayURL(site.url)}
          </a>
          <p className="text-sm text-muted-foreground">
            {checking ? (
              "Checking…"
            ) : status ? (
              <>
                Last checked <RelativeTime date={status.checked_at} />
              </>
            ) : (
              "Not checked yet"
            )}
          </p>
        </div>
        <div className="flex gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => check.mutate()}
            disabled={checking}
          >
            Check<span className="sr-only"> {displayURL(site.url)}</span>
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => remove.mutate()}
            disabled={remove.isPending}
          >
            Remove<span className="sr-only"> {displayURL(site.url)}</span>
          </Button>
        </div>
      </div>
      {check.isError && <ErrorMessage error={check.error} />}
      {remove.isError && <ErrorMessage error={remove.error} />}
    </li>
  );
}

function AlertList() {
  const alerts = useQuery({
    queryKey: ["alerts"],
    queryFn: () => client.notify.listAlerts(),
    refetchInterval: POLL_INTERVAL,
  });

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg">Recent alerts</CardTitle>
        <CardDescription>
          What the <InlineCode>notify</InlineCode> service sent when a site went down or came
          back up.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {alerts.isPending ? (
          <p className="text-sm text-muted-foreground">Loading…</p>
        ) : alerts.isError ? (
          <ErrorMessage error={alerts.error} />
        ) : alerts.data.alerts.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            No alerts yet. Add a site that is down, such as{" "}
            <InlineCode>this-site-is-down.invalid</InlineCode>, to see one.
          </p>
        ) : (
          <ul className="divide-y border-t">
            {alerts.data.alerts.map((a) => (
              <AlertRow key={`${a.site_id}-${a.sent_at}`} alert={a} />
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}

function AlertRow({ alert }: { alert: notify.Alert }) {
  return (
    <li className="flex items-center gap-4 py-3 text-sm">
      <StatusBadge up={alert.up} />
      <span className="min-w-0 flex-1 truncate">
        <span className="font-medium">{displayURL(alert.url)}</span>{" "}
        <span className="text-muted-foreground">
          {alert.up ? "came back up" : "went down"}
        </span>
      </span>
      <span className="shrink-0 text-muted-foreground">
        <RelativeTime date={alert.sent_at} />
      </span>
    </li>
  );
}

function Sidebar() {
  return (
    <aside className="lg:sticky lg:top-6 lg:w-72 lg:shrink-0">
      <Card className="text-sm leading-relaxed">
        <CardContent className="space-y-5">
          <SidebarSection title="How it works">
            <p>
              The <InlineCode>site</InlineCode> service (TypeScript) keeps the list of sites in
              Postgres. The <InlineCode>monitor</InlineCode> service (Go) reads it, checks each
              site, and records the result in its own database.
            </p>
            <p className="mt-2">
              When a site goes down or comes back up, <InlineCode>monitor</InlineCode> publishes
              to the <InlineCode>status-changes</InlineCode> Pub/Sub topic, and the{" "}
              <InlineCode>notify</InlineCode> service (Python) posts it to Slack.
            </p>
          </SidebarSection>

          <SidebarSection title="Cron jobs">
            <p>
              Once deployed, a cron job checks every site each hour. Cron jobs don't run on
              their schedule locally, so use <em>Check all now</em> or{" "}
              <InlineCode>encore cron trigger check-all</InlineCode> to call the same endpoint.
            </p>
          </SidebarSection>

          <SidebarSection title="Slack notifications">
            <p>Set a Slack incoming webhook URL to get notified when a site goes down:</p>
            <pre className="mt-2 rounded-md bg-muted p-3 font-mono text-xs whitespace-pre-wrap">
              encore secret set notify.SlackWebhookURL
            </pre>
          </SidebarSection>

          <SidebarSection title="Next steps">
            <ul className="space-y-1">
              <li>
                <a href="https://encore.dev/docs">Read the Encore docs</a>
              </li>
              <li>
                Open <InlineCode>encore run</InlineCode>'s dashboard to see a trace of every
                request, including the Pub/Sub messages between services
              </li>
            </ul>
          </SidebarSection>
        </CardContent>
      </Card>
    </aside>
  );
}

function SidebarSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="text-muted-foreground [&_a]:font-medium [&_a]:text-foreground [&_a]:underline [&_a]:underline-offset-4">
      <h3 className="mb-1.5 font-medium text-foreground">{title}</h3>
      {children}
    </section>
  );
}

function InlineCode({ children }: { children: ReactNode }) {
  return (
    <code className="rounded bg-muted px-[0.3rem] py-[0.2rem] font-mono text-xs text-foreground">
      {children}
    </code>
  );
}

function StatusBadge({ up }: { up?: boolean }) {
  if (up === true) {
    return (
      <Badge variant="outline" className="w-16">
        <span className="size-1.5 rounded-full bg-emerald-500" />
        Up
      </Badge>
    );
  }
  if (up === false) {
    return (
      <Badge variant="destructive" className="w-16">
        Down
      </Badge>
    );
  }
  return (
    <Badge variant="secondary" className="w-16">
      …
    </Badge>
  );
}

// ErrorMessage shows the message of an error the services answered with, as
// {"error": "..."}, or else the error's own.
function ErrorMessage({ error }: { error: Error }) {
  let message = error.message;
  if (error instanceof APIError) {
    try {
      const parsed = JSON.parse(error.body) as { error?: unknown };
      if (typeof parsed.error === "string" && parsed.error) {
        message = parsed.error;
      }
    } catch {
      // Keep the APIError's own message when the body isn't JSON.
    }
  }
  return <p className="mt-3 text-sm text-destructive">{message}</p>;
}

const relativeTime = new Intl.RelativeTimeFormat(undefined, { numeric: "auto" });

// RelativeTime renders a timestamp like "5 seconds ago", updating every second.
function RelativeTime({ date }: { date: string }) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  const seconds = Math.round((new Date(date).getTime() - now) / 1000);
  const units: [Intl.RelativeTimeFormatUnit, number][] = [
    ["day", 86400],
    ["hour", 3600],
    ["minute", 60],
  ];
  for (const [unit, size] of units) {
    if (Math.abs(seconds) >= size) {
      return <>{relativeTime.format(Math.round(seconds / size), unit)}</>;
    }
  }
  return <>{relativeTime.format(Math.min(seconds, 0), "second")}</>;
}

// The site service stores full URLs, such as https://encore.dev/: show them
// without the https:// and the trailing slash.
function displayURL(url: string) {
  return url.replace(/^https:\/\//, "").replace(/\/$/, "");
}

// Mirrors the site service, which assumes https:// when no scheme is given.
// The hostname must be a plain DNS name: some browsers' URL parsers accept a
// host with spaces in it, which the site service refuses.
function isValidURL(input: string) {
  const raw = input.trim();
  try {
    const url = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(raw) ? raw : `https://${raw}`);
    return (
      (url.protocol === "http:" || url.protocol === "https:") &&
      /^[a-z0-9-]+(\.[a-z0-9-]+)+$/i.test(url.hostname)
    );
  } catch {
    return false;
  }
}
