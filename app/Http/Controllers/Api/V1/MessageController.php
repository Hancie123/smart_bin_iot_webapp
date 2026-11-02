<?php

namespace App\Http\Controllers\Api\V1;

use App\Events\DriverMessageSent;
use App\Http\Controllers\Controller;
use App\Models\DriverMessage;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class MessageController extends Controller
{
    /**
     * The driver's conversation with dispatch, newest first. Opening it marks dispatch's
     * messages as read.
     */
    public function index(Request $request): JsonResponse
    {
        $driver = $request->user();
        $messages = $driver->messages()->with('sender:id,name')->latest('id')->paginate(HistoryController::PER_PAGE);

        $driver->messages()->where('from', DriverMessage::FROM_DISPATCH)->whereNull('read_at')->update(['read_at' => now()]);

        return HistoryController::page($messages, array_map(fn (DriverMessage $message) => $message->present(), $messages->items()));
    }

    /**
     * The driver writes to dispatch. Open admin dashboards hear about it at once.
     */
    public function store(Request $request): JsonResponse
    {
        $data = $request->validate([
            'body' => ['required', 'string', 'max:1000'],
        ]);

        $driver = $request->user();
        $message = $driver->messages()->create([
            'sender_id' => $driver->id,
            'from' => DriverMessage::FROM_DRIVER,
            'body' => trim($data['body']),
        ]);

        rescue(function () use ($message, $driver) {
            broadcast(new DriverMessageSent($message->setRelation('sender', $driver)));
        }, report: false);

        return response()->json(['data' => $message->present()], 201);
    }
}
