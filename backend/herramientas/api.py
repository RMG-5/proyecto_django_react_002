from typing import Annotated

from django.conf import settings
from django.core.exceptions import ValidationError
from django.db.models import Q
from django.shortcuts import get_object_or_404
from ninja import File
from ninja.errors import HttpError
from ninja.files import UploadedFile
from ninja_extra import NinjaExtraAPI
from ninja_jwt.authentication import JWTAuth
from ninja_jwt.controller import NinjaJWTDefaultController

from . import services
from .api_oficina import router as oficina_router
from .models import (
    AdeudoTrabajador,
    Insumo,
    ItemUnico,
    Kit,
    OrdenMovimiento,
    ResguardoActual,
    Usuario,
)
from .schemas import (
    AdeudoOut,
    CancelarOrdenIn,
    CrearOrdenIn,
    ErrorOut,
    InsumoOut,
    ItemUnicoOut,
    KitOut,
    OrdenOficinaOut,
    OrdenOut,
    ReportarPerdidaIn,
    ReportarRoturaIn,
    ResguardoOut,
    TokenGeneradoOut,
    UsuarioOut,
    ValidarTokenIn,
)

api = NinjaExtraAPI(
    title="API Control de Inventario y Resguardos",
    version="1.0.0",
    description="Backend para control de herramientas (PC y Móvil)",
    auth=JWTAuth(),
    docs_url="/docs" if settings.DEBUG else None,
)


# Registra automáticamente: /api/token/pair (login), /api/token/refresh y /api/token/verify
api.register_controllers(NinjaJWTDefaultController)

# Registra el router de oficina (órdenes, usuarios, resguardos, adeudos, etc.)
api.add_router("/oficina", oficina_router)


def verificar_rol(usuario: Usuario, roles_permitidos: list[str]):
    """Helper para bloquear accesos no autorizados según el rol del empleado."""
    if usuario.rol not in roles_permitidos and not usuario.is_superuser:
        raise HttpError(403, "No tienes permisos para realizar esta acción.")


# ==========================================
# 1. USUARIOS Y PERFIL
# ==========================================


@api.get("/me", response=UsuarioOut, tags=["Usuarios"])
def obtener_perfil_actual(request):
    """Devuelve datos del usuario logueado, su rol y si tiene adeudos."""
    return request.auth


@api.get("/usuarios", response=list[UsuarioOut], tags=["Usuarios"])
def listar_usuarios(request, rol: str | None = None, solo_activos: bool = True):
    """Lista usuarios excluyendo superusuarios técnicos de Django."""
    verificar_rol(request.auth, [Usuario.Rol.ADMINISTRADOR, Usuario.Rol.ALMACENISTA])
    qs = Usuario.objects.filter(is_superuser=False)
    if solo_activos:
        qs = qs.filter(is_active=True)
    if rol:
        qs = qs.filter(rol=rol)
    return qs.order_by("first_name", "username")


@api.post(
    "/usuarios/{trabajador_id}/baja",
    response={200: list[AdeudoOut], 400: ErrorOut},
    tags=["Usuarios"],
)
def dar_baja_trabajador(request, trabajador_id: int):
    """Desactiva al trabajador y convierte sus resguardos no devueltos en adeudos."""
    verificar_rol(request.auth, [Usuario.Rol.ADMINISTRADOR])
    try:
        adeudos = services.procesar_baja_trabajador(
            trabajador_id=trabajador_id,
            almacenista=request.auth,
        )
        return 200, adeudos
    except ValidationError as e:
        return 400, {"detail": e.message}


# ==========================================
# 2. CATÁLOGOS PARA SELECTORES (PC Y MÓVIL)
# ==========================================


@api.get("/catalogo/insumos", response=list[InsumoOut], tags=["Catálogos"])
def listar_insumos(request):
    """Lista los insumos activos del catálogo."""
    return Insumo.objects.filter(activo=True).order_by("nombre")


@api.get("/catalogo/kits", response=list[KitOut], tags=["Catálogos"])
def listar_kits(request):
    """Lista los kits predefinidos activos."""
    return Kit.objects.filter(activo=True).order_by("nombre")


@api.get("/catalogo/items-disponibles", response=list[ItemUnicoOut], tags=["Catálogos"])
def listar_items_disponibles(request, insumo_id: int | None = None):
    """Lista las herramientas seriadas disponibles en almacén para asignar."""
    verificar_rol(request.auth, [Usuario.Rol.ADMINISTRADOR, Usuario.Rol.ALMACENISTA])
    qs = ItemUnico.objects.filter(
        estatus_ubicacion=ItemUnico.EstatusUbicacion.EN_ALMACEN
    ).select_related("insumo")
    if insumo_id:
        qs = qs.filter(insumo_id=insumo_id)
    return qs.order_by("numero_serie")


# ==========================================
# 3. GESTIÓN DE ÓRDENES (OFICINA Y CAMPO)
# ==========================================


@api.post("/ordenes", response={201: OrdenOficinaOut, 400: ErrorOut}, tags=["Órdenes"])
def crear_orden(request, payload: CrearOrdenIn):
    """Crea una orden de Entrega, Devolución, Traspaso o Reemplazo."""
    usuario = request.auth
    origen = (
        get_object_or_404(Usuario, id=payload.trabajador_origen_id)
        if payload.trabajador_origen_id
        else None
    )
    destino = (
        get_object_or_404(Usuario, id=payload.trabajador_destino_id)
        if payload.trabajador_destino_id
        else None
    )

    puede_auto_aprobar = usuario.rol in [
        Usuario.Rol.ADMINISTRADOR,
        Usuario.Rol.ALMACENISTA,
    ]
    auto_aprobar = payload.auto_aprobar and puede_auto_aprobar

    try:
        orden = services.crear_orden_movimiento(
            creado_por=usuario,
            tipo_movimiento=payload.tipo_movimiento,
            trabajador_origen=origen,
            trabajador_destino=destino,
            items_solicitados=[item.dict() for item in payload.items_solicitados],
            kits_ids=payload.kits_ids,
            motivo=payload.motivo,
            auto_aprobar=auto_aprobar,
        )
        return 201, orden
    except ValidationError as e:
        return 400, {"detail": e.message}


@api.get(
    "/ordenes/pendientes-almacen", response=list[OrdenOficinaOut], tags=["Órdenes"]
)
def listar_ordenes_almacen(request):
    """Dashboard del Almacenista: órdenes aprobadas listas para despachar/recibir."""
    verificar_rol(request.auth, [Usuario.Rol.ADMINISTRADOR, Usuario.Rol.ALMACENISTA])
    return (
        OrdenMovimiento.objects.filter(
            estatus=OrdenMovimiento.EstatusOrden.APROBADA,
        )
        .exclude(trabajador_origen__is_active=False)
        .exclude(trabajador_destino__is_active=False)
        .select_related(
            "creado_por", "trabajador_origen", "trabajador_destino", "almacenista"
        )
        .prefetch_related("detalles__insumo", "detalles__item_unico")
        .order_by("-fecha_creacion")
    )


@api.post(
    "/ordenes/{orden_id}/aprobar",
    response={200: OrdenOut, 400: ErrorOut},
    tags=["Órdenes"],
)
def aprobar_orden(request, orden_id: int):
    """Oficina aprueba una solicitud creada por un trabajador."""
    verificar_rol(request.auth, [Usuario.Rol.ADMINISTRADOR])
    orden = get_object_or_404(OrdenMovimiento, id=orden_id)
    if orden.estatus != OrdenMovimiento.EstatusOrden.PENDIENTE:
        return 400, {"detail": "Solo se pueden aprobar órdenes en estado Pendiente."}

    orden.estatus = OrdenMovimiento.EstatusOrden.APROBADA
    orden.modificado_por = request.auth
    orden.save()
    return 200, orden


@api.post(
    "/ordenes/{orden_id}/cancelar",
    response={200: OrdenOficinaOut, 400: ErrorOut},
    tags=["Órdenes"],
)
def cancelar_orden(request, orden_id: int, payload: CancelarOrdenIn = None):
    """Cancela una orden según los permisos de quien la originó."""
    try:
        motivo = payload.motivo_cancelacion if payload else ""
        orden = services.cancelar_orden_movimiento(
            orden_id=orden_id,
            usuario=request.auth,
            motivo_cancelacion=motivo,
        )
        return 200, orden
    except ValidationError as e:
        return 400, {"detail": e.message}


@api.get("/mis-ordenes", response=list[OrdenOficinaOut], tags=["Órdenes"])
def listar_mis_ordenes(request, solo_activas: bool = True):
    """
    Devuelve las órdenes donde el trabajador logueado participa como origen o destino.
    Permite mostrar tanto el semáforo de solicitudes (PENDIENTE/RECHAZADA)
    como las órdenes listas para firmar con QR/PIN (APROBADA).
    """
    usuario = request.auth
    qs = (
        OrdenMovimiento.objects.filter(
            Q(trabajador_origen=usuario) | Q(trabajador_destino=usuario)
        )
        .select_related("trabajador_origen", "trabajador_destino", "almacenista")
        .prefetch_related("detalles__insumo", "detalles__item_unico")
    )

    if solo_activas:
        qs = qs.filter(
            estatus__in=[
                OrdenMovimiento.EstatusOrden.PENDIENTE,
                OrdenMovimiento.EstatusOrden.APROBADA,
            ]
        )

    return qs.order_by("-fecha_creacion")


@api.post(
    "/ordenes/{orden_id}/evidencia",
    response={200: OrdenOficinaOut, 400: ErrorOut},
    tags=["Órdenes"],
)
def subir_evidencia_orden(
    request,
    orden_id: int,
    foto: Annotated[UploadedFile, File(...)],
):
    """Permite al trabajador o almacenista adjuntar la foto de evidencia."""
    orden = get_object_or_404(OrdenMovimiento, id=orden_id)
    usuario = request.auth

    es_participante = usuario.id in [
        orden.creado_por_id,
        orden.trabajador_origen_id,
        orden.trabajador_destino_id,
    ]
    es_staff = usuario.rol in [Usuario.Rol.ADMINISTRADOR, Usuario.Rol.ALMACENISTA]

    if not es_participante and not es_staff:
        raise HttpError(403, "No tienes permisos para subir evidencia a esta orden.")

    # Validar tipo de archivo básico
    if not foto.content_type or not foto.content_type.startswith("image/"):
        return 400, {
            "detail": "El archivo debe ser una imagen válida (JPG, PNG, WEBP)."
        }

    orden.foto_evidencia = foto
    orden.modificado_por = usuario
    orden.save()
    return 200, orden


# ==========================================
# 4. TOKENS Y FIRMA DE RECIBIDO (CELULAR)
# ==========================================


@api.post(
    "/ordenes/{orden_id}/generar-token",
    response={200: TokenGeneradoOut, 400: ErrorOut},
    tags=["Tokens"],
)
def generar_token(request, orden_id: int):
    """El trabajador genera su PIN temporal de 6 dígitos en su celular."""
    orden = get_object_or_404(OrdenMovimiento, id=orden_id)
    usuario = request.auth

    es_involucrado = usuario.id in [
        orden.trabajador_origen_id,
        orden.trabajador_destino_id,
    ]
    if not es_involucrado and usuario.rol != Usuario.Rol.ADMINISTRADOR:
        raise HttpError(403, "No estás involucrado en esta orden.")

    try:
        orden_actualizada = services.generar_tokens_orden(
            orden_id=orden.id, minutos_validez=10
        )
        return 200, {
            "orden_id": orden_actualizada.id,
            "token_origen": orden_actualizada.token_origen
            if usuario.id == orden.trabajador_origen_id
            else None,
            "token_origen_expira": orden_actualizada.token_origen_expira
            if usuario.id == orden.trabajador_origen_id
            else None,
            "token_destino": orden_actualizada.token_destino
            if usuario.id == orden.trabajador_destino_id
            else None,
            "token_destino_expira": orden_actualizada.token_destino_expira
            if usuario.id == orden.trabajador_destino_id
            else None,
        }
    except ValidationError as e:
        return 400, {"detail": e.message}


@api.post(
    "/ordenes/{orden_id}/validar-token",
    response={200: OrdenOficinaOut, 400: ErrorOut},
    tags=["Tokens"],
)
def validar_token(request, orden_id: int, payload: ValidarTokenIn):
    """El almacenista captura el PIN dictado/escaneado para cerrar el movimiento."""
    verificar_rol(request.auth, [Usuario.Rol.ADMINISTRADOR, Usuario.Rol.ALMACENISTA])
    try:
        orden = services.validar_token_y_procesar_orden(
            orden_id=orden_id,
            almacenista=request.auth,
            rol_firmante=payload.rol_firmante,
            codigo_ingresado=payload.codigo_ingresado,
            series_asignadas=payload.series_asignadas,
        )
        return 200, orden
    except ValidationError as e:
        return 400, {"detail": e.message}


# ==========================================
# 5. RESGUARDOS, ADEUDOS Y BAJAS DE HERRAMIENTA
# ==========================================


@api.get("/mi-resguardo", response=list[ResguardoOut], tags=["Trabajador"])
def obtener_mi_resguardo(request):
    """Pantalla principal del Trabajador: lista de herramientas bajo su responsabilidad."""
    return (
        ResguardoActual.objects.filter(trabajador=request.auth, activo=True)
        .select_related("insumo", "item_unico")
        .order_by("-fecha_entrega")
    )


@api.get("/mis-adeudos", response=list[AdeudoOut], tags=["Trabajador"])
def obtener_mis_adeudos(request):
    """Lista los adeudos pendientes o históricos del trabajador."""
    return (
        AdeudoTrabajador.objects.filter(trabajador=request.auth)
        .select_related("insumo", "item_unico")
        .order_by("-fecha_incidente")
    )


@api.get(
    "/trabajadores/{trabajador_id}/resguardo",
    response=list[ResguardoOut],
    tags=["Almacén"],
)
def obtener_resguardo_trabajador(request, trabajador_id: int):
    """Permite al almacenista/admin ver qué tiene un trabajador (útil para traspasos o devoluciones)."""
    verificar_rol(request.auth, [Usuario.Rol.ADMINISTRADOR, Usuario.Rol.ALMACENISTA])
    return (
        ResguardoActual.objects.filter(trabajador_id=trabajador_id, activo=True)
        .select_related("insumo", "item_unico")
        .order_by("-fecha_entrega")
    )


@api.post(
    "/adeudos/reportar-perdida",
    response={201: AdeudoOut, 400: ErrorOut},
    tags=["Bajas y Adeudos"],
)
def reportar_perdida(request, payload: ReportarPerdidaIn):
    """Registra la pérdida de una herramienta y activa la alerta roja de adeudo."""
    verificar_rol(request.auth, [Usuario.Rol.ADMINISTRADOR, Usuario.Rol.ALMACENISTA])
    resguardo = get_object_or_404(ResguardoActual, id=payload.resguardo_id, activo=True)
    cant_perdida = (
        payload.cantidad if payload.cantidad is not None else resguardo.cantidad
    )
    try:
        adeudo = services.registrar_perdida_y_adeudo(
            trabajador=resguardo.trabajador,
            insumo=resguardo.insumo,
            almacenista=request.auth,
            item_unico=resguardo.item_unico,
            cantidad=cant_perdida,
            observaciones=payload.observaciones,
        )
        return 201, adeudo
    except ValidationError as e:
        return 400, {"detail": e.message}


@api.post(
    "/bajas/reportar-rotura",
    response={200: dict, 400: ErrorOut},
    tags=["Bajas y Adeudos"],
)
def reportar_rotura(request, payload: ReportarRoturaIn):
    """Da de baja una herramienta por deterioro/rotura y libera el resguardo del trabajador."""
    verificar_rol(request.auth, [Usuario.Rol.ADMINISTRADOR, Usuario.Rol.ALMACENISTA])
    resguardo = get_object_or_404(ResguardoActual, id=payload.resguardo_id, activo=True)
    try:
        services.registrar_baja_por_rotura(
            trabajador=resguardo.trabajador,
            insumo=resguardo.insumo,
            almacenista=request.auth,
            item_unico_roto=resguardo.item_unico,
            cantidad=payload.cantidad,
            motivo=payload.motivo,
        )
        return 200, {"detail": "Baja por rotura registrada correctamente."}
    except ValidationError as e:
        return 400, {"detail": e.message}
