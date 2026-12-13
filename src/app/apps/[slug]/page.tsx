import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AppActions } from "@/components/AppActions";
import { AppIdentity } from "@/components/AppIdentity";
import { Badge } from "@/components/ui/badge";
import { apps, getAppBySlug, type AppSource } from "@/content/apps";
import { appsCopy } from "@/content/site-copy";
import { appPath, APPS_PATH, datasetPath, pageSocialMetadata } from "@/lib/seo";

const anchorId = (value: string) => value.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/-$/, "");

export function generateStaticParams() {
  return apps.map((app) => ({ slug: app.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const app = getAppBySlug(slug);
  if (!app) return { title: "Page Not Found" };
  return pageSocialMetadata(appPath(app.slug), app.title, app.summary);
}

export default async function AppDetailPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const app = getAppBySlug(slug);
  if (!app) notFound();

  const groups = new Map<string, AppSource[]>();
  for (const source of app.sources) {
    const group = source.group ?? appsCopy.sourcesTitle;
    groups.set(group, [...(groups.get(group) ?? []), source]);
  }

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6">
      <nav aria-label="Breadcrumb" className="mb-4 text-sm text-muted-foreground">
        <Link href={APPS_PATH} className="rounded-sm hover:text-link">{appsCopy.title}</Link>
      </nav>
      <div
        className="app-detail-header rounded-xl p-5 sm:p-6"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <AppIdentity app={app} level={1} />
          {app.status && <Badge variant="outline" className="border-paper/50 bg-transparent text-paper">{appsCopy.statusLabels[app.status]}</Badge>}
        </div>
        <p className="mt-3 max-w-3xl text-base leading-7 text-paper">{app.summary}</p>
        <div className="mt-5"><AppActions app={app} /></div>
      </div>

      <section aria-labelledby="app-sources-title" className="mt-10">
        <h2 id="app-sources-title" className="eyebrow">{appsCopy.sourcesTitle}</h2>
        <p className="mt-2 max-w-3xl text-base leading-7 text-muted-foreground">{app.sourceIntro}</p>
        <p className="mt-2 max-w-3xl text-sm leading-6 text-muted-foreground">{appsCopy.sourceDisclosure}</p>
        <p className="mt-3 text-sm text-muted-foreground">
          {appsCopy.reviewedLabel} <time dateTime={app.reviewedAt}>{app.reviewedAt}</time> ·{" "}
          <a href={app.sourceEvidenceUrl} target="_blank" rel="noopener noreferrer" className="font-semibold text-link underline underline-offset-4">
            {appsCopy.sourceEvidenceLabel}<span className="sr-only"> (opens in a new tab)</span>
          </a>
        </p>
        <nav aria-label="Data source groups" className="mt-6">
          <p className="text-sm font-semibold">Jump to a source group</p>
          <ul className="mt-2 flex flex-wrap gap-2">
            {Array.from(groups.keys(), (group) => (
              <li key={group}>
                <a href={`#source-group-${anchorId(group)}`} className="inline-flex min-h-11 items-center rounded-full border border-border bg-white px-3 text-sm font-semibold text-link underline underline-offset-4">
                  {group}
                </a>
              </li>
            ))}
          </ul>
        </nav>
        {Array.from(groups, ([group, sources]) => (
          <section key={group} aria-labelledby={`source-group-${anchorId(group)}`} className="mt-8">
            <h3 id={`source-group-${anchorId(group)}`} className="eyebrow">{group}</h3>
            {group === "National Warnings" && (
              <details className="mt-4 rounded-xl border border-border bg-white p-4">
                <summary className="cursor-pointer font-semibold text-link">Jump to a country</summary>
                <nav aria-label="National warning countries">
                  <ul className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
                    {sources.map((source) => (
                      <li key={source.name}>
                        <a href={`#source-${anchorId(source.name)}`} className="inline-flex min-h-11 w-full items-center rounded-lg border border-border px-3 py-2 text-sm text-link underline underline-offset-4">
                          {source.name.replace(/ warning systems$/, "")}
                        </a>
                      </li>
                    ))}
                  </ul>
                </nav>
              </details>
            )}
            <ul className="mt-4 grid gap-4 md:grid-cols-2">
              {sources.map((source) => (
                <li key={source.name} id={group === "National Warnings" ? `source-${anchorId(source.name)}` : undefined} className="rounded-xl border border-border bg-white p-5">
                  <h4 className="font-heading text-base font-semibold text-foreground">{source.name}</h4>
                  <p className="mt-2 text-sm"><span>{appsCopy.sourceRoleLabel}:</span> {source.role}</p>
                  <p className="mt-1 text-sm"><span>{appsCopy.sourceAvailabilityLabel}:</span> {source.availability}</p>
                  {source.coverage && <p className="mt-1 text-sm"><span>{appsCopy.sourceCoverageLabel}:</span> {source.coverage}</p>}
                  {source.details && <p className="mt-2 text-sm leading-6 text-muted-foreground">{source.details}</p>}
                  {source.systems && (
                    <details className="mt-3 rounded-lg border border-border p-3 text-sm">
                      <summary className="cursor-pointer font-semibold">Review {source.systems.length} named warning {source.systems.length === 1 ? "system" : "systems"}</summary>
                      <ul className="mt-3 space-y-3">
                        {source.systems.map((system) => (
                          <li key={system.id} className="border-t border-border pt-3">
                            <p className="font-semibold">{system.name} <span className="font-normal text-muted-foreground">({system.status.replaceAll("_", " ")})</span></p>
                            <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1">
                              <a href={system.officialUrl} target="_blank" rel="noopener noreferrer" className="text-link underline underline-offset-4">Official source<span className="sr-only"> for {system.name} (opens in a new tab)</span></a>
                              {system.accessUrl && system.accessUrl !== system.officialUrl && <a href={system.accessUrl} target="_blank" rel="noopener noreferrer" className="text-link underline underline-offset-4">Access path<span className="sr-only"> for {system.name} (opens in a new tab)</span></a>}
                              {system.termsUrl && <a href={system.termsUrl} target="_blank" rel="noopener noreferrer" className="text-link underline underline-offset-4">Reuse terms<span className="sr-only"> for {system.name} (opens in a new tab)</span></a>}
                              {system.guideId && <Link href={datasetPath(system.guideId)} className="text-link underline underline-offset-4">Data guide<span className="sr-only"> for {system.name}</span></Link>}
                              {system.guideIds?.map((guide) => <Link key={guide.id} href={datasetPath(guide.id)} className="text-link underline underline-offset-4">{guide.label} guide<span className="sr-only"> for {system.name}</span></Link>)}
                            </div>
                            {system.noGuideReason && <p className="mt-1 text-muted-foreground">{system.noGuideReason}</p>}
                          </li>
                        ))}
                      </ul>
                    </details>
                  )}
                  <div className="mt-3 flex flex-wrap gap-x-4 gap-y-2 text-sm font-semibold">
                    <a href={source.officialUrl} target="_blank" rel="noopener noreferrer" className="text-link underline underline-offset-4">
                      {appsCopy.officialSourceLabel}<span className="sr-only"> for {source.name} (opens in a new tab)</span>
                    </a>
                    {source.additionalUrls?.map(({ label, href }) => (
                      <a key={href} href={href} target="_blank" rel="noopener noreferrer" className="text-link underline underline-offset-4">
                        {label}<span className="sr-only"> (opens in a new tab)</span>
                      </a>
                    ))}
                    {source.evidenceUrl && (
                      <a href={source.evidenceUrl} target="_blank" rel="noopener noreferrer" className="text-link underline underline-offset-4">
                        {appsCopy.sourceEvidenceLabel}<span className="sr-only"> for {source.name} (opens in a new tab)</span>
                      </a>
                    )}
                    {source.guideId && (
                      <Link href={datasetPath(source.guideId)} className="text-link underline underline-offset-4">
                        {appsCopy.guideLabel}<span className="sr-only"> for {source.name}</span>
                      </Link>
                    )}
                    {source.guideIds?.map((guide) => (
                      <Link key={guide.id} href={datasetPath(guide.id)} className="text-link underline underline-offset-4">
                        {guide.label} guide<span className="sr-only"> for {source.name}</span>
                      </Link>
                    ))}
                    {source.relatedGuideId && (
                      <Link href={datasetPath(source.relatedGuideId)} className="text-link underline underline-offset-4">
                        {appsCopy.relatedGuideLabel}<span className="sr-only"> for {source.name}</span>
                      </Link>
                    )}
                  </div>
                  {source.noGuideReason && <p className="mt-3 text-sm text-muted-foreground">{source.noGuideReason}</p>}
                </li>
              ))}
            </ul>
          </section>
        ))}
      </section>
    </div>
  );
}
