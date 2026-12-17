import math
from datetime import datetime, timezone
from typing import Tuple, Optional, List
from app.config import settings


def haversine_distance(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    """
    Calculate the great circle distance between two points on the Earth
    using the Haversine formula. Returns distance in meters.
    """
    R = 6371000.0

    phi1 = math.radians(lat1)
    phi2 = math.radians(lat2)
    delta_phi = math.radians(lat2 - lat1)
    delta_lambda = math.radians(lon2 - lon1)

    a = (
        math.sin(delta_phi / 2.0) ** 2
        + math.cos(phi1) * math.cos(phi2) * math.sin(delta_lambda / 2.0) ** 2
    )
    c = 2.0 * math.atan2(math.sqrt(a), math.sqrt(1.0 - a))

    distance = R * c
    return round(distance, 2)


def validate_proximity(
    user_lat: float,
    user_lon: float,
    user_accuracy: float,
    loc_lat: float,
    loc_lon: float,
    allowed_radius: float,
    max_accuracy_threshold: Optional[float] = None,
) -> Tuple[bool, float, bool, str]:
    """
    Validate whether a user's reported coordinates fall within the allowed radius
    of a target location and verify GPS signal quality.

    Returns:
        (is_eligible, distance_meters, is_accuracy_acceptable, message)
    """
    if max_accuracy_threshold is None:
        max_accuracy_threshold = settings.MAX_ACCURACY_THRESHOLD_METERS

    distance = haversine_distance(user_lat, user_lon, loc_lat, loc_lon)
    is_accuracy_acceptable = user_accuracy <= max_accuracy_threshold

    if not is_accuracy_acceptable:
        return (
            False,
            distance,
            False,
            f"GPS accuracy ({user_accuracy:.1f}m) is too poor for verified attendance (maximum allowed: {max_accuracy_threshold}m). Please move closer to an open area or retry.",
        )

    if distance <= allowed_radius:
        return (
            True,
            distance,
            True,
            f"Eligible for check-in. You are {distance:.1f}m from the location (within allowed radius of {allowed_radius}m).",
        )
    else:
        excess = distance - allowed_radius
        return (
            False,
            distance,
            True,
            f"Outside permitted perimeter. You are {distance:.1f}m away ({excess:.1f}m beyond the {allowed_radius}m allowed radius).",
        )


def detect_gps_anomalies(
    current_lat: float,
    current_lon: float,
    current_time: datetime,
    is_mock_location: bool = False,
    accuracy_meters: float = 10.0,
    prev_lat: Optional[float] = None,
    prev_lon: Optional[float] = None,
    prev_time: Optional[datetime] = None,
) -> List[str]:
    """
    Detect suspicious GPS signals such as Android mock-location flags,
    suspiciously flat (0, 0) null-island coordinates, or physically impossible travel speed.
    """
    anomalies: List[str] = []

    if is_mock_location:
        anomalies.append("MOCK_LOCATION_FLAG: Device reported simulated/mock GPS provider.")

    if abs(current_lat) < 0.0001 and abs(current_lon) < 0.0001:
        anomalies.append("NULL_ISLAND_COORDS: Coordinates reported near (0, 0).")

    if accuracy_meters <= 0.0:
        anomalies.append("SYNTHETIC_ACCURACY: Reported GPS accuracy is 0m or negative.")

    if prev_lat is not None and prev_lon is not None and prev_time is not None:
        curr_naive = current_time.replace(tzinfo=None) if current_time.tzinfo else current_time
        prev_naive = prev_time.replace(tzinfo=None) if prev_time.tzinfo else prev_time
        elapsed_seconds = abs((curr_naive - prev_naive).total_seconds())
        dist_m = haversine_distance(prev_lat, prev_lon, current_lat, current_lon)

        # Avoid division by zero; check jumps > 1km in short windows
        if elapsed_seconds >= 1.0 and dist_m > 1000.0:
            speed_mps = dist_m / elapsed_seconds
            if speed_mps > settings.MAX_TRAVEL_SPEED_MPS:
                kmh = speed_mps * 3.6
                anomalies.append(
                    f"IMPOSSIBLE_TRAVEL: Moved {dist_m/1000:.1f}km in {int(elapsed_seconds)}s ({kmh:.0f} km/h)."
                )
        elif elapsed_seconds < 1.0 and dist_m > 500.0:
            anomalies.append(f"INSTANT_TELEPORT: Coordinate jump of {dist_m:.0f}m in <1s.")

    return anomalies
