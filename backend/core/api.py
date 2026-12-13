from django.conf import settings
from ninja import Router
from ninja.throttling import AnonRateThrottle
from ninja_extra import NinjaExtraAPI
from ninja_jwt.authentication import JWTAuth
from ninja_jwt.controller import NinjaJWTDefaultController

# 1. Limitador de peticiones contra fuerza bruta (usa el caché de Redis definido en settings.py)
class LoginThrottle(AnonRateThrottle):
    rate = '5/m'  # Máximo 5 intentos por minuto desde la misma IP

# 2. Instancia principal de la API
api = NinjaExtraAPI(
    title="API Control de Herramienta",
    version="1.0.0",
    description="Backend para control de herramientas (PC y Móvil)",
    # Protege todas las rutas por defecto exigiendo 'Authorization: Bearer <token>'
    auth=JWTAuth(),
    # Desactiva la documentación pública Swagger (/api/docs) automáticamente en producción
    docs_url="/docs" if settings.DEBUG else None,
)

# 3. Registra los endpoints automáticos de JWT (/api/token/pair, /api/token/refresh, /api/token/verify)
# Nota: NinjaJWTDefaultController marca automáticamente estas rutas con auth=None para permitir el login
api.register_controllers(NinjaJWTDefaultController)

# --- EJEMPLO DE ROUTER PÚBLICO vs PROTEGIDO ---
health_router = Router()

# Ruta pública de prueba (auth=None anula el JWTAuth global solo para este endpoint)
@health_router.get("/ping", auth=None, throttle=[LoginThrottle()])
def ping(request):
    return {
        "status": "ok", 
        "mensaje": "Servidor funcionando correctamente"
    }

# Ruta protegida de prueba (exige token válido y devuelve los datos del usuario autenticado)
@health_router.get("/me")
def perfil_actual(request):
    usuario = request.user
    return {
        "id": usuario.id,
        "username": usuario.username,
        "nombre_completo": usuario.get_full_name() or usuario.username,
        "email": usuario.email,
        "rol": usuario.rol,
        "numero_empleado": usuario.numero_empleado,
        "tiene_adeudos_pendientes": usuario.tiene_adeudos_pendientes,
    }

api.add_router("/sistema", health_router)
