<?php

namespace App\Services;

use Barryvdh\DomPDF\Facade\Pdf;
use OpenSpout\Common\Entity\Row;
use OpenSpout\Common\Entity\Style\Style;
use OpenSpout\Writer\XLSX\Options;
use OpenSpout\Writer\XLSX\Writer;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\HttpFoundation\StreamedResponse;

/**
 * Writes a titled table to an Excel workbook or a printable PDF.
 */
class TableExporter
{
    /** PDF rendering is memory heavy; larger exports must use Excel. */
    public const PDF_ROW_LIMIT = 2000;

    /**
     * Streams an .xlsx file. Rows are written one at a time, so large lazy
     * collections never sit in memory.
     *
     * @param  list<string>  $headings
     * @param  iterable<array<int, scalar|null>>  $rows
     * @param  list<float>  $columnWidths
     */
    public function excel(string $filename, string $title, array $headings, iterable $rows, array $columnWidths = []): StreamedResponse
    {
        return response()->streamDownload(function () use ($title, $headings, $rows, $columnWidths): void {
            $options = new Options;

            foreach ($columnWidths as $column => $width) {
                $options->setColumnWidth($width, $column + 1);
            }

            $writer = new Writer($options);
            $writer->openToFile('php://output');

            $writer->addRow(Row::fromValuesWithStyle([$title], new Style(fontBold: true, fontSize: 14)));
            $writer->addRow(Row::fromValues(['Dibuat '.now()->translatedFormat('d F Y H:i')]));
            $writer->addRow(Row::fromValues([]));
            $writer->addRow(Row::fromValuesWithStyle(
                $headings,
                new Style(fontBold: true, fontColor: 'FFFFFF', backgroundColor: '255238'),
            ));

            foreach ($rows as $row) {
                $writer->addRow(Row::fromValues(array_values($row)));
            }

            $writer->close();
        }, $filename.'.xlsx', [
            'Content-Type' => 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        ]);
    }

    /**
     * Renders an A4 landscape PDF table.
     *
     * @param  list<string>  $headings
     * @param  iterable<array<int, scalar|null>>  $rows
     * @param  list<string>  $filters  Human readable filter descriptions.
     */
    public function pdf(string $filename, string $title, array $headings, iterable $rows, array $filters = []): Response
    {
        return Pdf::loadView('exports.table', [
            'title' => $title,
            'institution' => app(SettingsService::class)->institutionName(),
            'headings' => $headings,
            'rows' => $rows,
            'filters' => $filters,
            'generatedAt' => now()->translatedFormat('d F Y H:i'),
        ])
            ->setPaper('a4', 'landscape')
            ->download($filename.'.pdf');
    }
}
