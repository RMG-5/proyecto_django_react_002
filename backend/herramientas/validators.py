from ninja import UploadedFile
from PIL import Image, UnidentifiedImageError

MAX_UPLOAD_SIZE = 5 * 1024 * 1024  # 5 MB en bytes
ALLOWED_CONTENT_TYPES = {"image/jpeg", "image/png", "image/webp"}
ALLOWED_FORMATS = {"JPEG", "PNG", "WEBP"}


def validar_imagen_evidencia(archivo: UploadedFile) -> str | None:
    """Valida tamaño, MIME y firma real de la imagen. Devuelve str con error o None si es válida."""
    if archivo.size > MAX_UPLOAD_SIZE:
        return "La imagen supera el tamaño máximo permitido de 5 MB."

    if not archivo.content_type or archivo.content_type not in ALLOWED_CONTENT_TYPES:
        return "El archivo debe ser una imagen válida (JPG, PNG, WEBP)."

    try:
        img = Image.open(archivo)
        img.verify()

        if img.format not in ALLOWED_FORMATS:
            return (
                "El formato real de la imagen no está permitido (solo JPG, PNG, WEBP)."
            )
    except (UnidentifiedImageError, Exception):
        return "El archivo enviado está dañado o no es una imagen válida."
    finally:
        archivo.seek(0)  # Rebobina el archivo para que el modelo pueda comprimirlo

    return None
