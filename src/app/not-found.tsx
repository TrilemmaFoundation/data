import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { notFoundCopy } from "@/content/site-copy";
import { APPS_PATH } from "@/lib/seo";

export default function NotFound() {
  return (
    <div className="mx-auto flex min-h-[65vh] max-w-xl flex-col items-center justify-center px-4 py-16 text-center">
      <p className="eyebrow">{notFoundCopy.eyebrow}</p>
      <h1 className="mt-3 font-heading text-[2.5rem] font-bold leading-tight text-foreground">
        {notFoundCopy.title}
      </h1>
      <p className="mt-4 max-w-md leading-7 text-muted-foreground">
        {notFoundCopy.description}
      </p>
      <div className="mt-7 flex flex-wrap justify-center gap-3">
        <Link href="/" className={buttonVariants()}>{notFoundCopy.datasetsLabel}</Link>
        <Link href={APPS_PATH} className={buttonVariants({ variant: "outline" })}>{notFoundCopy.appsLabel}</Link>
      </div>
    </div>
  );
}
