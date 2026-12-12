<?php

namespace Tests\Feature;

use App\Models\Department;
use App\Models\User;
use App\Models\Visit;
use App\Models\Visitor;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Testing\TestResponse;
use OpenSpout\Reader\XLSX\Reader;
use Tests\TestCase;

class ExportTest extends TestCase
{
    use RefreshDatabase;

    /**
     * @return list<list<mixed>>
     */
    private function spreadsheetRows(TestResponse $response): array
    {
        $path = tempnam(sys_get_temp_dir(), 'xlsx');
        file_put_contents($path, $response->streamedContent());

        $reader = new Reader;
        $reader->open($path);
        $rows = [];

        foreach ($reader->getSheetIterator() as $sheet) {
            foreach ($sheet->getRowIterator() as $row) {
                $rows[] = $row->toArray();
            }
        }

        $reader->close();
        unlink($path);

        return $rows;
    }

    public function test_visit_excel_export_is_scoped_to_staff_department(): void
    {
        $department = Department::factory()->create(['name' => 'Humas']);
        $otherDepartment = Department::factory()->create(['name' => 'Umum']);
        $staff = User::factory()->staff($department)->create();

        Visit::factory()->create(['department_id' => $department->id, 'purpose' => 'Kunjungan sendiri']);
        Visit::factory()->create(['department_id' => $otherDepartment->id, 'purpose' => 'Kunjungan lain']);

        $response = $this->actingAs($staff)->get(route('visits.export', 'xlsx'));

        $response->assertOk()->assertDownload('riwayat-kunjungan-'.now()->format('Y-m-d').'.xlsx');

        $rows = $this->spreadsheetRows($response);
        $cells = array_merge(...$rows);

        $this->assertSame('Riwayat kunjungan', $rows[0][0]);
        $this->assertSame('Nomor antrean', $rows[2][2]);
        $this->assertContains('Kunjungan sendiri', $cells);
        $this->assertNotContains('Kunjungan lain', $cells);
    }

    public function test_visit_pdf_export_downloads_a_pdf(): void
    {
        $admin = User::factory()->admin()->create();
        Visit::factory()->create();

        $response = $this->actingAs($admin)->get(route('visits.export', ['format' => 'pdf', 'year' => now()->year]));

        $response->assertOk()
            ->assertHeader('content-type', 'application/pdf')
            ->assertDownload('riwayat-kunjungan-'.now()->format('Y-m-d').'.pdf');
        $this->assertStringStartsWith('%PDF', (string) $response->getContent());
    }

    public function test_unknown_export_format_is_not_found(): void
    {
        $admin = User::factory()->admin()->create();

        $this->actingAs($admin)->get('/visits/export/csv')->assertNotFound();
        $this->actingAs($admin)->get('/visitors/export/csv')->assertNotFound();
    }

    public function test_admin_can_export_visitors_to_excel_with_search_filter(): void
    {
        $admin = User::factory()->admin()->create();
        $siti = Visitor::factory()->create(['name' => 'Siti Aminah', 'origin' => 'Dinas A']);
        Visitor::factory()->create(['name' => 'Budi Santoso', 'origin' => 'Dinas B']);
        Visit::factory()->count(2)->sequence(['queue_number' => 1], ['queue_number' => 2])->create(['visitor_id' => $siti->id]);

        $response = $this->actingAs($admin)->get(route('visitors.export', ['format' => 'xlsx', 'search' => 'Siti']));

        $response->assertOk()->assertDownload('data-tamu-'.now()->format('Y-m-d').'.xlsx');

        $rows = $this->spreadsheetRows($response);

        $this->assertCount(4, $rows);
        $this->assertSame('Siti Aminah', $rows[3][1]);
        $this->assertSame(2, (int) $rows[3][6]);
    }

    public function test_admin_can_export_visitors_to_pdf(): void
    {
        $admin = User::factory()->admin()->create();
        Visitor::factory()->create();

        $response = $this->actingAs($admin)->get(route('visitors.export', 'pdf'));

        $response->assertOk()->assertHeader('content-type', 'application/pdf');
    }

    public function test_staff_cannot_export_visitors(): void
    {
        $staff = User::factory()->staff(Department::factory()->create())->create();

        $this->actingAs($staff)->get(route('visitors.export', 'xlsx'))->assertForbidden();
    }
}
