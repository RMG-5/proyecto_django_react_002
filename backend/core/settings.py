import os
import environ
from pathlib import Path
from datetime import timedelta

# Ruta raíz absoluta del proyecto backend (carpeta donde vive manage.py)
BASE_DIR = Path(__file__).resolve().parent.parent

# Inicializa el gestor de variables de entorno y lee el archivo local .env si existe
env = environ.Env()
environ.Env.read_env(os.path.join(BASE_DIR, '.env'))

# Clave criptográfica secreta de Django (obligatoria en .env; nunca debe subirse a GitHub)
SECRET_KEY = env('SECRET_KEY')

# Modo de depuración: True en desarrollo local, False en producción (por defecto False por seguridad)
DEBUG = env.bool('DEBUG', default=False)

# Lista de dominios o IPs autorizados para servir la aplicación (separados por coma en .env)
ALLOWED_HOSTS = env.list('ALLOWED_HOSTS', default=['localhost', '127.0.0.1'])

# Aplicaciones registradas en el proyecto
INSTALLED_APPS = [
    'django.contrib.admin',
    'django.contrib.auth',
    'django.contrib.contenttypes',
    'django.contrib.sessions',
    'django.contrib.messages',
    'django.contrib.staticfiles',
    # Librerías de terceros y aplicación principal del negocio
    'corsheaders',                # Permite peticiones HTTP desde el origen del frontend
    'ninja_extra',                # Extiende Django Ninja con decoradores y controladores adicionales
    'ninja_jwt',                  # Autenticación JWT para Django Ninja
    'ninja_jwt.token_blacklist',  # Permite invalidar refresh tokens al hacer logout
    'herramientas',               # Aplicación principal del negocio
]

# Modelo de usuario personalizado para el sistema de control de inventario y resguardos
AUTH_USER_MODEL = 'herramientas.Usuario'

# Cadena de middlewares ejecutados en cada petición HTTP (el orden es estricto)
MIDDLEWARE = [
    'django.middleware.security.SecurityMiddleware',
    'whitenoise.middleware.WhiteNoiseMiddleware',  # Sirve archivos estáticos directamente sin depender de Nginx/Apache
    'corsheaders.middleware.CorsMiddleware',       # Debe ir antes de CommonMiddleware para responder cabeceras CORS
    'django.contrib.sessions.middleware.SessionMiddleware',
    'django.middleware.common.CommonMiddleware',
    'django.middleware.csrf.CsrfViewMiddleware',
    'django.contrib.auth.middleware.AuthenticationMiddleware',
    'django.contrib.messages.middleware.MessageMiddleware',
    'django.middleware.clickjacking.XFrameOptionsMiddleware',
]

# Módulo principal de enrutamiento de URLs
ROOT_URLCONF = 'core.urls'

# Configuración del motor de plantillas (necesario para el panel /admin/ y la API navegable)
TEMPLATES = [
    {
        'BACKEND': 'django.template.backends.django.DjangoTemplates',
        'DIRS': [],
        'APP_DIRS': True,
        'OPTIONS': {
            'context_processors': [
                'django.template.context_processors.request',
                'django.contrib.auth.context_processors.auth',
                'django.contrib.messages.context_processors.messages',
            ],
        },
    },
]

# Punto de entrada WSGI para servidores de producción (ej. Gunicorn)
WSGI_APPLICATION = 'core.wsgi.application'

# Conexión a base de datos mediante URL en .env
DATABASES = {
    'default': env.db('DATABASE_URL')
}

# Tipo de clave primaria autoincremental por defecto para los modelos de Django
DEFAULT_AUTO_FIELD = 'django.db.models.BigAutoField'

# Validadores nativos de seguridad para contraseñas de usuarios (evita claves débiles o iguales al username)
AUTH_PASSWORD_VALIDATORS = [
    {
        'NAME': 'django.contrib.auth.password_validation.UserAttributeSimilarityValidator',
    },
    {
        'NAME': 'django.contrib.auth.password_validation.MinimumLengthValidator',
    },
    {
        'NAME': 'django.contrib.auth.password_validation.CommonPasswordValidator',
    },
    {
        'NAME': 'django.contrib.auth.password_validation.NumericPasswordValidator',
    },
]

# Configuración regional: español de México y zona horaria oficial del centro del país
LANGUAGE_CODE = 'es-mx'
TIME_ZONE = 'America/Mexico_City'
USE_I18N = True
USE_TZ = True  # Guarda todas las fechas en UTC en la BD y las convierte a hora local al mostrarlas

# Rutas y almacenamiento de archivos estáticos
STATIC_URL = '/static/'
STATIC_ROOT = os.path.join(BASE_DIR, 'staticfiles')

# Archivos subidos por los usuarios (fotos)
MEDIA_URL = '/media/'
MEDIA_ROOT = os.path.join(BASE_DIR, 'media')

# Configuración de caché: usa Redis si REDIS_URL está definida, o memoria local como respaldo
REDIS_URL = env('REDIS_URL', default=None)

if REDIS_URL:
    CACHES = {
        'default': {
            'BACKEND': 'django.core.cache.backends.redis.RedisCache',
            'LOCATION': REDIS_URL,
        }
    }
else:
    CACHES = {
        'default': {
            'BACKEND': 'django.core.cache.backends.locmem.LocMemCache',
        }
    }

# Configuración de WhiteNoise para compresión y cacheo eficiente de estáticos en producción
STORAGES = {
    "staticfiles": {
        "BACKEND": (
            "django.contrib.staticfiles.storage.StaticFilesStorage"
            if DEBUG
            else "whitenoise.storage.CompressedManifestStaticFilesStorage"
        ),
    },
}

# Permite enviar la cabecera Referer en peticiones de mismo origen o degradación HTTPS -> HTTP
SECURE_REFERRER_POLICY = "no-referrer-when-downgrade"

# Configuración de correo electrónico: en desarrollo se imprimen los correos en la consola 
EMAIL_BACKEND = 'django.core.mail.backends.console.EmailBackend'

# Orígenes permitidos para consumir la API desde el navegador (ej. http://localhost:5173 en desarrollo)
CORS_ALLOWED_ORIGINS = env.list('CORS_ALLOWED_ORIGINS', default=[])

# Orígenes confiables para validación CSRF en formularios (ej. panel /admin/ bajo dominio HTTPS)
CSRF_TRUSTED_ORIGINS = env.list('CSRF_TRUSTED_ORIGINS', default=[])

# Configuración de autenticación JWT para Django Ninja (ninja_jwt)
NINJA_JWT = {
    'ACCESS_TOKEN_LIFETIME': timedelta(minutes=15),   # Token de acceso corto por seguridad
    'REFRESH_TOKEN_LIFETIME': timedelta(days=7),      # Mantiene la sesión activa 7 días
    'ROTATE_REFRESH_TOKENS': True,                    # Entrega un nuevo refresh token al renovar
    'BLACKLIST_AFTER_ROTATION': True,                 # Invalida el refresh token anterior automáticamente
    'UPDATE_LAST_LOGIN': True,                        # Actualiza el campo last_login del usuario en Django

    'ALGORITHM': 'HS256',                             
    'SIGNING_KEY': SECRET_KEY,
    'AUTH_HEADER_TYPES': ('Bearer',),                 # El frontend enviará: Authorization: Bearer <token>
    'USER_ID_FIELD': 'id',
    'USER_ID_CLAIM': 'user_id',
}

# --- SEGURIDAD EN PRODUCCIÓN (Solo se activa automáticamente cuando DEBUG=False) ---
if not DEBUG:
    # Indica a Django que confíe en el encabezado HTTPS enviado por el proxy inverso (Nginx / Caddy / Render)
    SECURE_PROXY_SSL_HEADER = ('HTTP_X_FORWARDED_PROTO', 'https')

    # Redirige cualquier petición HTTP insegura a HTTPS automáticamente
    SECURE_SSL_REDIRECT = True

    # Restringe las cookies de sesión y CSRF para que viajen únicamente cifradas sobre HTTPS
    SESSION_COOKIE_SECURE = True
    CSRF_COOKIE_SECURE = True

    # HSTS: instruye al navegador a recordar durante 1 año (31,536,000s) que este dominio solo acepta HTTPS
    SECURE_HSTS_SECONDS = 31536000
    SECURE_HSTS_INCLUDE_SUBDOMAINS = True
    SECURE_HSTS_PRELOAD = True

    # Evita que el navegador adivine el tipo MIME de los archivos (protección contra ataques XSS)
    SECURE_CONTENT_TYPE_NOSNIFF = True
