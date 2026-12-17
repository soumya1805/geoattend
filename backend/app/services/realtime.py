from typing import Dict, List, Any, Optional
import json
import asyncio
from fastapi import WebSocket
from sqlalchemy.orm import Session

from app.models.workforce import Notification
from app.models.user import UserRole


class ConnectionManager:
    """
    Manages authenticated WebSocket connections for live admin dashboard updates
    and employee real-time notifications.
    """

    def __init__(self):
        # user_id -> list of active WebSocket connections
        self.user_connections: Dict[int, List[WebSocket]] = {}
        self.admin_connections: List[WebSocket] = []

    async def connect(self, websocket: WebSocket, user_id: int, role: str) -> None:
        await websocket.accept()
        self.user_connections.setdefault(user_id, []).append(websocket)
        if role == UserRole.ADMIN.value or role == "ADMIN":
            if websocket not in self.admin_connections:
                self.admin_connections.append(websocket)

    def disconnect(self, websocket: WebSocket, user_id: int) -> None:
        conns = self.user_connections.get(user_id, [])
        if websocket in conns:
            conns.remove(websocket)
        if not conns and user_id in self.user_connections:
            del self.user_connections[user_id]
        if websocket in self.admin_connections:
            self.admin_connections.remove(websocket)

    async def broadcast_to_admins(self, event_type: str, payload: Dict[str, Any]) -> None:
        message = json.dumps({"event": event_type, "data": payload}, default=str)
        dead: List[WebSocket] = []
        for ws in list(self.admin_connections):
            try:
                await ws.send_text(message)
            except Exception:
                dead.append(ws)
        for ws in dead:
            if ws in self.admin_connections:
                self.admin_connections.remove(ws)

    async def send_to_user(self, user_id: int, event_type: str, payload: Dict[str, Any]) -> None:
        conns = list(self.user_connections.get(user_id, []))
        if not conns:
            return
        message = json.dumps({"event": event_type, "data": payload}, default=str)
        for ws in conns:
            try:
                await ws.send_text(message)
            except Exception:
                self.disconnect(ws, user_id)

    def dispatch_async(self, coro) -> None:
        """Schedule an async broadcast safely from sync or async FastAPI handlers."""
        try:
            loop = asyncio.get_running_loop()
            loop.create_task(coro)
        except RuntimeError:
            # No active event loop (e.g. sync handler or test); close coroutine cleanly
            coro.close()


ws_manager = ConnectionManager()


def create_notification(
    db: Session,
    title: str,
    message: str,
    category: str = "SYSTEM",
    recipient_user_id: Optional[int] = None,
    target_role: Optional[str] = "ADMIN",
    related_type: Optional[str] = None,
    related_id: Optional[str] = None,
) -> Notification:
    """Persist a Notification record and schedule real-time WebSocket dispatch."""
    notif = Notification(
        recipient_user_id=recipient_user_id,
        target_role=target_role,
        category=category,
        title=title,
        message=message,
        related_type=related_type,
        related_id=related_id,
        is_read=False,
    )
    db.add(notif)
    db.commit()
    db.refresh(notif)

    event_payload = {
        "id": notif.id,
        "category": notif.category,
        "title": notif.title,
        "message": notif.message,
        "related_type": notif.related_type,
        "related_id": notif.related_id,
        "created_at": notif.created_at.isoformat(),
    }

    if target_role == "ADMIN":
        ws_manager.dispatch_async(ws_manager.broadcast_to_admins("notification", event_payload))
    if recipient_user_id is not None:
        ws_manager.dispatch_async(ws_manager.send_to_user(recipient_user_id, "notification", event_payload))

    return notif
