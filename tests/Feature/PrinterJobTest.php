<?php

namespace Tests\Feature;

use App\Enums\PrintJobStatus;
use App\Models\Department;
use App\Models\PrintJob;
use App\Models\Visit;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class PrinterJobTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        config(['guestbook.printer.token' => 'secret-token']);
    }

    /**
     * @return array<string, string>
     */
    private function agentHeaders(string $token = 'secret-token'): array
    {
        return ['Authorization' => 'Bearer '.$token];
    }

    public function test_kiosk_creates_a_print_job_for_todays_visit(): void
    {
        $visit = Visit::factory()->create();

        $this->postJson(route('kiosk.print', $visit->public_token))
            ->assertCreated()
            ->assertJsonPath('status', 'pending');

        $this->assertDatabaseHas('print_jobs', ['visit_id' => $visit->id, 'status' => 'pending']);
    }

    public function test_kiosk_print_is_idempotent_while_a_job_is_open(): void
    {
        $visit = Visit::factory()->create();

        $this->postJson(route('kiosk.print', $visit->public_token))->assertCreated();
        $this->postJson(route('kiosk.print', $visit->public_token))->assertCreated();

        $this->assertSame(1, PrintJob::query()->count());
    }

    public function test_kiosk_print_rejects_visits_from_previous_days(): void
    {
        $visit = Visit::factory()->create(['visit_date' => now()->subDay()->toDateString()]);

        $this->postJson(route('kiosk.print', $visit->public_token))->assertStatus(409);
    }

    public function test_agent_requests_require_a_valid_token(): void
    {
        $this->getJson(route('printer.jobs.next'))->assertUnauthorized();
        $this->getJson(route('printer.jobs.next'), $this->agentHeaders('salah'))->assertUnauthorized();
    }

    public function test_agent_is_rejected_when_no_token_is_configured(): void
    {
        config(['guestbook.printer.token' => null]);

        $this->getJson(route('printer.jobs.next'), $this->agentHeaders(''))->assertUnauthorized();
    }

    public function test_agent_receives_no_content_when_the_queue_is_empty(): void
    {
        $this->getJson(route('printer.jobs.next'), $this->agentHeaders())->assertNoContent();
    }

    public function test_agent_claims_a_job_once_and_receives_the_ticket_payload(): void
    {
        $department = Department::factory()->create(['code' => 'HMR', 'name' => 'Humas']);
        $earlier = Visit::factory()->create(['department_id' => $department->id, 'queue_number' => 1]);
        $visit = Visit::factory()->create(['department_id' => $department->id, 'queue_number' => 2]);
        $job = PrintJob::factory()->create(['visit_id' => $visit->id]);

        $this->getJson(route('printer.jobs.next'), $this->agentHeaders())
            ->assertOk()
            ->assertJsonPath('id', $job->id)
            ->assertJsonPath('queue_label', 'HMR-002')
            ->assertJsonPath('department', 'Humas')
            ->assertJsonPath('waiting_ahead', 1)
            ->assertJsonMissingPath('visitor');

        $this->assertSame(PrintJobStatus::Printing, $job->fresh()->status);
        $this->assertSame(1, $job->fresh()->attempts);
        $this->assertNotNull($earlier);

        $this->getJson(route('printer.jobs.next'), $this->agentHeaders())->assertNoContent();
    }

    public function test_stale_printing_job_is_claimed_again_until_attempts_run_out(): void
    {
        $job = PrintJob::factory()->create([
            'status' => PrintJobStatus::Printing,
            'attempts' => 1,
            'claimed_at' => now()->subMinutes(5),
        ]);

        $this->getJson(route('printer.jobs.next'), $this->agentHeaders())
            ->assertOk()
            ->assertJsonPath('id', $job->id);

        $this->assertSame(2, $job->fresh()->attempts);

        PrintJob::query()->whereKey($job->id)->update(['attempts' => 3, 'claimed_at' => now()->subMinutes(5)]);

        $this->getJson(route('printer.jobs.next'), $this->agentHeaders())->assertNoContent();
        $this->assertSame(PrintJobStatus::Failed, $job->fresh()->status);
    }

    public function test_agent_can_acknowledge_printed_and_failed_jobs(): void
    {
        $printed = PrintJob::factory()->create(['status' => PrintJobStatus::Printing, 'attempts' => 1]);
        $failedOnce = PrintJob::factory()->create(['status' => PrintJobStatus::Printing, 'attempts' => 1]);
        $failedFinal = PrintJob::factory()->create(['status' => PrintJobStatus::Printing, 'attempts' => 3]);

        $this->postJson(route('printer.jobs.ack', $printed), ['status' => 'printed'], $this->agentHeaders())->assertOk();
        $this->postJson(route('printer.jobs.ack', $failedOnce), ['status' => 'failed', 'error' => 'Kertas habis'], $this->agentHeaders())->assertOk();
        $this->postJson(route('printer.jobs.ack', $failedFinal), ['status' => 'failed'], $this->agentHeaders())->assertOk();

        $this->assertSame(PrintJobStatus::Printed, $printed->fresh()->status);
        $this->assertNotNull($printed->fresh()->printed_at);
        $this->assertSame(PrintJobStatus::Pending, $failedOnce->fresh()->status);
        $this->assertSame('Kertas habis', $failedOnce->fresh()->error);
        $this->assertSame(PrintJobStatus::Failed, $failedFinal->fresh()->status);
    }

    public function test_ack_validates_status(): void
    {
        $job = PrintJob::factory()->create();

        $this->postJson(route('printer.jobs.ack', $job), ['status' => 'whatever'], $this->agentHeaders())
            ->assertUnprocessable();
    }
}
