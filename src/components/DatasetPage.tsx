import Link from "next/link";
import type { ReactNode } from "react";
import {
  ArrowDown,
  CheckCircle2,
  ExternalLink,
  Lightbulb,
  NotebookPen,
  TerminalSquare,
} from "lucide-react";
import type { CatalogDataset, Dataset } from "@/lib/schema";
import { isActiveDataset } from "@/lib/schema";
import { catalogHref } from "@/lib/catalog-links";
import { toChicagoTitleCase } from "@/lib/chicago-title-case";
import { datasetPath, DATASET_ISSUE_URL, FEEDBACK_URL } from "@/lib/seo";
import { colabNotebookUrl } from "@/lib/notebooks";
import { formatSizeRange, getSizeCategory } from "@/lib/size";
import {
  catalogStatusLabel,
  formatVerifiedDate,
  frictionLabel,
  pythonExampleStatus,
  sourceTypeLabel,
} from "@/lib/trust-signals";
import { CopyButton } from "@/components/CopyButton";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import {
  datasetGuideCopy,
  difficultyDescriptions,
  siteCopy,
} from "@/content/site-copy";

function ConceptPills({
  label,
  values,
  hrefFor,
}: {
  label: string;
  values: string[];
  hrefFor?: (value: string) => string;
}) {
  return (
    <div>
      <h3 className="text-xs font-bold tracking-wider text-muted-foreground uppercase">
        {label}
      </h3>
      <div className="mt-2 flex flex-wrap gap-2 pointer-coarse:gap-y-0">
        {values.map((value) => {
          const badge = (
            <Badge
              variant="outline"
              className="h-auto max-w-full justify-start rounded-full whitespace-normal"
            >
              {value}
            </Badge>
          );
          return hrefFor ? (
            <Link
              key={value}
              href={hrefFor(value)}
              className="rounded-full pointer-coarse:inline-flex pointer-coarse:min-h-11 pointer-coarse:min-w-11 pointer-coarse:items-center pointer-coarse:justify-center"
            >
              {badge}
            </Link>
          ) : (
            <span key={value}>{badge}</span>
          );
        })}
      </div>
    </div>
  );
}

export function DatasetPage({
  dataset,
  related = [],
  notebookAvailable = false,
  showValidationBadges = true,
}: {
  dataset: Dataset;
  related?: CatalogDataset[];
  notebookAvailable?: boolean;
  showValidationBadges?: boolean;
}) {
  const sizeCategory = getSizeCategory(dataset.size_gb_max);
  const sizeRange = formatSizeRange(dataset.size_gb_min, dataset.size_gb_max);
  const guide = dataset.getting_started;
  const installCommand = `python -m pip install ${guide.python.packages.join(" ")}`;
  const pythonStatus = pythonExampleStatus(dataset);
  const active = isActiveDataset(dataset);
  const sampleRange =
    dataset.access_profile?.first_sample_gb_min !== undefined &&
    dataset.access_profile.first_sample_gb_max !== undefined
      ? formatSizeRange(
          dataset.access_profile.first_sample_gb_min,
          dataset.access_profile.first_sample_gb_max,
        )
      : null;

  const difficulty = difficultyDescriptions[dataset.difficulty];
  const facts: Array<[string, ReactNode]> = [
    [datasetGuideCopy.factLabels.difficulty, difficulty],
    [datasetGuideCopy.factLabels.size, `${sizeCategory} · ${sizeRange}`],
    [datasetGuideCopy.factLabels.formats, dataset.formats.join(", ")],
    [
      datasetGuideCopy.factLabels.access,
      datasetGuideCopy.accessTypes(dataset.access_type),
    ],
    [
      datasetGuideCopy.factLabels.apiKey,
      dataset.api_key_required
        ? datasetGuideCopy.apiKeyRequiredLabel
        : datasetGuideCopy.apiKeyNotRequiredLabel,
    ],
    [datasetGuideCopy.factLabels.provider, dataset.provider],
    [datasetGuideCopy.factLabels.updates, toChicagoTitleCase(dataset.update_frequency)],
    [
      datasetGuideCopy.factLabels.verified,
      formatVerifiedDate(dataset.last_verified),
    ],
    [datasetGuideCopy.factLabels.sourceType, sourceTypeLabel(dataset.source_type)],
    [
      datasetGuideCopy.factLabels.dataTerms,
      <a
        key="license"
        href={dataset.license_url}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex max-w-full items-start gap-1 text-link hover:text-foreground"
      >
        <span className="min-w-0 break-words">{dataset.license}</span>
        <ExternalLink className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
      </a>,
    ],
  ];

  if (dataset.access_profile) {
    facts.push(
      [datasetGuideCopy.factLabels.friction, frictionLabel(dataset.access_profile.friction)],
      [datasetGuideCopy.factLabels.setupMinutes, datasetGuideCopy.setupMinutes(dataset.access_profile.setup_minutes)],
      [
        datasetGuideCopy.factLabels.registration,
        dataset.access_profile.registration_required
          ? datasetGuideCopy.registrationRequiredLabel
          : datasetGuideCopy.registrationNotRequiredLabel,
      ],
    );
    if (dataset.access_profile.rate_limit_notes) {
      facts.push([datasetGuideCopy.factLabels.rateLimits, dataset.access_profile.rate_limit_notes]);
    }
    if (sampleRange) {
      facts.push([datasetGuideCopy.factLabels.sampleSize, sampleRange]);
    }
  }

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 sm:py-8">
      <nav
        aria-label={datasetGuideCopy.breadcrumbAriaLabel}
        className="mb-4 text-sm text-muted-foreground"
      >
        <ol className="flex flex-wrap items-center gap-2">
          <li>
            <Link href="/" className="rounded-sm hover:text-link">
              {siteCopy.datasetsNavigationLabel}
            </Link>
          </li>
          <li aria-hidden="true">/</li>
          <li aria-current="page" className="text-muted-foreground">
            {dataset.name}
          </li>
        </ol>
      </nav>

      {!active && (
        <div className="mb-5 rounded-xl border border-primary/40 bg-primary/10 p-4 text-sm text-foreground" role="status">
          <p className="font-semibold">{catalogStatusLabel(dataset.catalog_status)}</p>
          {dataset.status_reason ? <p className="mt-1 text-muted-foreground">{dataset.status_reason}</p> : null}
          {dataset.status_until ? (
            <p className="mt-1 text-muted-foreground">{datasetGuideCopy.statusUntilLabel(dataset.status_until)}</p>
          ) : null}
          {dataset.replacement_id ? (
            <Link
              href={datasetPath(dataset.replacement_id)}
              className="mt-2 inline-flex font-semibold text-link hover:text-foreground"
            >
              {datasetGuideCopy.replacementLabel}
            </Link>
          ) : null}
        </div>
      )}

      <header className="max-w-4xl">
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <span className="eyebrow">{datasetGuideCopy.guideEyebrow}</span>
          <Badge variant="secondary">
            {toChicagoTitleCase(dataset.difficulty)}
          </Badge>
        </div>
        <h1 className="font-heading text-3xl font-bold tracking-tight text-balance text-foreground sm:text-4xl">
          {dataset.name}
        </h1>
        <p className="mt-3 max-w-3xl text-base leading-7 text-muted-foreground sm:text-lg">
          {dataset.description}
        </p>
        <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
          <a href="#getting-started" className={cn(buttonVariants({ size: "lg" }), "w-full sm:w-auto")}>
            {datasetGuideCopy.startGuideLabel} <ArrowDown aria-hidden="true" />
          </a>
          <a
            href={dataset.url}
            target="_blank"
            rel="noopener noreferrer"
            className={cn(buttonVariants({ variant: "outline", size: "lg" }), "w-full sm:w-auto")}
          >
            {datasetGuideCopy.officialSourceLabel} <ExternalLink aria-hidden="true" />
          </a>
          {notebookAvailable && (
            <a
              href={colabNotebookUrl(dataset.id)}
              target="_blank"
              rel="noopener noreferrer"
              className={cn(buttonVariants({ variant: "outline", size: "lg" }), "w-full sm:w-auto")}
            >
              {datasetGuideCopy.colabLabel} <NotebookPen aria-hidden="true" />
            </a>
          )}
        </div>
        <a
          href={DATASET_ISSUE_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-4 inline-flex min-h-11 items-center rounded-sm text-sm font-semibold text-link hover:text-foreground"
        >
          {datasetGuideCopy.feedbackLabel}
        </a>
      </header>

      <section className="surface mt-6 p-5 sm:p-6" aria-labelledby="at-a-glance">
        <h2 id="at-a-glance" className="text-xl font-semibold text-foreground">
          {datasetGuideCopy.atAGlanceTitle}
        </h2>
        <dl className="mt-6 grid gap-x-8 gap-y-5 sm:grid-cols-2 lg:grid-cols-4">
          {facts.map(([label, value]) => (
            <div key={label} className="min-w-0">
              <dt className="text-xs font-bold tracking-wider text-muted-foreground uppercase">
                {label}
              </dt>
              <dd className="mt-1.5 text-sm font-medium break-words text-foreground">{value}</dd>
            </div>
          ))}
        </dl>
        {showValidationBadges && (
          <ul className="mt-6 flex flex-wrap gap-2 text-xs font-medium text-muted-foreground">
            <li className="rounded-full border border-border px-3 py-1">{datasetGuideCopy.pythonSyntaxLabel}</li>
            {pythonStatus.notebook && (
              <li className="rounded-full border border-border px-3 py-1">{datasetGuideCopy.notebookLabel}</li>
            )}
            {pythonStatus.runtimeVerified && (
              <li className="rounded-full border border-border px-3 py-1">
                {datasetGuideCopy.runtimeVerifiedLabel(formatVerifiedDate(pythonStatus.runtimeVerified))}
              </li>
            )}
          </ul>
        )}
      </section>

      <section id="getting-started" className="pt-10" aria-labelledby="guide-title">
        <div className="max-w-3xl">
          <p className="eyebrow">{datasetGuideCopy.beginnerGuideEyebrow}</p>
          <h2 id="guide-title" className="mt-2 text-3xl font-bold text-foreground sm:text-4xl">
            {datasetGuideCopy.guideTitle}
          </h2>
          <p className="mt-4 text-base leading-7 text-muted-foreground">{guide.overview}</p>
        </div>

        <div className="mt-8 grid gap-5 lg:grid-cols-2">
          <article className="surface min-w-0 p-6">
            <span className="grid size-9 place-items-center rounded-full bg-primary/15 font-bold text-link">
              1
            </span>
            <h3 className="mt-5 text-xl font-semibold text-foreground">
              {datasetGuideCopy.setupTitle}
            </h3>
            <ul className="mt-4 space-y-3 text-base leading-relaxed text-muted-foreground">
              {guide.prerequisites.map((item) => (
                <li key={item} className="flex gap-3">
                  <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-muted-foreground" aria-hidden="true" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </article>

          <article className="surface min-w-0 p-6">
            <span className="grid size-9 place-items-center rounded-full bg-primary/15 font-bold text-link">
              2
            </span>
            <h3 className="mt-5 text-xl font-semibold text-foreground">
              {datasetGuideCopy.accessTitle}
            </h3>
            <ol className="mt-4 space-y-3 text-base leading-relaxed text-muted-foreground">
              {guide.access_steps.map((item, index) => (
                <li key={item} className="flex items-baseline gap-3">
                  <span className="shrink-0 font-mono text-xs font-bold text-muted-foreground">{index + 1}.</span>
                  <span>{item}</span>
                </li>
              ))}
            </ol>
            <a
              href={dataset.url}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-5 inline-flex min-h-11 items-center gap-2 rounded-sm text-sm font-semibold text-link hover:text-foreground"
            >
              {datasetGuideCopy.officialSourceLabel}{" "}
              <ExternalLink className="size-4" aria-hidden="true" />
            </a>
          </article>

          <article className="surface min-w-0 overflow-hidden lg:col-span-2">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-5 py-4 sm:px-6">
              <div className="flex items-center gap-3">
                <span className="grid size-9 place-items-center rounded-full bg-primary/15 font-bold text-link">
                  3
                </span>
                <div>
                  <h3 className="font-semibold text-foreground">
                    {datasetGuideCopy.pythonTitle}
                  </h3>
                  <p className="text-xs text-muted-foreground">
                    {datasetGuideCopy.pythonDescription}
                  </p>
                </div>
              </div>
              <CopyButton value={guide.python.code} />
            </div>
            <div
              className="overflow-x-auto bg-background p-5 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring sm:p-6"
              tabIndex={0}
              aria-label={datasetGuideCopy.pythonExampleAriaLabel}
            >
              <p className="mb-4 font-mono text-xs text-muted-foreground">{installCommand}</p>
              <pre className="min-w-max font-mono text-[0.82rem] leading-6 text-muted-foreground">
                <code>{guide.python.code}</code>
              </pre>
            </div>
            {guide.python.expected_output && (
              <div className="border-t border-border px-5 py-4 sm:px-6">
                <h4 className="text-sm font-semibold text-foreground">{datasetGuideCopy.expectedOutputTitle}</h4>
                <pre className="mt-2 overflow-x-auto font-mono text-xs leading-5 text-muted-foreground">
                  <code>{guide.python.expected_output}</code>
                </pre>
              </div>
            )}
          </article>

          <article className="surface min-w-0 p-6 lg:col-span-2">
            <div className="flex gap-4">
              <span className="grid size-9 shrink-0 place-items-center rounded-full bg-primary/15 font-bold text-link">
                4
              </span>
              <div className="min-w-0">
                <div className="flex items-center gap-2 text-link">
                  <Lightbulb className="size-5" aria-hidden="true" />
                  <p className="text-xs font-bold tracking-wider uppercase">
                    {datasetGuideCopy.firstProjectEyebrow}
                  </p>
                </div>
                <h3 className="mt-2 text-xl font-semibold text-foreground">{guide.first_project.title}</h3>
                <p className="mt-2 text-base leading-relaxed text-muted-foreground">{guide.first_project.goal}</p>
                <ol className="mt-5 grid gap-3 md:grid-cols-3">
                  {guide.first_project.steps.map((step, index) => (
                    <li key={step} className="rounded-lg border border-border bg-background p-4 text-base leading-relaxed text-muted-foreground">
                      <span className="mb-2 block font-mono text-xs font-bold text-muted-foreground">
                        {String(index + 1).padStart(2, "0")}
                      </span>
                      {step}
                    </li>
                  ))}
                </ol>
              </div>
            </div>
          </article>
        </div>
      </section>

      {related.length > 0 && (
        <section className="mt-10" aria-labelledby="related-title">
          <div className="surface p-6 sm:p-7">
            <h2 id="related-title" className="text-xl font-semibold text-foreground">
              {datasetGuideCopy.relatedTitle}
            </h2>
            <ul className="mt-4 grid gap-3 md:grid-cols-3">
              {related.map((item) => (
                <li key={item.id}>
                  <Link
                    href={datasetPath(item.id)}
                    className="block rounded-lg border border-border p-4 hover:border-primary/50"
                  >
                    <p className="font-semibold text-foreground">{item.name}</p>
                    <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">
                      {item.first_project_title}
                    </p>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </section>
      )}

      <section className="mt-10" aria-labelledby="explore-title">
        <div className="surface p-6 sm:p-7">
          <div className="flex items-start gap-4">
            <TerminalSquare className="mt-1 size-6 shrink-0 text-muted-foreground" aria-hidden="true" />
            <div className="min-w-0 flex-1">
              <h2 id="explore-title" className="text-xl font-semibold text-foreground">
                {datasetGuideCopy.detailsTitle}
              </h2>
              <p className="mt-2 text-base leading-relaxed text-muted-foreground">
                {datasetGuideCopy.detailsSummary({
                  provider: dataset.provider,
                  sourceType: dataset.source_type,
                  lastVerified: dataset.last_verified,
                  temporalCoverage: dataset.temporal_coverage,
                })}
              </p>
              <div className="mt-6 grid gap-5 sm:grid-cols-2">
                <ConceptPills
                  label={datasetGuideCopy.conceptLabels.theme}
                  values={[dataset.theme]}
                  hrefFor={() => catalogHref({ theme: dataset.theme })}
                />
                <ConceptPills
                  label={datasetGuideCopy.conceptLabels.domains}
                  values={dataset.domains}
                  hrefFor={(value) => catalogHref({ domains: [value] })}
                />
                <ConceptPills
                  label={datasetGuideCopy.conceptLabels.dataTypes}
                  values={dataset.data_types}
                  hrefFor={(value) => catalogHref({ dataTypes: [value] })}
                />
                <ConceptPills
                  label={datasetGuideCopy.conceptLabels.tasks}
                  values={dataset.tasks}
                  hrefFor={(value) => catalogHref({ tasks: [value] })}
                />
                <ConceptPills
                  label={datasetGuideCopy.conceptLabels.geography}
                  values={dataset.geography}
                  hrefFor={(value) => catalogHref({ geographies: [value] })}
                />
                <ConceptPills
                  label={datasetGuideCopy.factLabels.formats}
                  values={dataset.formats}
                  hrefFor={(value) => catalogHref({ formats: [value] })}
                />
                <ConceptPills
                  label={datasetGuideCopy.factLabels.provider}
                  values={[dataset.provider]}
                />
                <ConceptPills
                  label={datasetGuideCopy.factLabels.dataTerms}
                  values={[dataset.license]}
                />
              </div>
              <p className="mt-6 text-sm">
                <a
                  href={FEEDBACK_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-semibold text-link hover:text-foreground"
                >
                  {siteCopy.feedbackLabel}
                </a>
              </p>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
