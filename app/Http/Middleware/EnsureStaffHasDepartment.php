<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class EnsureStaffHasDepartment
{
    public function handle(Request $request, Closure $next): Response
    {
        $user = $request->user();

        abort_if($user && ! $user->isAdmin() && ! $user->department_id, 403, 'Akun staff belum memiliki departemen.');

        return $next($request);
    }
}
