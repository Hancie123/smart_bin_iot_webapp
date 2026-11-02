<?php

namespace App\Http\Controllers;

use App\Models\DriverMessage;
use App\Models\User;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

class DispatchController extends Controller
{
    /**
     * Messages shown in an open conversation; older ones are rarely needed on the road.
     */
    protected const THREAD_LENGTH = 100;

    /**
     * The dispatch inbox: every driver's conversation, the busiest first, with the selected
     * one open. Opening a conversation marks the driver's messages as read.
     */
    public function index(Request $request): Response
    {
        $drivers = User::where('role', User::ROLE_DRIVER)
            ->with(['latestMessage', 'truck:id,name,plate,driver_id', 'activeShift:id,user_id'])
            ->withCount(['messages as unread_count' => fn ($q) => $q->where('from', DriverMessage::FROM_DRIVER)->whereNull('read_at')])
            ->orderBy('name')
            ->get()
            // Conversations with messages first, newest on top; drivers never written to after.
            ->sortByDesc(fn (User $driver) => $driver->latestMessage?->id ?? 0)
            ->values();

        $selected = $drivers->firstWhere('id', $request->integer('driver')) ?? $drivers->first(fn (User $driver) => $driver->latestMessage !== null);

        $messages = collect();
        if ($selected) {
            $selected->messages()->where('from', DriverMessage::FROM_DRIVER)->whereNull('read_at')->update(['read_at' => now()]);
            $selected->unread_count = 0;
            $messages = $selected->messages()->with('sender:id,name')->latest('id')->limit(self::THREAD_LENGTH)->get()->reverse()->values();
        }

        return Inertia::render('Dispatch', [
            'conversations' => $drivers->map(fn (User $driver) => [
                'id' => $driver->id,
                'name' => $driver->name,
                'phone' => $driver->phone,
                'truck' => $driver->truck ? "{$driver->truck->name} · {$driver->truck->plate}" : null,
                'onShift' => $driver->activeShift !== null,
                'unread' => $driver->unread_count,
                'last' => $driver->latestMessage ? [
                    'body' => $driver->latestMessage->body,
                    'from' => $driver->latestMessage->from,
                    'createdAt' => $driver->latestMessage->created_at->toIso8601ZuluString(),
                ] : null,
            ]),
            'selectedId' => $selected?->id,
            'messages' => $messages->map(fn (DriverMessage $message) => [
                'id' => $message->id,
                'body' => $message->body,
                'from' => $message->from,
                'sender' => $message->sender?->name,
                'createdAt' => $message->created_at->toIso8601ZuluString(),
                'readAt' => $message->read_at?->toIso8601ZuluString(),
            ]),
        ]);
    }

    /**
     * Reply to a driver. They get a push notification that opens the conversation in the app.
     */
    public function reply(Request $request, User $driver): RedirectResponse
    {
        abort_unless($driver->isDriver(), 404);

        $data = $request->validate([
            'body' => ['required', 'string', 'max:1000'],
        ]);

        DriverMessage::fromDispatch($driver, $request->user(), trim($data['body']));

        return redirect()->route('dispatch.index', ['driver' => $driver->id]);
    }
}
