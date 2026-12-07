<?php

namespace App\Http\Controllers;

use App\Http\Requests\DepartmentRequest;
use App\Models\Department;
use Illuminate\Http\RedirectResponse;
use Inertia\Inertia;
use Inertia\Response;

class DepartmentController extends Controller
{
    public function index(): Response
    {
        return Inertia::render('departments/index', [
            'departments' => Department::query()
                ->withCount(['users', 'visits'])
                ->orderBy('name')
                ->get(),
        ]);
    }

    public function store(DepartmentRequest $request): RedirectResponse
    {
        Department::create($request->validated());

        $this->toastSuccess('Department dibuat.');

        return back();
    }

    public function update(DepartmentRequest $request, Department $department): RedirectResponse
    {
        $department->update($request->validated());

        $this->toastSuccess('Department diperbarui.');

        return back();
    }

    public function destroy(Department $department): RedirectResponse
    {
        if ($department->users()->exists() || $department->visits()->exists()) {
            return back()->withErrors([
                'department' => 'Department masih memiliki user atau riwayat kunjungan.',
            ]);
        }

        $department->delete();

        $this->toastSuccess('Department dihapus.');

        return back();
    }
}
