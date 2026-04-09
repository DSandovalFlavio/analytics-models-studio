"""WebSocket endpoints for real-time log streaming and global events."""

from __future__ import annotations

import asyncio
import json
from datetime import datetime, timezone

from fastapi import APIRouter, WebSocket, WebSocketDisconnect

from ams.services.executor import get_engine

router = APIRouter(tags=["websocket"])


@router.websocket("/ws/logs/{execution_id}")
async def ws_log_stream(websocket: WebSocket, execution_id: str):
    """Stream log lines for a specific execution in real time."""
    await websocket.accept()

    # Create an asyncio queue to bridge sync callbacks → async websocket
    log_queue: asyncio.Queue = asyncio.Queue()

    def on_log_line(line: str):
        try:
            log_queue.put_nowait(line)
        except asyncio.QueueFull:
            pass

    engine = get_engine()
    engine.register_log_callback(execution_id, on_log_line)

    try:
        while True:
            try:
                line = await asyncio.wait_for(log_queue.get(), timeout=30.0)
                await websocket.send_json({
                    "type": "log_line",
                    "payload": {
                        "execution_id": execution_id,
                        "line": line,
                        "timestamp": datetime.now(timezone.utc).isoformat(),
                    },
                })
            except asyncio.TimeoutError:
                # Send heartbeat to keep connection alive
                await websocket.send_json({"type": "heartbeat", "payload": {}})
            except WebSocketDisconnect:
                break
    finally:
        engine.unregister_log_callback(execution_id, on_log_line)


@router.websocket("/ws/events")
async def ws_global_events(websocket: WebSocket):
    """Stream global events (job started, finished, queued, etc.)."""
    await websocket.accept()

    event_queue: asyncio.Queue = asyncio.Queue()

    def on_event(event_type: str, payload: dict):
        try:
            event_queue.put_nowait({"type": event_type, "payload": payload})
        except asyncio.QueueFull:
            pass

    engine = get_engine()
    engine.register_event_callback(on_event)

    try:
        while True:
            try:
                event = await asyncio.wait_for(event_queue.get(), timeout=30.0)
                event["payload"]["timestamp"] = datetime.now(timezone.utc).isoformat()
                await websocket.send_json(event)
            except asyncio.TimeoutError:
                await websocket.send_json({"type": "heartbeat", "payload": {}})
            except WebSocketDisconnect:
                break
    finally:
        engine.unregister_event_callback(on_event)
