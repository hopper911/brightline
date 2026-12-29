type ExportDownloadLinkProps = {
  href: string;
  children: React.ReactNode;
  className?: string;
};

/** Native anchor for accountant API downloads (CSV/PDF) — not a Next.js page route. */
export function ExportDownloadLink({ href, children, className }: ExportDownloadLinkProps) {
  return (
    <a className={className} href={href}>
      {children}
    </a>
  );
}
