<?php

namespace App\Http\Controllers;

use App\Enums\UserRole;
use App\Http\Requests\StoreUserRequest;
use App\Http\Requests\UpdateUserRequest;
use App\Models\Department;
use App\Models\User;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

class UserController extends Controller
{
    public function index(Request $request): Response
    {
        $users = User::query()
            ->with('department')
            ->when($request->input('search'), function ($query, string $search): void {
                $query->where(fn ($query) => $query
                    ->where('name', 'like', "%{$search}%")
                    ->orWhere('email', 'like', "%{$search}%"));
            })
            ->orderBy('name')
            ->paginate(15)
            ->withQueryString();

        return Inertia::render('users/index', [
            'users' => $users,
            'departments' => Department::query()->active()->orderBy('name')->get(['id', 'name', 'code']),
            'filters' => $request->only(['search']),
            'roles' => array_map(fn (UserRole $role) => $role->value, UserRole::cases()),
        ]);
    }

    public function store(StoreUserRequest $request): RedirectResponse
    {
        $user = User::create($request->validated());
        $user->forceFill(['email_verified_at' => now()])->save();

        $this->toastSuccess('User dibuat.');

        return back();
    }

    public function update(UpdateUserRequest $request, User $user): RedirectResponse
    {
        $data = $request->validated();

        if ($this->wouldRemoveLastAdmin($user, $data['role'])) {
            abort(403, 'Admin terakhir tidak dapat diubah menjadi staff.');
        }

        if (empty($data['password'])) {
            unset($data['password']);
        }

        $user->update($data);

        $this->toastSuccess('User diperbarui.');

        return back();
    }

    public function destroy(Request $request, User $user): RedirectResponse
    {
        if ($user->is($request->user())) {
            abort(403, 'Tidak dapat menghapus akun sendiri.');
        }

        if ($user->isAdmin() && User::query()->where('role', UserRole::Admin->value)->count() <= 1) {
            abort(403, 'Admin terakhir tidak dapat dihapus.');
        }

        $user->delete();

        $this->toastSuccess('User dihapus.');

        return back();
    }

    private function wouldRemoveLastAdmin(User $user, string $newRole): bool
    {
        return $user->isAdmin()
            && $newRole !== UserRole::Admin->value
            && User::query()->where('role', UserRole::Admin->value)->count() <= 1;
    }
}
