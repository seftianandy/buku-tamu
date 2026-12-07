<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('visits', function (Blueprint $table) {
            $table->id();
            $table->foreignId('visitor_id')->constrained()->cascadeOnDelete();
            $table->foreignId('department_id')->constrained()->restrictOnDelete();
            $table->string('purpose');
            $table->date('visit_date');
            $table->unsignedInteger('queue_number');
            $table->string('queue_label', 20);
            $table->string('status')->default('waiting');
            $table->string('check_in_method')->default('face');
            $table->timestamp('checked_in_at');
            $table->timestamp('serving_started_at')->nullable();
            $table->timestamp('completed_at')->nullable();
            $table->foreignId('served_by')->nullable()->constrained('users')->nullOnDelete();
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->uuid('public_token')->unique();
            $table->timestamps();

            $table->unique(['department_id', 'visit_date', 'queue_number']);
            $table->index('visit_date');
            $table->index(['visitor_id', 'visit_date']);
            $table->index(['department_id', 'visit_date', 'status']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('visits');
    }
};
