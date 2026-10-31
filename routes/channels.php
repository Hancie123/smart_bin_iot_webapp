<?php

use App\Models\User;
use Illuminate\Support\Facades\Broadcast;

Broadcast::channel('App.Models.User.{id}', function ($user, $id) {
    return (int) $user->id === (int) $id;
});

// Live sensor activity and alerts: every signed-in user may listen.
Broadcast::channel('smart_bin', fn (User $user) => true);
