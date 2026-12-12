import { FileSpreadsheet, FileText } from 'lucide-react';

/**
 * Excel / PDF download links for a filtered table. PDF is disabled once the
 * filtered result exceeds the server's PDF row limit.
 */
export default function ExportButtons({
    excelUrl,
    pdfUrl,
    total,
    pdfRowLimit,
}: {
    excelUrl: string;
    pdfUrl: string;
    total: number;
    pdfRowLimit: number;
}) {
    const pdfTooLarge = total > pdfRowLimit;

    return (
        <div className="flex flex-col items-start gap-1.5 md:items-end">
            <div className="flex flex-wrap items-center gap-2">
                <a
                    href={excelUrl}
                    className="inline-flex h-10 items-center justify-center gap-2 rounded-full bg-foreground px-5 text-sm font-medium text-background transition hover:bg-foreground/85"
                >
                    <FileSpreadsheet className="size-4" />
                    Excel
                </a>
                {pdfTooLarge ? (
                    <span
                        aria-disabled="true"
                        className="inline-flex h-10 cursor-not-allowed items-center justify-center gap-2 rounded-full border border-sidebar-border/70 px-5 text-sm font-medium text-muted-foreground/60 dark:border-sidebar-border"
                    >
                        <FileText className="size-4" />
                        PDF
                    </span>
                ) : (
                    <a
                        href={pdfUrl}
                        className="inline-flex h-10 items-center justify-center gap-2 rounded-full border border-sidebar-border/70 px-5 text-sm font-medium transition hover:bg-muted dark:border-sidebar-border"
                    >
                        <FileText className="size-4" />
                        PDF
                    </a>
                )}
            </div>
            {pdfTooLarge && (
                <p className="text-xs text-muted-foreground">
                    PDF maks {pdfRowLimit.toLocaleString('id-ID')} baris.
                    Persempit filter atau gunakan Excel.
                </p>
            )}
        </div>
    );
}
