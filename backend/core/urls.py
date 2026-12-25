from django.conf import settings
from django.conf.urls.static import static
from django.contrib import admin

# ===========================================================
from django.http import HttpResponse
from django.urls import path

from herramientas.api import api


# Vista temporal de desarrollo para evitar un error 404 al entrar a la raíz http://localhost:8000/
# (Retirar en producción cuando el proxy inverso sirva el frontend de React en '/')
def pagina_bienvenida(request):
    return HttpResponse(
        "<h1>¡Bienvenido a la raíz de la API!</h1>"
        "<p>Usa las siguientes rutas para navegar:"
        '<p><a href="/admin/">http://localhost:8000/admin/</a></p>'
        '<p><a href="/api/docs">http://localhost:8000/api/docs</a></p>'
        '<p><a href="/api/openapi.json">http://localhost:8000/api/openapi.json</a></p>'
    )


# ===========================================================

urlpatterns = [
    path("admin/", admin.site.urls),
    path("api/", api.urls),  # Expone /api/docs, /api/token/pair, /api/sistema/me, etc.
    # ===========================================================
    # Ruta raíz temporal de desarrollo (eliminar antes de desplegar en producción)
    path("", pagina_bienvenida, name="home"),
    # ===========================================================
]

# Sirve archivos subidos por usuarios (fotos) en desarrollo
if settings.DEBUG:
    urlpatterns += static(settings.MEDIA_URL, document_root=settings.MEDIA_ROOT)
