import os
import uuid
from datetime import datetime, timezone
from io import BytesIO
from typing import Optional, Tuple
from PIL import Image
from fastapi import HTTPException, UploadFile, status
from app.config import settings


class StorageService:
    """
    Private photo storage service. Supports local filesystem storage
    with private access control, and S3-compatible cloud object storage.
    """

    ALLOWED_IMAGE_FORMATS = {"JPEG", "JPG", "PNG", "WEBP"}
    ALLOWED_MIME_TYPES = {
        "image/jpeg": "JPEG",
        "image/jpg": "JPEG",
        "image/png": "PNG",
        "image/webp": "WEBP",
    }

    def __init__(self):
        self.backend = settings.STORAGE_BACKEND
        self.local_dir = os.path.abspath(settings.LOCAL_STORAGE_DIR)
        if self.backend == "local":
            os.makedirs(self.local_dir, exist_ok=True)

    def validate_and_process_image(self, file_bytes: bytes, filename: str) -> Tuple[str, str]:
        """
        Validate file size, ensure it is a real decodable image (protect against
        polyglot or malicious file uploads), and return (format, extension).
        """
        if len(file_bytes) > settings.MAX_UPLOAD_SIZE_BYTES:
            max_mb = settings.MAX_UPLOAD_SIZE_BYTES / (1024 * 1024)
            raise HTTPException(
                status_code=status.HTTP_413_CONTENT_TOO_LARGE,
                detail=f"Uploaded photo exceeds maximum allowed size of {max_mb:.0f}MB."
            )

        if len(file_bytes) == 0:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Empty photo upload. Please capture and submit a valid image."
            )

        try:
            image = Image.open(BytesIO(file_bytes))
            image.verify()  # Verify image integrity without decoding full pixels
            img_format = (image.format or "").upper()
        except Exception:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Invalid or corrupted image file. Please capture a real photograph."
            )

        if img_format not in self.ALLOWED_IMAGE_FORMATS:
            allowed = ", ".join(self.ALLOWED_IMAGE_FORMATS)
            raise HTTPException(
                status_code=status.HTTP_415_UNSUPPORTED_MEDIA_TYPE,
                detail=f"Unsupported image format '{img_format}'. Supported formats: {allowed}."
            )

        ext = "jpg" if img_format == "JPEG" else img_format.lower()
        return img_format, ext

    async def save_photo(self, upload_file: UploadFile, user_id: int) -> str:
        """
        Read, validate, and store a photograph privately.
        Returns the unique storage key.
        """
        file_bytes = await upload_file.read()
        _, ext = self.validate_and_process_image(file_bytes, upload_file.filename or "photo.jpg")

        now = datetime.now(timezone.utc)
        unique_id = uuid.uuid4().hex
        # Storage key hierarchy: photos/{user_id}/{year}/{month}/{unique_id}.{ext}
        storage_key = f"photos/{user_id}/{now.year}/{now.month:02d}/{unique_id}.{ext}"

        if self.backend == "s3" and settings.S3_BUCKET_NAME:
            self._save_to_s3(storage_key, file_bytes, upload_file.content_type or f"image/{ext}")
        else:
            self._save_to_local(storage_key, file_bytes)

        return storage_key

    def _safe_local_path(self, storage_key: str) -> str:
        resolved = os.path.abspath(os.path.join(self.local_dir, os.path.normpath(storage_key)))
        if not resolved.startswith(self.local_dir + os.sep) and resolved != self.local_dir:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid storage key path.")
        return resolved

    def _save_to_local(self, storage_key: str, file_bytes: bytes) -> None:
        target_path = self._safe_local_path(storage_key)
        os.makedirs(os.path.dirname(target_path), exist_ok=True)
        with open(target_path, "wb") as f:
            f.write(file_bytes)

    def _get_s3_client(self):
        import boto3
        return boto3.client(
            "s3",
            region_name=settings.S3_REGION,
            endpoint_url=settings.S3_ENDPOINT_URL,
            aws_access_key_id=settings.S3_ACCESS_KEY,
            aws_secret_access_key=settings.S3_SECRET_KEY,
        )

    def _save_to_s3(self, storage_key: str, file_bytes: bytes, content_type: str) -> None:
        try:
            client = self._get_s3_client()
            client.put_object(
                Bucket=settings.S3_BUCKET_NAME,
                Key=storage_key,
                Body=file_bytes,
                ContentType=content_type,
                ServerSideEncryption="AES256",
            )
        except Exception as e:
            raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                detail=f"Cloud storage failure: {str(e)}"
            )

    def get_local_photo_path(self, storage_key: str) -> Optional[str]:
        target_path = self._safe_local_path(storage_key)
        if os.path.exists(target_path):
            return target_path
        return None

    def get_photo_bytes(self, storage_key: str) -> Optional[Tuple[bytes, str]]:
        """Retrieve raw photo bytes and media type from either local or S3 storage."""
        ext = os.path.splitext(storage_key)[1].lower()
        media_types = {
            ".jpg": "image/jpeg",
            ".jpeg": "image/jpeg",
            ".png": "image/png",
            ".webp": "image/webp",
        }
        media_type = media_types.get(ext, "image/jpeg")

        if self.backend == "s3" and settings.S3_BUCKET_NAME:
            try:
                client = self._get_s3_client()
                obj = client.get_object(Bucket=settings.S3_BUCKET_NAME, Key=storage_key)
                return obj["Body"].read(), obj.get("ContentType", media_type)
            except Exception:
                return None

        local_path = self.get_local_photo_path(storage_key)
        if local_path:
            with open(local_path, "rb") as f:
                return f.read(), media_type
        return None

    def delete_photo(self, storage_key: str) -> bool:
        if self.backend == "s3" and settings.S3_BUCKET_NAME:
            try:
                client = self._get_s3_client()
                client.delete_object(Bucket=settings.S3_BUCKET_NAME, Key=storage_key)
                return True
            except Exception:
                return False
        target_path = self._safe_local_path(storage_key)
        if os.path.exists(target_path):
            os.remove(target_path)
            return True
        return False


storage_service = StorageService()
