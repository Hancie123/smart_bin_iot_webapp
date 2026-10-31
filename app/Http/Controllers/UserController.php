<?php

namespace App\Http\Controllers;

use App\Models\User;
use App\Support\Audit;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Rules\Password;
use Inertia\Inertia;
use Inertia\Response;

class UserController extends Controller
{
    /**
     * Roles managed here. Drivers have their own page, with trucks and shifts.
     */
    protected const ROLES = [User::ROLE_ADMIN, User::ROLE_VIEWER];

    public function index(Request $request): Response
    {
        return Inertia::render('Users', [
            'users' => User::where('role', '!=', User::ROLE_DRIVER)->orderBy('name')->get()->map(fn (User $user) => [
                ...$user->only('id', 'name', 'email', 'role'),
                'createdAt' => $user->created_at?->toIso8601ZuluString(),
                'isSelf' => $user->is($request->user()),
            ]),
            'roles' => self::ROLES,
        ]);
    }

    public function store(Request $request): RedirectResponse
    {
        $data = $request->validate([
            'name' => ['required', 'string', 'max:255'],
            'email' => ['required', 'email', 'max:255', 'unique:users,email'],
            'role' => ['required', Rule::in(self::ROLES)],
            'password' => ['required', Password::min(10)],
        ]);

        $user = DB::transaction(function () use ($data) {
            $user = User::create($data);
            Audit::log('user.created', "Created {$user->role} account for {$user->email}", ['user_id' => $user->id]);

            return $user;
        });

        return back()->with('success', "Account created for {$user->name}.");
    }

    public function update(Request $request, User $user): RedirectResponse
    {
        abort_if($user->isDriver(), 404);

        $data = $request->validate([
            'name' => ['required', 'string', 'max:255'],
            'email' => ['required', 'email', 'max:255', Rule::unique('users', 'email')->ignore($user)],
            'role' => ['required', Rule::in(self::ROLES)],
            'password' => ['nullable', Password::min(10)],
        ]);

        // Never let the last admin demote themselves out of the admin area.
        if ($user->isAdmin() && $data['role'] !== User::ROLE_ADMIN && User::where('role', User::ROLE_ADMIN)->count() === 1) {
            return back()->withErrors(['role' => 'At least one admin account is required.']);
        }

        $changes = array_keys(array_diff_assoc(collect($data)->except('password')->all(), $user->only('name', 'email', 'role')));
        $user->fill(collect($data)->except('password')->all());
        if (filled($data['password'] ?? null)) {
            $user->password = $data['password'];
            $changes[] = 'password';
        }

        DB::transaction(function () use ($user, $changes) {
            $user->save();
            Audit::log('user.updated', "Updated account {$user->email}", ['user_id' => $user->id, 'changed' => $changes]);
        });

        return back()->with('success', "{$user->name} saved.");
    }

    public function destroy(Request $request, User $user): RedirectResponse
    {
        abort_if($user->isDriver(), 404);

        if ($user->is($request->user())) {
            return back()->withErrors(['user' => 'You cannot delete your own account.']);
        }

        DB::transaction(function () use ($user) {
            $user->delete();
            Audit::log('user.deleted', "Deleted account {$user->email}", ['user_id' => $user->id]);
        });

        return back()->with('success', "{$user->name}'s account was deleted.");
    }
}
